<template>
  <div
    class="rich-text-editor"
    :class="{ 'is-disabled': disabled, 'is-readonly': readOnly && !disabled, 'is-compact': compact }"
    :style="containerStyle"
  >
    <div ref="toolbarRef" class="rich-text-editor__toolbar" />
    <div ref="editorRef" class="rich-text-editor__body" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { createEditor, createToolbar } from "@wangeditor-next/editor";
import type { IDomEditor, Toolbar } from "@wangeditor-next/editor";
import http from "@/api";
import { buildFileContextHeaders } from "@/utils/fileContext";
import { Message } from "@/utils/message";
import { useUploadContextRef } from "@/components/designer/hooks/useUploadContext";
import "@wangeditor-next/editor/dist/css/style.css";

/** 移动端精简工具栏：仅保留常用格式与图片（wangeditor 菜单键） */
const COMPACT_TOOLBAR_KEYS = ["bold", "italic", "underline", "bulletedList", "numberedList", "uploadImage", "clearStyle", "undo", "redo"];

const props = withDefaults(
  defineProps<{
    /** 富文本 HTML 内容（v-model） */
    modelValue?: string;
    /** 编辑器整体高度 */
    height?: string | number;
    /** 是否禁用：完全不可交互 */
    disabled?: boolean;
    /** 是否只读：可聚焦查看但不可编辑 */
    readOnly?: boolean;
    /** 是否启用图片上传：放开工具栏图片按钮，并接管点击上传与 Ctrl-V 粘贴图片（无上传上下文的环境请保持关闭） */
    enableImageUpload?: boolean;
    /** 精简工具栏（移动端使用：只保留加粗/斜体/下划线/列表/图片/清除格式/撤销重做），PC 默认关闭 */
    compact?: boolean;
  }>(),
  {
    modelValue: "",
    height: "300px",
    disabled: false,
    readOnly: false,
    enableImageUpload: false,
    compact: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const toolbarRef = ref<HTMLElement>();
const editorRef = ref<HTMLElement>();
// 使用 shallowRef 存储编辑器/工具栏实例，避免深度响应式代理带来的性能开销
const editor = shallowRef<IDomEditor>();
const toolbar = shallowRef<Toolbar>();
/** 上传上下文引用：setup 期捕获，运行期回调内读取（inject 在回调中失效） */
const uploadContext = useUploadContextRef();

// disabled 与 readOnly 均视为不可编辑。
// 注意：wangeditor-next v6 无 setReadOnly 运行时 API（仅有 enable/disable/isDisabled），
// 只读语义通过 disable() 模拟，与项目内 RichTextRenderer.vue 的处理方式一致
const isReadonlyOrDisabled = computed(() => props.disabled || props.readOnly);

const containerStyle = computed(() => ({
  height: typeof props.height === "number" ? `${props.height}px` : props.height
}));

/** 根据 disabled/readOnly 状态同步编辑器交互能力 */
function syncEditorState() {
  if (!editor.value) return;
  if (isReadonlyOrDisabled.value) {
    editor.value.disable();
  } else {
    editor.value.enable();
  }
}

/**
 * 自定义图片上传：经平台文件通道上传拿 fileId，向编辑器插入相对路径 URL（落库环境无关，与后端净化放行口径一致）。
 * 无上传上下文（非受控环境）时提示并拒绝；上传过程错误由全局拦截统一提示。
 *
 * @param file 待上传的图片文件（点击选择与 Ctrl-V 粘贴均走此通道）
 * @param insertFn 编辑器插入回调（src, poster, alt, href）
 */
async function uploadImage(
  file: File,
  insertFn: (src: string, poster?: string, alt?: string, href?: string) => void | Promise<void>
) {
  const ctx = uploadContext.value;
  const ctxHeaders = buildFileContextHeaders(ctx);
  if (!ctxHeaders || !ctx) {
    Message.error("当前环境不支持图片上传");
    return;
  }
  if (ctx.readonly) {
    Message.error("当前视图为只读，无法上传图片");
    return;
  }
  const formData = new FormData();
  formData.append("file", file);
  try {
    const { data: fileId } = await http.post<string>("/common/upload", formData, { ...ctxHeaders });
    if (!fileId) return;
    //相对路径落库（/api 前缀与 axios baseURL 同口径，前端展示时同源解析）；查看鉴权由查询参数里的上传上下文承担
    let url = `/api/common/file?id=${fileId}&attachment=false&contextType=${ctx.type}&contextId=${ctx.id}`;
    if (ctx.modelId) url += `&contextModelId=${ctx.modelId}`;
    insertFn(url);
  } catch {
    //上传失败已由全局拦截提示，仅防未捕获的 unhandled rejection
  }
}

onMounted(() => {
  if (!editorRef.value || !toolbarRef.value) return;

  // 创建编辑器实例，以 modelValue 初始化内容
  editor.value = createEditor({
    selector: editorRef.value,
    mode: "default",
    html: props.modelValue || "",
    config: {
      placeholder: "请输入内容",
      readOnly: isReadonlyOrDisabled.value,
      onChange: () => {
        if (!editor.value) return;
        emit("update:modelValue", editor.value.getHtml());
      },
      MENU_CONF: props.enableImageUpload
        ? {
            uploadImage: {
              customUpload: uploadImage
            }
          }
        : undefined
    }
  });

  // 创建工具栏实例并绑定编辑器（需在编辑器创建之后）
  toolbar.value = createToolbar({
    editor: editor.value,
    selector: toolbarRef.value,
    mode: "default",
    config: props.compact
      ? {
          // 移动端精简工具栏：只保留常用格式；未开启图片上传时移除图片菜单
          toolbarKeys: props.enableImageUpload
            ? COMPACT_TOOLBAR_KEYS
            : COMPACT_TOOLBAR_KEYS.filter(key => key !== "uploadImage")
        }
      : {
          // 图片上传仅在 enableImageUpload 时放开（配套 customUpload）；视频上传项目不需要
          excludeKeys: props.enableImageUpload ? ["uploadVideo"] : ["uploadImage", "uploadVideo"]
        }
  });

  syncEditorState();
});

// 外部 modelValue 变化（表单重置/回显）时同步到编辑器；
// 与编辑器当前 HTML 一致时跳过，避免无意义重绘（setHtml 不会触发 onChange，不会造成循环更新）
watch(
  () => props.modelValue,
  val => {
    if (!editor.value) return;
    const currentHtml = editor.value.getHtml();
    if (val !== currentHtml) {
      editor.value.setHtml(val || "");
    }
  }
);

// 禁用/只读状态切换时同步编辑器（工具栏按钮会随编辑器禁用自动置灰）
watch(isReadonlyOrDisabled, syncEditorState);

onBeforeUnmount(() => {
  // 严格遵循先销毁工具栏、再销毁编辑器的顺序，避免引用残留
  toolbar.value?.destroy();
  editor.value?.destroy();
  toolbar.value = undefined;
  editor.value = undefined;
});
</script>

<style scoped>
.rich-text-editor {
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--el-bg-color, #fff);
}

.rich-text-editor__toolbar {
  flex-shrink: 0;
  border-bottom: 1px solid var(--el-border-color, #dcdfe6);
}

.rich-text-editor__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

/* 禁用态视觉反馈（交互能力由 editor.disable() 控制，内容仍可滚动查看） */
.rich-text-editor.is-disabled {
  background-color: var(--el-fill-color-light, #f5f7fa);
  cursor: not-allowed;
}

/* 只读态保持正常外观，仅不可编辑 */
.rich-text-editor.is-readonly {
  cursor: default;
  user-select: text;
}

/* 移动端精简工具栏：允许换行、压缩内边距，图片按容器宽度收缩 */
.rich-text-editor.is-compact .rich-text-editor__toolbar :deep(.w-e-toolbar) {
  flex-wrap: wrap;
  padding: 2px 4px;
}

.rich-text-editor.is-compact .rich-text-editor__body :deep(.w-e-text-container) {
  padding: 0 4px;
}

.rich-text-editor :deep(.w-e-text-container img) {
  max-width: 100%;
}
</style>
