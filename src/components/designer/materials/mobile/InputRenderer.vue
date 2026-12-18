<template>
  <van-field
    ref="fieldRef"
    v-bind="{ ...requiredAttrs, ...bindProps }"
    v-on="eventHandlers"
    :model-value="modelValue"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template v-if="customLeftIcon" #left-icon>
      <IconValue :icon="customLeftIcon" />
    </template>
    <template v-if="customRightIcon" #right-icon>
      <IconValue :icon="customRightIcon" />
    </template>
  </van-field>
</template>

<script setup lang="ts">
import { computed, inject, ref } from "vue";
import type { FieldType, FieldInstance } from "vant";
import type { ComponentSchema } from "../../types";
import IconValue from "@/components/IconValue/index.vue";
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
  // 输入类型映射：number 时弹出移动端数字键盘，digit 仅允许整数（Vant 类型：text/tel/digit/number/password 等）
  const type = p.inputType === "number" ? "number" : (p.inputType as FieldType) || "text";
  return {
    label: props.schema.label,
    name: props.schema.field || undefined,
    placeholder: p.placeholder,
    disabled: p.disabled || formDisabled.value,
    readonly: permReadonly.value,
    clearable: p.clearable !== false,
    maxlength: p.maxlength,
    type,
    inputAlign: p.inputAlign || "left",
    clearTrigger: p.clearTrigger || "focus",
    autofocus: !!p.autofocus,
    leftIcon: vantIconOrUndefined(p.leftIcon),
    rightIcon: vantIconOrUndefined(p.rightIcon)
  };
});

/** 必填星号与行内校验（输入类按表单校验时机触发） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true }));

// 含冒号的图标值（iconify / 自定义 SVG）无法走 Vant 的 icon prop，改用插槽渲染；Vant 图标名仍走 prop
const customLeftIcon = computed(() => customIconValue(props.schema.props?.leftIcon));
const customRightIcon = computed(() => customIconValue(props.schema.props?.rightIcon));

function customIconValue(value?: string): string {
  return value && value.includes(":") ? value : "";
}

function vantIconOrUndefined(value?: string): string | undefined {
  return value && !value.includes(":") ? value : undefined;
}

// ============================================================
// 导出方法（与 PC 端对齐，供 api.callMethod 调用）
// ============================================================
const fieldRef = ref<FieldInstance>();

/** 使输入框获取焦点 */
function focus() {
  fieldRef.value?.focus();
}

/** 使输入框失去焦点 */
function blur() {
  fieldRef.value?.blur();
}

/** 选中输入框中的文字 */
function select() {
  (fieldRef.value?.$el as HTMLElement | undefined)?.querySelector("input")?.select();
}

/** 清空输入框的值 */
function clear() {
  emit("update:modelValue", "");
}

defineExpose({ focus, blur, select, clear });
</script>
