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
    <div class="openloom-code-block-value" @focusin="onFocusIn" @focusout="onFocusOut">
      <CodeBlockEditor
        v-if="canEdit"
        ref="editorRef"
        :model-value="content"
        :language="language"
        :wrap="wrap"
        :max-height="maxHeight"
        :font-size="fontSize"
        :copyable="copyable"
        :placeholder="placeholder"
        @update:model-value="onUpdate"
      />
      <CodeBlock
        v-else-if="hasContent"
        :code="content"
        :language="language"
        :wrap="wrap"
        :max-height="maxHeight"
        :font-size="fontSize"
        :copyable="copyable"
        :disabled="disabled"
      />
      <div v-else-if="placeholder" class="openloom-code-block-placeholder" :class="{ 'is-disabled': disabled }">{{ placeholder }}</div>
    </div>
  </el-form-item>
  <div v-else class="openloom-code-block-value" :style="style" @focusin="onFocusIn" @focusout="onFocusOut">
    <CodeBlockEditor
      v-if="canEdit"
      ref="editorRef"
      :model-value="content"
      :language="language"
      :wrap="wrap"
      :max-height="maxHeight"
      :font-size="fontSize"
      :copyable="copyable"
      :placeholder="placeholder"
      @update:model-value="onUpdate"
    />
    <CodeBlock
      v-else-if="hasContent"
      :code="content"
      :language="language"
      :wrap="wrap"
      :max-height="maxHeight"
      :font-size="fontSize"
      :copyable="copyable"
      :disabled="disabled"
    />
    <div v-else-if="placeholder" class="openloom-code-block-placeholder" :class="{ 'is-disabled': disabled }">{{ placeholder }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
import CodeBlock from "@/components/shared/CodeBlock.vue";
import CodeBlockEditor from "@/components/shared/CodeBlockEditor.vue";

defineOptions({ name: "CodeBlockRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits<{ (event: "update:modelValue", value: string): void }>();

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

/** 表单值唯一来源：绑定字段经 ComponentRenderer 回写为 modelValue */
const content = computed(() => String(props.modelValue ?? ""));
const hasContent = computed(() => content.value.trim().length > 0);

const disabled = computed(() => componentProps.value.disabled === true);
const readonly = computed(() => componentProps.value.readonly === true);

/** 设计态只读，避免点画布就进输入；preview/render 可编辑（与文本域一致） */
const canEdit = computed(() => props.mode !== "design" && !disabled.value && !readonly.value);

const language = computed(() => String(componentProps.value.language ?? "sql"));
const wrap = computed(() => componentProps.value.wrap !== false);
const copyable = computed(() => componentProps.value.copyable !== false);
const maxHeight = computed(() => String(componentProps.value.maxHeight ?? "40vh"));
const fontSize = computed(() => {
  const value = Number(componentProps.value.fontSize);
  return Number.isFinite(value) && value > 0 ? value : 14;
});
const placeholder = computed(() => String(componentProps.value.placeholder ?? "请输入代码"));

const editorRef = ref<InstanceType<typeof CodeBlockEditor>>();

function onUpdate(value: string) {
  emit("update:modelValue", value);
  props.eventHandlers?.input?.(value);
}

/** editor 是原生 textarea 叠加层，focus/blur 由外层容器冒泡捕获 */
function onFocusIn(event: FocusEvent) {
  if (!canEdit.value) return;
  props.eventHandlers?.focus?.(event);
}

function onFocusOut(event: FocusEvent) {
  if (!canEdit.value) return;
  const next = event.relatedTarget as Node | null;
  if (next && (event.currentTarget as HTMLElement).contains(next)) return;
  props.eventHandlers?.change?.(content.value);
  props.eventHandlers?.blur?.(event);
}

function focus() {
  editorRef.value?.focus();
}

function blur() {
  editorRef.value?.blur();
}

function select() {
  editorRef.value?.select();
}

function clear() {
  if (editorRef.value) editorRef.value.clear();
  else onUpdate("");
}

defineExpose({ focus, blur, select, clear });
</script>

<style scoped>
/* el-form-item__content 是 flex 容器，自适应容器会被压到最小内容宽，需显式占满并允许收缩 */
.openloom-code-block-value {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
}

.openloom-code-block-placeholder {
  box-sizing: border-box;
  width: 100%;
  padding: 12px 16px;
  border: 1px dashed #d0d7de;
  border-radius: 6px;
  background: #f6f8fa;
  color: #8a919f;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.openloom-code-block-placeholder.is-disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

:global(html.dark) .openloom-code-block-placeholder {
  border-color: #30363d;
  background: #161b22;
  color: #8b949e;
}
</style>
