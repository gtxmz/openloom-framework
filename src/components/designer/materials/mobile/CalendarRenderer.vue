<template>
  <van-field
    :label="schema.label || '日历'"
    :model-value="currentDate"
    placeholder="请选择日期"
    readonly
    is-link
    :style="rootStyle"
    @click="!isDesign && (showCalendar = true)"
  />
  <van-popup
    v-model:show="showCalendar"
    position="bottom"
    round
    :z-index="VANT_Z_INDEX"
    :teleport="resolveVantTeleportTarget()"
  >
    <van-calendar :title="schema.label || '选择日期'" :default-date="defaultDate" @confirm="onConfirm" />
  </van-popup>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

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

const emit = defineEmits(["update:modelValue"]);
const showCalendar = ref(false);
const currentDate = ref("");

const defaultDate = computed(() => {
  if (!currentDate.value) return undefined;
  const d = new Date(currentDate.value);
  return isNaN(d.getTime()) ? undefined : d;
});

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function onConfirm(date: Date) {
  currentDate.value = formatDate(date);
  emit("update:modelValue", currentDate.value);
  props.eventHandlers?.onSelect?.(currentDate.value);
  showCalendar.value = false;
}
</script>
