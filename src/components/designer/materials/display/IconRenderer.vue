<template>
  <span class="icon-renderer" :style="style">
    <IconValue
      v-if="schema.props?.icon"
      :icon="schema.props.icon"
      :size="schema.props?.size || 24"
      :color="schema.props?.color"
    />
    <span v-else class="icon-placeholder">图标</span>
  </span>
</template>

<script setup lang="ts">
import IconValue from "@/components/IconValue/index.vue";
import type { ComponentSchema } from "../../types";

defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);
</script>

<style scoped>
.icon-renderer {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.icon-placeholder {
  color: #c0c4cc;
  font-size: 12px;
  padding: 4px 8px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
}
</style>
