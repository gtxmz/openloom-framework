<template>
  <el-container v-bind="bindProps" :direction="computedDirection" :style="[containerStyle, style]">
    <template v-if="schema.children && schema.children.length">
      <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-container>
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
  // direction 由子组件类型自动判断，不再从 props 透传，避免历史 schema 残留的 direction 干扰
  const { hidden, direction, ...rest } = props.schema.props || {};
  return rest;
});

// 根据子组件类型自动判断方向（与 el-container 原生自动检测语义一致）：
//   含 aside 子组件 → 水平（horizontal）；否则 → 垂直（vertical）
// 显式传入 direction 以规避 el-container 通过 vNode.type.name 检测子组件时，
// 因 ComponentRenderer 包裹导致 ElHeader/ElFooter 无法被识别的问题
const computedDirection = computed<"horizontal" | "vertical">(() => {
  if (props.schema.children?.some(c => c.type === "aside")) return "horizontal";
  return "vertical";
});

// 作为外层容器的子组件时占满剩余空间（flex:1）；
// 在非 flex 父级中 flex 属性会被忽略，不影响根容器正常布局
const containerStyle = computed(() => ({
  flex: "1",
  minWidth: 0
}));
</script>

<style scoped></style>
