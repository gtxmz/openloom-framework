<template>
  <van-sticky
    :offset-top="schema.props?.offsetTop ?? 0"
    :offset-bottom="schema.props?.offsetBottom ?? 0"
    :position="(schema.props?.position || 'top') as any"
    :style="rootStyle"
  >
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：渲染子组件 -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </van-sticky>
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

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style }));
</script>
