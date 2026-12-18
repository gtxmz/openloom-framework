<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="800px"
    destroy-on-close
    append-to-body
    draggable
    :close-on-click-modal="false"
  >
    <div class="json-view-container">
      <Codemirror
        :model-value="content"
        :style="{ height: '480px' }"
        :tab-size="2"
        :extensions="cmExtensions"
        :disabled="true"
        @ready="handleReady"
      />
    </div>
    <template #footer>
      <el-button @click="handleCopy">
        <el-icon><CopyDocument /></el-icon> 复制内容
      </el-button>
      <el-button type="primary" @click="handleDownload">
        <el-icon><Download /></el-icon> 下载 JSON 文件
      </el-button>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from "vue";
import { Codemirror } from "vue-codemirror";
import { json } from "@codemirror/lang-json";
import { EditorView } from "codemirror";
import { EditorState } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { search, searchKeymap, openSearchPanel } from "@codemirror/search";
import { CopyDocument, Download } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";

const props = withDefaults(
  defineProps<{
    /** 对话框标题 */
    title?: string;
    /** JSON 文本内容 */
    content: string;
    /** 流程校验错误列表（非空时复制/下载前弹出提醒） */
    errors?: string[];
    /** 下载文件名（不含扩展名） */
    fileName?: string;
  }>(),
  {
    title: "导出工作流 JSON",
    errors: () => [],
    fileName: "workflow"
  }
);

const visible = defineModel<boolean>("visible", { default: false });

// 搜索面板汉化（CodeMirror phrases 机制：原文英文 → 中文）
const zhSearchPhrases = EditorState.phrases.of({
  Find: "查找",
  Replace: "替换",
  next: "下一个",
  previous: "上一个",
  all: "全部",
  "match case": "区分大小写",
  regexp: "正则",
  "by word": "全词",
  replace: "替换",
  "replace all": "全部替换",
  close: "关闭",
  "current match": "当前匹配",
  "on line": "位于第",
  "Go to line": "跳转到行",
  go: "跳转"
});

// CodeMirror 扩展：JSON 高亮 + 只读 + 自动换行 + Ctrl+F 搜索面板（search 提供面板与高亮，searchKeymap 绑定快捷键）
const cmExtensions = [
  json(),
  EditorView.editable.of(false),
  EditorView.lineWrapping,
  search(),
  keymap.of(searchKeymap),
  zhSearchPhrases
];

/** CodeMirror 编辑器视图实例（ready 事件中获得，用于程序化唤起搜索面板） */
const cmView = shallowRef<EditorView | null>(null);

const handleReady = (payload: { view: EditorView }) => {
  cmView.value = payload.view;
  // 对话框打开后自动聚焦编辑器，Ctrl+F 可直接唤起搜索面板
  payload.view.focus();
};

/**
 * 对话框可见期间监听 Ctrl+F：
 * 焦点在编辑器内时由 CodeMirror 的 searchKeymap 处理（defaultPrevented 后此处跳过），
 * 焦点在对话框其他位置（如按钮）时由此处程序化打开搜索面板。
 */
const handleGlobalKeydown = (e: KeyboardEvent) => {
  if (e.defaultPrevented) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
    if (cmView.value && openSearchPanel(cmView.value)) {
      e.preventDefault();
    }
  }
};

watch(visible, val => {
  if (val) {
    document.addEventListener("keydown", handleGlobalKeydown);
  } else {
    document.removeEventListener("keydown", handleGlobalKeydown);
    cmView.value = null;
  }
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", handleGlobalKeydown);
});

/** 校验提醒：存在校验错误时弹出确认框，用户确认后才继续执行 */
const confirmIfHasErrors = (): Promise<void> => {
  if (props.errors.length === 0) return Promise.resolve();
  return ElMessageBox.confirm(
    `<div style="max-height: 300px; overflow-y: auto; line-height: 1.8; text-align: left;">${props.errors
      .map((e, i) => `<div>${i + 1}. ${e}</div>`)
      .join("")}</div>`,
    `流程校验失败（${props.errors.length} 个问题），是否继续？`,
    { dangerouslyUseHTMLString: true, confirmButtonText: "仍然继续", cancelButtonText: "取消", type: "warning" }
  ).then(() => {});
};

async function handleCopy() {
  try {
    await confirmIfHasErrors();
  } catch {
    return;
  }
  try {
    await navigator.clipboard.writeText(props.content);
    ElMessage.success("已复制到剪贴板");
  } catch {
    ElMessage.error("复制失败，请手动复制");
  }
}

async function handleDownload() {
  try {
    await confirmIfHasErrors();
  } catch {
    return;
  }
  const fileName = `${props.fileName}_${Date.now()}.json`;
  const blob = new Blob([props.content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  ElMessage.success(`已下载: ${fileName}`);
}
</script>

<style scoped lang="scss">
.json-view-container {
  overflow: hidden;
  border: 1px solid #dcdfe6;
  border-radius: 4px;

  :deep(.cm-editor) {
    height: 480px;
    font-size: 13px;
  }

  :deep(.cm-scroller) {
    overflow: auto;
    font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
  }

  // 搜索面板样式（CodeMirror 内置面板，位于编辑器顶部）：汉化后放大尺寸，默认字体仅 70% 太小
  :deep(.cm-panels) {
    background: #f5f7fa;
    border-bottom: 1px solid #dcdfe6;
    color: #606266;
  }

  :deep(.cm-panel.cm-search) {
    padding: 8px 40px 8px 12px;
    font-size: 13px;

    .cm-textfield {
      height: 30px;
      min-width: 240px;
      padding: 0 10px;
      font-size: 13px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      outline: none;

      &:focus {
        border-color: var(--el-color-primary);
      }
    }

    .cm-button {
      height: 26px;
      padding: 0 12px;
      font-size: 12px;
      cursor: pointer;
      background: #fff;
      border: 1px solid #dcdfe6;
      border-radius: 4px;

      &:hover {
        color: var(--el-color-primary);
        border-color: var(--el-color-primary-light-5);
        background: var(--el-color-primary-light-9);
      }
    }

    label {
      display: inline-flex;
      align-items: center;
      font-size: 12px;
    }

    input[type="checkbox"] {
      width: 14px;
      height: 14px;
    }

    [name="close"] {
      top: 6px;
      right: 10px;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;

      &:hover {
        color: var(--el-color-primary);
      }
    }
  }
}
</style>
