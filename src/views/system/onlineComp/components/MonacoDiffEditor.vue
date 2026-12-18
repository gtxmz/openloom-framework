/**
 * Monaco 差异编辑器（版本对比用）
 * 只读并排/行内 diff；monaco 只在此目录按需引入，避免全局注册触发清单断言。
 * 暴露变更计数、变更列表与按序跳转，供对比弹窗做「上一处 / 下一处」导航。
 */
<template>
  <div ref="containerRef" class="monaco-diff-editor" :style="{ height: containerHeight }" />
</template>

<script setup lang="ts">
import * as monaco from "@/components/MonacoEditor/monaco";
import { registerOpenloomThemes } from "@/components/MonacoEditor/theme";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

defineOptions({ name: "MonacoDiffEditor" });

const props = withDefaults(
  defineProps<{
    /** 旧内容 */
    original?: string;
    /** 新内容 */
    modified?: string;
    language?: string;
    theme?: string;
    height?: number | string;
    /** 是否并排显示（false=行内差异） */
    sideBySide?: boolean;
    /** 忽略行尾与缩进空白差异 */
    ignoreWhitespace?: boolean;
    /** 折叠未变化区域 */
    hideUnchangedRegions?: boolean;
    /** 追加或覆盖 createDiffEditor 的任意选项（外部优先） */
    editorOptions?: monaco.editor.IDiffEditorOptions;
  }>(),
  {
    original: "",
    modified: "",
    language: "plaintext",
    theme: "vs-dark",
    height: 400,
    sideBySide: true,
    ignoreWhitespace: false,
    hideUnchangedRegions: true,
    editorOptions: undefined
  }
);

const emit = defineEmits<{ "diff-ready": [changeCount: number] }>();

const containerRef = ref<HTMLElement>();
const containerHeight = computed(() => (/^\d+$/.test(String(props.height)) ? `${props.height}px` : props.height));

let diffEditor: monaco.editor.IStandaloneDiffEditor | null = null;
let originalModel: monaco.editor.ITextModel | null = null;
let modifiedModel: monaco.editor.ITextModel | null = null;
let diffListener: monaco.IDisposable | null = null;
let themesRegistered = false;

const effectiveTheme = computed(() => {
  if (props.theme === "vs") return "openloom-light";
  if (props.theme === "vs-dark" || props.theme === "dark") return "openloom-dark";
  return props.theme;
});

/** 折叠未变化区域（保留 3 行上下文、展开 6 行） */
const unchangedRegionsOption = () => ({
  enabled: props.hideUnchangedRegions,
  contextLineCount: 3,
  revealLineCount: 6
});

function createModels() {
  originalModel?.dispose();
  modifiedModel?.dispose();
  originalModel = monaco.editor.createModel(props.original, props.language);
  modifiedModel = monaco.editor.createModel(props.modified, props.language);
  diffEditor?.setModel({ original: originalModel, modified: modifiedModel });
}

onMounted(() => {
  if (!containerRef.value) return;
  if (!themesRegistered) {
    themesRegistered = true;
    registerOpenloomThemes();
  }
  diffEditor = monaco.editor.createDiffEditor(containerRef.value, {
    theme: effectiveTheme.value,
    readOnly: true,
    automaticLayout: true,
    renderSideBySide: props.sideBySide,
    originalEditable: false,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    fontSize: 12,
    lineHeight: 20,
    // 词级对齐 + 概览标尺/指示器，保证一个字符的改动也能看出来
    diffAlgorithm: "advanced",
    renderIndicators: true,
    renderOverviewRuler: true,
    enableSplitViewResizing: true,
    ignoreTrimWhitespace: props.ignoreWhitespace,
    hideUnchangedRegions: unchangedRegionsOption(),
    ...props.editorOptions
  });
  diffListener = diffEditor.onDidUpdateDiff(() => {
    emit("diff-ready", getLineChanges().length);
  });
  createModels();
});

/** 变更列表（diff 尚未计算完成时返回空数组） */
function getLineChanges(): monaco.editor.ILineChange[] {
  return diffEditor?.getLineChanges() ?? [];
}

/** 跳转到第 index 处差异（越界自动收敛，两侧同步定位） */
function revealChange(index: number): void {
  if (!diffEditor) return;
  const changes = getLineChanges();
  if (!changes.length) return;
  const target = changes[Math.max(0, Math.min(index, changes.length - 1))];
  const original = diffEditor.getOriginalEditor();
  const modified = diffEditor.getModifiedEditor();
  original.revealLineInCenter(target.originalStartLineNumber);
  modified.revealLineInCenter(target.modifiedStartLineNumber);
  modified.setSelection({
    startLineNumber: target.modifiedStartLineNumber,
    startColumn: 1,
    endLineNumber: Math.max(target.modifiedStartLineNumber, target.modifiedEndLineNumber),
    endColumn: 1
  });
}

watch(
  () => [props.original, props.modified],
  () => {
    if (!diffEditor) return;
    if (!originalModel || !modifiedModel) {
      createModels();
      return;
    }
    if (originalModel.getValue() !== props.original) originalModel.setValue(props.original);
    if (modifiedModel.getValue() !== props.modified) modifiedModel.setValue(props.modified);
  }
);

watch(
  () => props.language,
  value => {
    if (originalModel) monaco.editor.setModelLanguage(originalModel, value);
    if (modifiedModel) monaco.editor.setModelLanguage(modifiedModel, value);
  }
);

watch(
  () => [props.sideBySide, props.ignoreWhitespace, props.hideUnchangedRegions],
  () => {
    diffEditor?.updateOptions({
      renderSideBySide: props.sideBySide,
      ignoreTrimWhitespace: props.ignoreWhitespace,
      hideUnchangedRegions: unchangedRegionsOption()
    });
  }
);

// 外部选项通常以内联对象传入，按引用变化更新，避免深监听
watch(
  () => props.editorOptions,
  value => {
    if (value) diffEditor?.updateOptions(value);
  }
);

watch(effectiveTheme, value => {
  if (diffEditor) monaco.editor.setTheme(value);
});

onBeforeUnmount(() => {
  diffListener?.dispose();
  diffEditor?.dispose();
  originalModel?.dispose();
  modifiedModel?.dispose();
  diffListener = null;
  diffEditor = null;
  originalModel = null;
  modifiedModel = null;
});

defineExpose({ getLineChanges, revealChange });
</script>

<style scoped>
.monaco-diff-editor {
  width: 100%;
  min-height: 200px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
}
</style>
