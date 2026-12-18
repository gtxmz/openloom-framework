<template>
  <el-image v-bind="imageProps" :style="[imageSizeStyle, style]">
    <template #error>
      <div class="image-error">
        <el-icon><Picture /></el-icon>
      </div>
    </template>
  </el-image>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Picture } from "@element-plus/icons-vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const imageProps = computed(() => {
  const { width, height, ...rest } = props.schema.props || {};
  return rest;
});

// 兼容新旧组件：优先从 schema.style 读取，回退到 schema.props
const imageSizeStyle = computed(() => {
  const s = props.schema.style || {};
  const p = props.schema.props || {};
  const result: Record<string, any> = {};
  if (s.width || p.width) result.width = s.width || p.width;
  if (s.height || p.height) result.height = s.height || p.height;
  return result;
});
</script>

<style scoped>
.image-error {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #f5f7fa;
  color: #909399;
  font-size: 30px;
}
</style>
