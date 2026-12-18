<template>
  <el-alert v-bind="bindProps" :style="style" />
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

const bindProps = computed(() => ({
  ...props.schema.props,
  closable: props.mode === "design" ? false : props.schema.props?.closable
}));
</script>
