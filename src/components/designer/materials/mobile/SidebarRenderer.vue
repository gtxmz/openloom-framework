<template>
  <van-sidebar v-model="activeIndex" :style="rootStyle" @change="onChange">
    <van-sidebar-item
      v-for="(item, index) in items"
      :key="index"
      :title="item.text"
      :badge="item.badge"
      :dot="!!item.dot"
      :disabled="item.disabled"
    />
  </van-sidebar>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import type { ComponentSchema } from "../../types";

interface SidebarItem {
  text: string;
  badge?: string | number;
  /** 小圆点角标 */
  dot?: boolean;
  disabled?: boolean;
}

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const items = computed<SidebarItem[]>(() => props.schema.props?.items || []);

/** 组件值为选中导航项的下标 */
const activeIndex = ref<number>(Number(props.modelValue) || 0);

watch(
  () => props.modelValue,
  val => {
    const idx = Number(val) || 0;
    if (idx !== activeIndex.value) activeIndex.value = idx;
  }
);

function onChange(index: number) {
  if (isDesign.value) return;
  emit("update:modelValue", index);
  props.eventHandlers?.change?.(index);
}
</script>
