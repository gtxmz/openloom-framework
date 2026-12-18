<template>
  <van-circle
    :rate="rate"
    :speed="schema.props?.speed ?? 50"
    :text="schema.props?.text || `${rate}%`"
    :size="schema.props?.size || undefined"
    :color="schema.props?.color || undefined"
    :stroke-width="schema.props?.strokeWidth || undefined"
    :layer-color="schema.props?.layerColor || undefined"
    :clockwise="schema.props?.clockwise !== false"
    :start-position="(schema.props?.startPosition || 'top') as any"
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

const rate = computed(() => {
  const v = Number(props.schema.props?.rate);
  if (isNaN(v)) return 70;
  return Math.min(100, Math.max(0, v));
});
</script>
