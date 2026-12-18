<template>
  <el-divider v-bind="bindProps" :style="style">
    <span v-if="schema.label">{{ schema.label }}</span>
  </el-divider>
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

const bindProps = computed(() => ({ ...props.schema.props }));
</script>
