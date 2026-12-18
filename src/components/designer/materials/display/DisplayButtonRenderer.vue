<template>
  <el-button v-bind="buttonProps" v-on="btnEventHandlers" :style="style">
    <template v-if="schema.props?.icon" #icon>
      <el-icon><component :is="schema.props.icon" /></el-icon>
    </template>
    {{ schema.props?.text || schema.props?.label || "按钮" }}
  </el-button>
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

defineEmits(["update:modelValue"]);

const buttonProps = computed(() => {
  const { text, label, icon, ...rest } = props.schema.props || {};
  return rest;
});

// 将 eventHandlers 中的 click 事件绑定到按钮
const btnEventHandlers = computed(() => {
  const handlers: Record<string, (...args: any[]) => void> = {};
  if (props.eventHandlers?.click) {
    handlers.click = props.eventHandlers.click;
  }
  return handlers;
});

defineExpose({});
</script>
