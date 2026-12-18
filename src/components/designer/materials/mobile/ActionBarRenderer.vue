<template>
  <van-action-bar :safe-area-inset-bottom="schema.props?.safeAreaInsetBottom !== false" :style="rootStyle">
    <van-action-bar-button
      v-for="(item, index) in items"
      :key="index"
      :type="(item.type || 'default') as any"
      @click="onItemClick(index)"
    >
      {{ item.text }}
    </van-action-bar-button>
  </van-action-bar>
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
// van-action-bar 默认 position: fixed 固定在视口底部，会脱离画布，强制改为 static 在文档流内占位展示
const rootStyle = computed(() => ({
  ...props.style,
  position: "static" as const,
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));

const items = computed<Array<{ text: string; type?: string }>>(() => props.schema.props?.items || []);

function onItemClick(index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.onClick?.(index);
}
</script>
