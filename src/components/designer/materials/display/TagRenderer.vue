<template>
  <el-tag v-bind="tagProps" :style="[tagStyle, style]">{{ schema.props?.text || "标签" }}</el-tag>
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

defineEmits(["update:modelValue"]);

const tagProps = computed(() => {
  const { text, ...rest } = props.schema.props || {};
  return rest;
});

// el-tag 为行内块元素，width/height 效果有限，显式设置以确保生效
// 兼容新旧组件：检查 schema.style 和 schema.props
const tagStyle = computed(() => {
  const p = props.schema.props || {};
  const s = props.schema.style || {};
  const result: Record<string, any> = {};
  if (s.width || p.width) result.width = s.width || p.width;
  if (s.height || p.height) result.height = s.height || p.height;
  return result;
});
</script>
