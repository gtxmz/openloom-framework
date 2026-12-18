<template>
  <div class="default-renderer" :style="style">
    <span class="default-renderer__type">{{ schema.type }}</span>
    <span class="default-renderer__label">{{ schema.label || "未知组件" }}</span>
  </div>
</template>

<script setup lang="ts">
import type { ComponentSchema } from "../types";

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
.default-renderer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
  background: #fafafa;
  color: #909399;
  font-size: 13px;
}

.default-renderer__type {
  padding: 2px 6px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  border-radius: 3px;
  font-size: 12px;
  font-family: monospace;
}
</style>
