<template>
  <el-aside v-bind="bindProps" :style="[asideStyle, style]">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-aside>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const bindProps = computed(() => {
  const { hidden, ...rest } = props.schema.props || {};
  return rest;
});

// 显式以内联样式设置宽度与 flexShrink，确保设计模式与预览/渲染模式行为一致。
// el-aside 虽内置 width 属性 → CSS 变量机制，但内联样式优先级最高，可规避
// CSS 变量未生效或被覆盖导致宽度异常（如预览时宽度仅剩内容宽度）的问题。
const asideStyle = computed(() => ({
  width: props.schema.props?.width || "300px",
  flexShrink: 0
}));
</script>

<style scoped></style>
