<template>
  <van-swipe-cell
    ref="swipeRef"
    :disabled="schema.props?.disabled"
    :threshold="schema.props?.threshold || undefined"
    :style="rootStyle"
    v-on="eventHandlers"
  >
    <template v-if="leftOptions.length" #left>
      <van-button
        v-for="(btn, index) in leftOptions"
        :key="'left-' + index"
        :type="btn.type || 'default'"
        square
        class="swipe-cell-btn"
        @click="onClickSide('clickLeft', index)"
      >
        {{ btn.text }}
      </van-button>
    </template>
    <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
    <slot v-if="isDesign" />
    <!-- 预览/渲染模式：渲染单元格内容子组件 -->
    <template v-else>
      <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
    </template>
    <template v-if="rightOptions.length" #right>
      <van-button
        v-for="(btn, index) in rightOptions"
        :key="'right-' + index"
        :type="btn.type || 'default'"
        square
        class="swipe-cell-btn"
        @click="onClickSide('clickRight', index)"
      >
        {{ btn.text }}
      </van-button>
    </template>
  </van-swipe-cell>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

interface SwipeOption {
  text: string;
  type?: "default" | "primary" | "success" | "warning" | "danger";
}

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

const swipeRef = ref();

const leftOptions = computed<SwipeOption[]>(() => props.schema.props?.leftOptions || []);
const rightOptions = computed<SwipeOption[]>(() => props.schema.props?.rightOptions || []);

/** 点击左/右侧操作按钮（Vant 无 clickLeft/clickRight 原生事件，手动派发） */
function onClickSide(eventName: "clickLeft" | "clickRight", index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.[eventName]?.(index);
}

/** 打开侧滑区域（供 api.callMethod 调用） */
function open(position?: "left" | "right") {
  swipeRef.value?.open(position);
}

/** 关闭侧滑区域（供 api.callMethod 调用） */
function close(position?: "left" | "right") {
  swipeRef.value?.close(position);
}

defineExpose({ open, close });
</script>

<style scoped>
.swipe-cell-btn {
  height: 100%;
}
</style>
