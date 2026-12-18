<template>
  <van-tabs v-model:active="activeTab" :style="rootStyle">
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：自行渲染标签页子组件（ComponentRenderer 不传插槽） -->
    <template v-else>
      <van-tab
        v-for="pane in schema.children || []"
        :key="pane.id"
        :title="pane.props?.label || pane.label"
        :disabled="pane.props?.disabled"
      >
        <ComponentRenderer v-for="child in pane.children || []" :key="child.id" :schema="child" :mode="mode" />
      </van-tab>
    </template>
  </van-tabs>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent } from "vue";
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

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const activeTab = ref(0);
</script>
