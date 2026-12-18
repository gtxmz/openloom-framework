<template>
  <el-text v-bind="textProps" :style="[textStyle, style]">{{ displayContent }}</el-text>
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

const displayContent = computed(() => props.modelValue ?? props.schema.props?.content ?? "文本内容");

const textProps = computed(() => {
  const { content, ...rest } = props.schema.props || {};
  return rest;
});

// 截断显示时需要约束最大宽度，否则 el-text 的 truncated 不生效
// 行内 span 元素需要 display: inline-block 才能使 width/height 生效
// 使用 inline-block 而非 block，避免在 flex 容器中出现字体渲染差异
const textStyle = computed(() => {
  const p = props.schema.props || {};
  const s = props.schema.style || {};
  const result: Record<string, any> = {};
  if (p.truncated) {
    result.maxWidth = "100%";
    result.display = "inline-block";
  }
  // 兼容新旧组件：StylePanel 更新后写入 props+style，旧组件仅写入 style
  if (s.width || s.height || p.width || p.height) {
    result.display = "inline-block";
  }
  return result;
});
</script>
