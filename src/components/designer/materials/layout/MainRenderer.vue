<template>
  <el-main v-bind="bindProps" :style="[mainStyle, style]">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-main>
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

// 显式以内联样式设置 flex:1 与 minWidth:0，确保设计模式与预览/渲染模式行为一致：
// main 作为"占满剩余空间"的子组件，flex:1 使其在水平/垂直布局中均撑满剩余区域
const mainStyle = computed(() => ({
  flex: "1",
  minWidth: 0
}));
</script>

<style scoped></style>
