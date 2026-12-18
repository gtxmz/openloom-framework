<template>
  <van-text-ellipsis
    :content="schema.props?.text || ''"
    :rows="schema.props?.rows ?? 1"
    :expand-text="schema.props?.expandText || '展开'"
    :collapse-text="schema.props?.collapseText || '收起'"
    :position="(schema.props?.position || 'end') as any"
    :dots="schema.props?.dots || '…'"
    :style="rootStyle"
    @click="onClick"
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

function onClick() {
  if (isDesign.value) return;
  props.eventHandlers?.click?.();
}
</script>
