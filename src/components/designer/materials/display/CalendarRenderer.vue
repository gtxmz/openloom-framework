<template>
  <el-calendar ref="calendarRef" v-model="currentValue" :style="style" />
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const calendarRef = ref();

/** 选中指定日期 */
function pickDay(date: string) {
  calendarRef.value?.pickDay?.(date);
}

/** 设置选中日期 */
function selectDate(date: string) {
  calendarRef.value?.selectDate?.(date);
}

defineExpose({
  pickDay,
  selectDate
});

const currentValue = computed({
  get: () => props.modelValue || new Date(),
  set: (val: any) => emit("update:modelValue", val)
});
</script>
