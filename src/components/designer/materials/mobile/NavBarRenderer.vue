<template>
  <van-nav-bar v-bind="bindProps" v-on="eventHandlers" :style="rootStyle" />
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

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    title: p.title,
    leftText: p.leftText,
    rightText: p.rightText,
    leftArrow: !!p.leftArrow,
    border: p.border !== false,
    fixed: !!p.fixed,
    safeAreaInsetTop: !!p.safeAreaInsetTop,
    leftDisabled: !!p.leftDisabled,
    rightDisabled: !!p.rightDisabled
  };
});
</script>
