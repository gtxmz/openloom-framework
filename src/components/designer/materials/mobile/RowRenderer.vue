<template>
  <van-row
    :gutter="schema.props?.gutter ?? 0"
    :justify="schema.props?.justify || 'start'"
    :align="schema.props?.align || 'top'"
    :style="rootStyle"
  >
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：自行渲染子组件（栅格列） -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </van-row>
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
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));
</script>
