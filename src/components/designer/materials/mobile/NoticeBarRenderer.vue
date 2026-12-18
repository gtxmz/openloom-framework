<template>
  <van-notice-bar v-bind="bindProps" v-on="eventHandlers" :style="rootStyle">
    <template v-if="customLeftIcon" #left-icon>
      <IconValue :icon="customLeftIcon" />
    </template>
  </van-notice-bar>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";
import IconValue from "@/components/IconValue/index.vue";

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

const bindProps = computed(() => {
  const p = props.schema.props || {};
  return {
    text: p.text || "",
    scrollable: p.scrollable !== false,
    wrapable: !!p.wrapable,
    mode: p.mode || undefined,
    color: p.color || undefined,
    background: p.background || undefined,
    leftIcon: p.leftIcon && !p.leftIcon.includes(":") ? p.leftIcon : undefined,
    speed: p.speed || undefined,
    delay: p.delay !== undefined ? Number(p.delay) : undefined
  };
});

// 含冒号的图标值（iconify / 自定义 SVG）走 left-icon 插槽；Vant 图标名仍走 prop
const customLeftIcon = computed(() => {
  const value = props.schema.props?.leftIcon;
  return value && value.includes(":") ? value : "";
});
</script>
