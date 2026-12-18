<template>
  <el-form-item
    v-if="schema.input"
    :label-width="formLabelWidth"
    :prop="schema.field"
    :required="formRequired"
    :rules="formRules"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :style="style"
        :show-label="showLabel"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <div
      class="rich-text-container"
      :class="{ 'is-disabled': isDisabledOnly }"
      :style="{ height: containerHeight }"
      v-on="eventHandlers"
    >
      <div v-if="!isReadonlyOrDisabled" ref="toolbarRef" class="rich-text-toolbar" />
      <div ref="editorRef" class="rich-text-editor" />
    </div>
  </el-form-item>
  <div
    v-else
    class="rich-text-container"
    :class="{ 'is-disabled': isDisabledOnly }"
    :style="[style, { height: containerHeight }]"
    v-on="eventHandlers"
  >
    <div v-if="!isReadonlyOrDisabled" ref="toolbarRef" class="rich-text-toolbar" />
    <div ref="editorRef" class="rich-text-editor" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { createEditor, createToolbar } from "@wangeditor-next/editor";
import type { IDomEditor, Toolbar } from "@wangeditor-next/editor";
import "@wangeditor-next/editor/dist/css/style.css";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

const containerHeight = computed(() => {
  return props.schema.props?.height || "400px";
});

/** 是否处于只读或禁用状态（编辑器不可编辑） */
const isReadonlyOrDisabled = computed(() => {
  return componentProps.value.readonly === true || componentProps.value.disabled === true;
});

/** 是否显式禁用：只有真禁用才灰化，权限只读保持正常外观 */
const isDisabledOnly = computed(() => {
  return componentProps.value.disabled === true && componentProps.value.readonly !== true;
});

const toolbarRef = ref<HTMLElement>();
const editorRef = ref<HTMLElement>();

let editor: IDomEditor | null = null;
let toolbar: Toolbar | null = null;
// 编辑器焦点/失焦事件处理函数引用（用于卸载时移除监听）
let handleEditorFocus: () => void = () => {};
let handleEditorBlur: () => void = () => {};

onMounted(() => {
  if (!editorRef.value || !toolbarRef.value) return;

  // 创建编辑器实例，使用 modelValue 初始化内容，设计模式下设为只读禁止编辑
  editor = createEditor({
    selector: editorRef.value,
    mode: "default",
    html: props.modelValue || "",
    config: {
      placeholder: componentProps.value.placeholder ?? "请输入内容",
      readOnly: props.mode === "design" || isReadonlyOrDisabled.value,
      onChange: () => {
        if (!editor) return;
        const html = editor.getHtml();
        emit("update:modelValue", html);
        props.eventHandlers?.change?.(html);
      }
    }
  });

  // 创建工具栏实例，绑定到编辑器
  toolbar = createToolbar({
    editor,
    selector: toolbarRef.value,
    mode: "default",
    config: {
      excludeKeys: ["uploadImage", "uploadVideo"]
    }
  });

  // 编辑器获得/失去焦点时触发事件（focus/blur 不冒泡，使用捕获阶段监听子元素）
  handleEditorFocus = () => props.eventHandlers?.focus?.();
  handleEditorBlur = () => props.eventHandlers?.blur?.();
  editorRef.value.addEventListener("focus", handleEditorFocus, true);
  editorRef.value.addEventListener("blur", handleEditorBlur, true);
});

// 监听外部 modelValue 变化（如表单数据重置/加载），同步到编辑器
watch(
  () => props.modelValue,
  newVal => {
    if (!editor) return;
    const currentHtml = editor.getHtml();
    if (newVal !== currentHtml) {
      editor.setHtml(newVal || "");
    }
  }
);

// 监听只读/禁用状态变化，动态切换编辑器 readOnly
watch(isReadonlyOrDisabled, val => {
  if (!editor) return;
  if (props.mode === "design") return;
  // wangeditor 无 setReadOnly API，通过 enable/disable 模拟
  if (val) {
    editor.disable();
  } else {
    editor.enable();
  }
});

onBeforeUnmount(() => {
  // 移除编辑器焦点/失焦监听
  if (editorRef.value) {
    editorRef.value.removeEventListener("focus", handleEditorFocus, true);
    editorRef.value.removeEventListener("blur", handleEditorBlur, true);
  }
  // 先销毁工具栏再销毁编辑器，避免引用残留
  toolbar?.destroy();
  editor?.destroy();
  toolbar = null;
  editor = null;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}

.rich-text-container {
  width: 100%;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  height: 100%;
}

.rich-text-toolbar {
  border-bottom: 1px solid var(--el-border-color, #dcdfe6);
  flex-shrink: 0;
}

.rich-text-editor {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
.rich-text-container.is-disabled {
  background-color: var(--el-fill-color-light);
  opacity: 0.8;
  cursor: not-allowed;
}
.rich-text-container.is-disabled .rich-text-editor {
  pointer-events: none;
}
</style>
