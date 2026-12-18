<template>
  <div class="watermark-container" :style="wrapperStyle">
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：渲染子组件，水印覆盖在子组件之上 -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
      <div v-if="!(schema.children || []).length && !fullPage" class="watermark-empty-hint">可拖入组件到水印容器内</div>
    </template>
    <!-- 水印覆盖层：Vant 自带 pointer-events:none，不影响子组件交互；
         整页模式为 fixed 定位（手机框 transform 会将其约束在框内），局部模式为 absolute 覆盖本容器 -->
    <van-watermark
      :content="schema.props?.content || '水印'"
      :text-color="schema.props?.textColor || '#dcdfe6'"
      :full-page="fullPage"
      :rotate="rotate"
      :opacity="opacity"
      :gap-x="schema.props?.gapX"
      :gap-y="schema.props?.gapY"
      :width="schema.props?.width"
      :image="schema.props?.image || undefined"
    />
  </div>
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

const fullPage = computed(() => !!props.schema.props?.fullPage);
const rotate = computed(() => Number(props.schema.props?.rotate ?? -22));
const opacity = computed(() => {
  const v = props.schema.props?.opacity;
  return v === undefined || v === null || v === "" ? undefined : Number(v);
});

// van-watermark 局部模式为绝对定位覆盖层，需要一个相对定位且有最小高度的容器
const wrapperStyle = computed(() => ({
  ...props.style,
  position: "relative" as const,
  overflow: "hidden",
  ...(fullPage.value ? {} : { minHeight: props.schema.props?.height || "120px" }),
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));
</script>

<style scoped>
.watermark-container {
  width: 100%;
}
.watermark-empty-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: inherit;
  color: #c8c9cc;
  font-size: 12px;
}
</style>
