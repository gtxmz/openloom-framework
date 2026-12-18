<template>
  <el-scrollbar
    ref="scrollbarRef"
    v-bind="scrollbarProps"
    :style="style"
    :distance="schema.props?.distance || 0"
    @scroll="handleScroll"
    @end-reached="handleEndReached"
  >
    <template v-if="visibleChildren.length">
      <ComponentRenderer v-for="child in visibleChildren" :key="child.id" :schema="child" :mode="mode" />
    </template>
  </el-scrollbar>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const visibleChildren = computed(() => props.schema.children || []);

const scrollbarProps = computed(() => {
  const p = props.schema.props || {};
  const result: Record<string, any> = {};

  if (p.height) result.height = p.height;
  if (p.maxHeight) result["max-height"] = p.maxHeight;
  if (p.always !== undefined) result.always = p.always;
  if (p.native !== undefined) result.native = p.native;
  if (p.noresize !== undefined) result.noresize = p.noresize;
  if (p.tag) result.tag = p.tag;
  if (p.minSize !== undefined) result["min-size"] = p.minSize;
  if (p.wrapStyle) result["wrap-style"] = p.wrapStyle;
  if (p.wrapClass) result["wrap-class"] = p.wrapClass;
  if (p.viewStyle) result["view-style"] = p.viewStyle;
  if (p.viewClass) result["view-class"] = p.viewClass;

  return result;
});

let lastEmitTime = 0;
const THROTTLE_INTERVAL = 150; // ms

function handleScroll({ scrollLeft, scrollTop }: { scrollLeft: number; scrollTop: number }) {
  const now = Date.now();
  if (now - lastEmitTime < THROTTLE_INTERVAL) return;
  lastEmitTime = now;
  props.eventHandlers?.scroll?.({ scrollLeft, scrollTop });
}

function handleEndReached(direction: string) {
  props.eventHandlers?.endReached?.(direction);
}

const scrollbarRef = ref();

function update() {
  scrollbarRef.value?.update();
}

function scrollTo(options: { left?: number; top?: number }) {
  scrollbarRef.value?.scrollTo(options);
}

function setScrollTop(top: number) {
  scrollbarRef.value?.setScrollTop(top);
}

function setScrollLeft(left: number) {
  scrollbarRef.value?.setScrollLeft(left);
}

defineExpose({ update, scrollTo, setScrollTop, setScrollLeft });
</script>

<style scoped></style>
