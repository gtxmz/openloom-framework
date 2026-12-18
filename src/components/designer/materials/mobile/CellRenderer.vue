<template>
  <van-cell-group
    :title="schema.props?.title"
    :border="schema.props?.border !== false"
    :inset="!!schema.props?.inset"
    :style="rootStyle"
  >
    <van-cell
      v-for="(item, index) in items"
      :key="index"
      :title="item.title"
      :value="item.value"
      :label="item.label"
      :is-link="!!item.isLink"
      :clickable="!!item.isLink"
      @click="onItemClick(index)"
    />
  </van-cell-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";

interface CellItem {
  title: string;
  value?: string;
  label?: string;
  isLink?: boolean;
}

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

const items = computed<CellItem[]>(() => props.schema.props?.items || []);

function onItemClick(index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.onClick?.(index);
}
</script>
