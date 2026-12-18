<template>
  <el-header v-bind="bindProps" :style="[headerStyle, style]">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-header>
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

// 显式以内联样式设置高度与 flexShrink，确保设计模式与预览/渲染模式行为一致
const headerStyle = computed(() => ({
  height: props.schema.props?.height || "60px",
  flexShrink: 0
}));
</script>

<style scoped></style>
