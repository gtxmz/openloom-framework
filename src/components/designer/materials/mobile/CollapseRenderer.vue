<template>
  <van-collapse v-model="activeNames" :accordion="schema.props?.accordion" v-on="eventHandlers" :style="rootStyle">
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：自行渲染折叠项子组件（ComponentRenderer 不传插槽） -->
    <template v-else>
      <van-collapse-item
        v-for="item in schema.children || []"
        :key="item.id"
        :title="item.props?.title"
        :name="item.props?.name"
        :disabled="item.props?.disabled"
      >
        <ComponentRenderer v-for="child in item.children || []" :key="child.id" :schema="child" :mode="mode" />
      </van-collapse-item>
    </template>
  </van-collapse>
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

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const activeNames = ref<any[]>([...(props.schema.props?.modelValue || [])]);
</script>
