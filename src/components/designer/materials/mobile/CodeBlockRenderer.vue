<template>
  <van-field
    v-bind="{ ...requiredAttrs, ...bindProps }"
    :model-value="content"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    @update:model-value="onUpdate"
  >
    <template #input>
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
          :disabled="fieldDisabled"
        />
        <div v-else-if="placeholder" class="openloom-code-block-placeholder" :class="{ 'is-disabled': fieldDisabled }">{{ placeholder }}</div>
      </div>
    </template>
  </van-field>
</template>

<script setup lang="ts">
import { computed, inject, ref } from "vue";
import type { ComponentSchema } from "../../types";
import CodeBlock from "@/components/shared/CodeBlock.vue";
import CodeBlockEditor from "@/components/shared/CodeBlockEditor.vue";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";

defineOptions({ name: "CodeBlockRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 权限只读：可读可选中、不可输入，不灰化 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const content = computed(() => String(props.modelValue ?? ""));
const hasContent = computed(() => content.value.trim().length > 0);

const fieldDisabled = computed(() => props.schema.props?.disabled === true || formDisabled.value);

/** 设计态只读，避免点画布就进输入；preview/render 可编辑（与文本域一致） */
const canEdit = computed(() => !isDesign.value && !fieldDisabled.value && !permReadonly.value);

const language = computed(() => String(props.schema.props?.language ?? "sql"));
const wrap = computed(() => props.schema.props?.wrap !== false);
const copyable = computed(() => props.schema.props?.copyable !== false);
const maxHeight = computed(() => String(props.schema.props?.maxHeight ?? "40vh"));
const fontSize = computed(() => {
  const value = Number(props.schema.props?.fontSize);
  return Number.isFinite(value) && value > 0 ? value : 14;
});
const placeholder = computed(() => String(props.schema.props?.placeholder ?? "请输入代码"));

/** 自定义 #input 插槽时 Vant 不会自动收值，必需 name + model-value 才能被 van-form 校验收集；
    标签宽度与对齐不在此覆盖，随 van-form 表单级配置继承（与其他字段保持同一列） */
const bindProps = computed(() => ({
  label: props.schema.label,
  name: props.schema.field || undefined,
  disabled: fieldDisabled.value,
  readonly: permReadonly.value
}));

/** 必填星号与行内校验 */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true }));

function onUpdate(value: string) {
  emit("update:modelValue", value);
  props.eventHandlers?.input?.(value);
}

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

// ============================================================
// 导出方法（与 PC 端对齐，供 api.callMethod 调用）
// ============================================================
const editorRef = ref<InstanceType<typeof CodeBlockEditor>>();

/** 使代码块编辑器获取焦点 */
function focus() {
  editorRef.value?.focus();
}

/** 使代码块编辑器失去焦点 */
function blur() {
  editorRef.value?.blur();
}

/** 选中编辑器中的全部文字 */
function select() {
  editorRef.value?.select();
}

/** 清空代码块的值 */
function clear() {
  if (editorRef.value) editorRef.value.clear();
  else emit("update:modelValue", "");
}

defineExpose({ focus, blur, select, clear });
</script>

<style scoped>
/* #input 插槽替换了原 input 元素，van-field__body 是 flex 容器，需自行占满 */
.openloom-code-block-value {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
}

/* Vant 的值列是 min-width:auto 的 flex 项：长代码会把整列撑到内容宽度，
   再被 .van-cell 的 overflow:hidden 裁掉——右边看不见，pre 也没有可滚动空间 */
:deep(.van-field__value) {
  min-width: 0;
}

/* 共享组件自带 16px 水平内边距会与 van-cell 的 16px 叠加，比普通输入文字更靠里；
   内层水平内边距归零后由 van-cell 的 16px 作唯一留白，且不侵入标签列 */
:deep(.openloom-code-editor-highlight),
:deep(.openloom-code-editor-input),
:deep(.openloom-code-editor-tip),
:deep(.openloom-code-block),
:deep(.openloom-code-block-bar) {
  padding-left: 0;
  padding-right: 0;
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
