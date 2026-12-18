<template>
  <van-field
    ref="fieldRef"
    v-bind="{ ...requiredAttrs, ...bindProps }"
    v-on="eventHandlers"
    :model-value="modelValue"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import { computed, inject, ref } from "vue";
import type { FieldType, FieldInstance } from "vant";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";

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

/** 权限只读：走 van-field 原生 readonly（可读可选中、不可输入），不灰化 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    label: props.schema.label,
    name: props.schema.field || undefined,
    type: "textarea" as FieldType,
    placeholder: p.placeholder,
    disabled: p.disabled || formDisabled.value,
    readonly: permReadonly.value,
    clearable: p.clearable !== false,
    maxlength: p.maxlength,
    rows: p.rows || 2,
    autosize: p.autosize || false,
    showWordLimit: p.showWordLimit && !!p.maxlength,
    inputAlign: p.inputAlign || "left",
    autofocus: !!p.autofocus
  };
});

/** 必填星号与行内校验（输入类按表单校验时机触发） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true }));

// ============================================================
// 导出方法（与 PC 端对齐，供 api.callMethod 调用）
// ============================================================
const fieldRef = ref<FieldInstance>();

/** 使文本域获取焦点 */
function focus() {
  fieldRef.value?.focus();
}

/** 使文本域失去焦点 */
function blur() {
  fieldRef.value?.blur();
}

/** 选中文本域中的文字 */
function select() {
  (fieldRef.value?.$el as HTMLElement | undefined)?.querySelector("textarea")?.select();
}

/** 清空文本域的值 */
function clear() {
  emit("update:modelValue", "");
}

defineExpose({ focus, blur, select, clear });
</script>
