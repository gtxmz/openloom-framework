<template>
  <el-avatar v-bind="avatarProps" :style="style" />
</template>

<script setup lang="ts">
import { computed, h } from "vue";
import type { ComponentSchema } from "../../types";
import IconValue from "@/components/IconValue/index.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const avatarProps = computed(() => {
  const { icon, ...rest } = props.schema.props || {};
  const result: Record<string, any> = { ...rest };
  if (icon) {
    // 统一走 IconValue：iconify / 自定义 SVG / Vant 图标名均可渲染
    result.icon = h(IconValue, { icon });
  }
  return result;
});
</script>
