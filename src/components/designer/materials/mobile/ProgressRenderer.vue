<template>
  <van-progress
    :percentage="percentage"
    :show-pivot="schema.props?.showPivot !== false"
    :color="schema.props?.color || undefined"
    :track-color="schema.props?.trackColor || undefined"
    :pivot-text="schema.props?.pivotText || undefined"
    :text-color="schema.props?.textColor || undefined"
    :inactive="!!schema.props?.inactive"
    :stroke-width="schema.props?.strokeWidth || undefined"
    :style="rootStyle"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const percentage = computed(() => {
  const v = Number(props.schema.props?.percentage);
  if (isNaN(v)) return 50;
  return Math.min(100, Math.max(0, v));
});
</script>
