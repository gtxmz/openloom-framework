<template>
  <van-col :span="schema.props?.span ?? 12" :offset="schema.props?.offset ?? 0" :style="rootStyle">
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：自行渲染子组件 -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </van-col>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
// 栅格列在设计模式下由画布直接管理子组件拖拽，不加 pointer-events: none（保持与 PC 端 ColRenderer 行为一致）
const rootStyle = computed(() => ({ ...props.style, minHeight: "10px" }));
</script>
