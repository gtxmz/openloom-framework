<template>
  <el-descriptions v-bind="descProps" :style="style">
    <el-descriptions-item v-for="(item, index) in items" :key="index" :label="item.label">
      {{ item.value }}
    </el-descriptions-item>
  </el-descriptions>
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

const items = computed(() => props.schema.props?.items || []);

const descProps = computed(() => {
  const { items: _items, ...rest } = props.schema.props || {};
  return rest;
});
</script>
