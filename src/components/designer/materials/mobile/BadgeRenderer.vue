<template>
  <!-- 外层包装控制行内/块级布局；van-badge 自身保持内容自适应（内部 wrapper 为 inline-block），
       否则直接把 display:block 设在 van-badge 上会把内部 wrapper 撑成整行宽，
       徽标气泡相对 wrapper 右上角绝对定位，会被推到行最右侧 -->
  <span class="badge-wrapper" :style="rootStyle">
    <van-badge
      :content="content"
      :max="schema.props?.max"
      :dot="!!schema.props?.dot"
      :color="schema.props?.color || undefined"
      :position="(schema.props?.position || 'top-right') as any"
      :show-zero="schema.props?.showZero !== false"
    >
      <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
      <slot v-if="isDesign" />
      <!-- 预览/渲染模式：渲染子组件（徽标挂在子组件上显示额外内容） -->
      <template v-else>
        <template v-if="(schema.children || []).length">
          <ComponentRenderer v-for="child in schema.children" :key="child.id" :schema="child" :mode="mode" />
        </template>
        <!-- 无子组件时的占位展示 -->
        <div v-else class="badge-child">内容</div>
      </template>
    </van-badge>
  </span>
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
// 默认适应内容（inline-block），开启独占一行后为 block（仅外层块级化，不影响徽标气泡定位）
const rootStyle = computed(() => ({
  ...props.style,
  display: props.schema.props?.blockDisplay === true ? ("block" as const) : ("inline-block" as const),
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));

const content = computed(() => {
  const v = props.schema.props?.content;
  return v === undefined || v === null || v === "" ? undefined : v;
});
</script>

<style scoped>
.badge-child {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f2f3f5;
  border-radius: 4px;
  font-size: 12px;
  color: #646566;
}
</style>
