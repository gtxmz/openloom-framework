<template>
  <van-index-bar
    :sticky="schema.props?.sticky !== false"
    :sticky-offset-top="schema.props?.stickyOffsetTop || undefined"
    :highlight-color="schema.props?.highlightColor || undefined"
    :style="rootStyle"
    v-on="eventHandlers"
    @touchmove.stop
  >
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：每个子组件前插入索引锚点（索引值取子组件 props.index，回退到组件名称） -->
    <template v-else>
      <template v-for="child in schema.children || []" :key="child.id">
        <van-index-anchor :index="child.props?.index ?? child.label" />
        <ComponentRenderer :schema="child" :mode="mode" />
      </template>
    </template>
  </van-index-bar>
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
