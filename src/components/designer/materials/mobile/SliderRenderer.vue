<template>
  <van-field
    v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
  >
    <template #input>
      <van-slider v-bind="bindProps" :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" />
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

defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 权限只读：slider 只有禁用能力，置 disabled 保证不可拖动，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    min: p.min,
    max: p.max,
    step: p.step || 1,
    disabled: p.disabled || formDisabled.value || permReadonly.value,
    range: p.range
  };
});
</script>
