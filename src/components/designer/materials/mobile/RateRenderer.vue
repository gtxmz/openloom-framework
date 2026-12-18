<template>
  <van-field
    v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
  >
    <template #input>
      <van-rate v-bind="bindProps" :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" />
    </template>
  </van-field>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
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

/** 必填星号（恒有值组件不生成校验规则） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema));

const emit = defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 权限只读：rate 只有禁用能力，置 disabled 保证不可操作，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    count: p.max || 5,
    disabled: p.disabled || formDisabled.value || permReadonly.value,
    allowHalf: p.allowHalf,
    size: p.size || 20
  };
});

// ============================================================
// 导出方法（与 PC 端对齐，供 api.callMethod 调用）
// ============================================================
/** 初始值快照（resetCurrentValue 时恢复） */
const initialValue = props.modelValue;

/** 手动设置评分的当前值 */
function setCurrentValue(val: number) {
  emit("update:modelValue", val);
}

/** 重置评分的当前值为初始值 */
function resetCurrentValue() {
  emit("update:modelValue", initialValue ?? 0);
}

defineExpose({ setCurrentValue, resetCurrentValue });
</script>
