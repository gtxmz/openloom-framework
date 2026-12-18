<template>
  <el-dialog
    v-model="visible"
    :title="title || 'JSON 数据编辑'"
    width="80%"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
    class="json-prop-dialog"
  >
    <div class="json-prop-body">
      <!-- 属性说明提示条 -->
      <div v-if="tips" class="tips-bar">
        <el-icon class="tips-icon"><QuestionFilled /></el-icon>
        <div class="tips-text">{{ tips }}</div>
      </div>

      <!-- 使用提示：功能分布说明（搜索在右上角，格式化/排序/模式切换在顶部菜单栏） -->
      <div class="toolbar-hint">更多功能（搜索 / 格式化 / 排序 / 模式切换）在编辑器顶部工具栏中</div>

      <!-- 编辑器加载中（骨架屏覆盖在容器上方，容器始终渲染保证 jsoneditor 初始化时可见且有尺寸） -->
      <div class="editor-area">
        <div v-if="loading" class="editor-loading">
          <el-skeleton :rows="8" animated />
        </div>
        <!-- JSONEditor 容器 -->
        <div ref="editorContainer" class="editor-container" />
      </div>
    </div>

    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from "vue";
import { QuestionFilled } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import type { JSONEditor } from "jsoneditor";

defineOptions({ name: "JsonPropEditor" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  /** 对话框标题（属性 label） */
  title?: string;
  /** 属性说明（tips 原样展示，支持多行） */
  tips?: string;
  /** 初始值（对象/数组/字符串） */
  initialValue?: any;
}>();

const emit = defineEmits<{
  confirm: [value: string];
}>();

const editorContainer = ref<HTMLElement | null>(null);
const editor = ref<JSONEditor | null>(null);
const loading = ref(true);

let editorModule: any = null;

/** 动态加载 jsoneditor（含样式），避免影响设计器首屏体积 */
async function loadEditorModule() {
  if (editorModule) return editorModule;
  const mod = await import("jsoneditor");
  // 样式并行加载，失败仅警告不影响编辑功能（避免样式请求阻塞主流程）
  import("jsoneditor/dist/jsoneditor.min.css").catch(e => {
    console.warn("[JsonPropEditor] 样式加载失败:", e);
  });
  // UMD 打包导出整体为 JSONEditor class（Vite 对 CJS 的互操作将其挂到 default）
  editorModule = mod.default ?? mod;
  return editorModule;
}

/** 归一化初始值：对象/数组 → 格式化 JSON 文本；字符串 → 原样（属性值本身可能是 JSON 文本）；空 → "" */
function normalizeInitialText(value: any): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** 根据数据形态选择初始模式：数组/对象 → 树形（结构化增删），其他 → 代码 */
function resolveInitialMode(value: any): string {
  if (value === null || value === undefined || typeof value !== "object") return "code";
  return "tree";
}

async function initEditor() {
  if (!visible.value) return;
  // el-dialog 惰性渲染（destroy-on-close）下容器可能尚未挂载，等待挂载后由 watch(editorContainer) 重试
  if (!editorContainer.value) return;

  try {
    const EditorClass = await loadEditorModule();
    const text = normalizeInitialText(props.initialValue);

    const instance = new EditorClass(editorContainer.value, {
      mode: resolveInitialMode(props.initialValue),
      modes: ["tree", "code", "text"],
      // 注意：jsoneditor 10.4.3 合法选项是 language/languages（无 locale）；之前误传 locale 无效，
      // 中文仅因浏览器 navigator.language 自动匹配而生效。此处强制指定中文，不依赖浏览器语言。
      language: "zh-CN",
      // 增量覆盖内置 zh-CN 中未翻译的 ok（官方值就是 'Ok'）；languages 会与内置翻译合并，不丢失其他中文
      languages: { "zh-CN": { ok: "确定" } },
      // “变换”弹窗的 JMESPath 描述句（内置为硬编码英文 DEFAULT_DESCRIPTION，可通过此选项注入中文，保留官方链接）
      queryDescription:
        '输入 <a href="http://jmespath.org" target="_blank">JMESPath</a> 查询语句以筛选、排序或转换 JSON 数据。<br/>' +
        '如需学习 JMESPath，可参考 <a href="http://jmespath.org/tutorial.html" target="_blank">交互式教程</a>。',
      mainMenuBar: true,
      navigationBar: true,
      statusBar: true
    });
    editor.value = instance;
    // 空内容直接进入编辑状态（空值在确认时按「清除」处理）
    instance.setText(text);
    loading.value = false;
  } catch (e: any) {
    // 初始化失败不静默卡在骨架屏：展示具体错误信息供排查
    console.error("[JsonPropEditor] 初始化失败:", e);
    ElMessage.error(`JSON 编辑器加载失败：${e?.message || e || "未知错误"}`);
    loading.value = false;
  }
}

function destroyEditor() {
  editor.value?.destroy?.();
  editor.value = null;
  loading.value = true;
}

watch(editorContainer, el => {
  // 容器挂载后初始化（解决 el-dialog 惰性渲染下 nextTick 时序不可靠的问题）
  if (el && visible.value && loading.value) {
    initEditor();
  }
});

watch(visible, val => {
  if (val) {
    loading.value = true;
    // 容器可能已存在（非首次打开），直接尝试初始化；不存在时由 watch(editorContainer) 兜底
    initEditor();
  } else {
    destroyEditor();
  }
});

function handleCancel() {
  visible.value = false;
}

function handleConfirm() {
  const ed = editor.value;
  if (!ed) return;
  try {
    const text = ed.getText() ?? "";
    // 空内容视为清除配置（与属性面板原有语义一致：空字符串 = 清除）
    if (!text.trim()) {
      emit("confirm", "");
      visible.value = false;
      return;
    }
    // 校验 JSON 合法性：非法时 get() 抛错，阻止保存并提示
    ed.get();
    emit("confirm", text);
    visible.value = false;
  } catch (e: any) {
    ElMessage.error(`JSON 格式错误：${e?.message || "无法解析"}`);
  }
}

onBeforeUnmount(destroyEditor);
</script>

<style scoped lang="scss">
.json-prop-body {
  /* 撑满 el-dialog__body（其为 flex 容器，不设 flex:1 时宽度会收缩到内容最小宽度） */
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 8px;

  .tips-bar {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    padding: 8px 10px;
    background: #f5f7fa;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    font-size: 12px;
    color: #606266;
    line-height: 1.5;
    max-height: 90px;
    overflow-y: auto;
    flex-shrink: 0;

    .tips-icon {
      flex-shrink: 0;
      margin-top: 1px;
      color: #909399;
    }

    .tips-text {
      white-space: pre-wrap;
      word-break: break-all;
    }
  }

  .toolbar-hint {
    flex-shrink: 0;
    font-size: 12px;
    color: #909399;
  }

  .editor-loading {
    position: absolute;
    inset: 0;
    padding: 12px;
    background: #fff;
    z-index: 1;
  }

  .editor-area {
    flex: 1;
    min-height: 0;
    position: relative;
    display: flex;
    border: 1px solid #dcdfe6;
    border-radius: 4px;
    overflow: hidden;

    .editor-container {
      flex: 1;
      min-width: 0;
      overflow: hidden;

      :deep(.jsoneditor) {
        height: 100%;
      }
    }
  }
}
</style>

<style lang="scss">
.json-prop-dialog {
  --el-dialog-margin-top: 5vh;
  margin-bottom: 5vh;

  .el-dialog__body {
    height: calc(80vh - 124px);
    padding: 12px 16px;
    overflow: hidden;
    display: flex;
  }

  /* 将 jsoneditor 自带的主题蓝（#3883fa）统一映射为项目主题色，随主题切换自动跟随。
     jsoneditor 样式为硬编码颜色、无 CSS 变量，只能以更高优先级选择器覆盖；
     .json-prop-dialog 前缀使其特异性(0,2,0)高于原规则(0,1,0)，且不受样式动态加载顺序影响 */
  .jsoneditor {
    border-color: var(--el-color-primary);
  }

  .jsoneditor-menu {
    background-color: var(--el-color-primary);
    border-bottom-color: var(--el-color-primary);
  }
}

/* 转换/排序等子弹窗（.jsoneditor-modal）由 jsoneditor 自身 teleport 到 body，不在 .json-prop-dialog 内，
   故置于全局顶层；jsoneditor.css 为运行时动态加载（晚于本样式），需加 body 前缀提升特异性才能稳定覆盖 */
body .jsoneditor-modal .pico-modal-header {
  background: var(--el-color-primary);
}

body .jsoneditor-modal a {
  color: var(--el-color-primary);
}

body .jsoneditor-modal .selectr-selected .selectr-tag {
  background-color: var(--el-color-primary);
}

body .jsoneditor-modal .jsoneditor-button-group.jsoneditor-button-group-value-asc input.jsoneditor-button-asc,
body .jsoneditor-modal .jsoneditor-button-group.jsoneditor-button-group-value-desc input.jsoneditor-button-desc {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
}
</style>
