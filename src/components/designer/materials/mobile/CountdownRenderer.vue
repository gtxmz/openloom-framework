<template>
  <!-- Vant 组件名为 van-count-down（count-down 目录），不是 van-countdown -->
  <van-count-down
    :time="time"
    :format="schema.props?.format || 'HH:mm:ss'"
    :millisecond="!!schema.props?.millisecond"
    :auto-start="schema.props?.autoStart !== false"
    v-on="eventHandlers"
    :style="rootStyle"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";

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

const time = computed(() => {
  const v = Number(props.schema.props?.time);
  return isNaN(v) || v < 0 ? 3600000 : v;
});
</script>
