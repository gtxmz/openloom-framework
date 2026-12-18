<template>
  <SimpleTreeField
    :schema="schema"
    :mode="mode"
    :model-value="modelValue"
    :event-handlers="eventHandlers"
    :style="style"
    :load-tree="loadPostTree"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
/**
 * 移动端岗位选择渲染器（值形态与 PC 一致：单选 id 字符串、多选 id 数组）
 */
import type { ComponentSchema } from "../../types";
import { postApi } from "@/api/modules/platform/post";
import SimpleTreeField from "./SimpleTreeField.vue";

defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

/** 岗位树（后端按当前租户回落 compId） */
async function loadPostTree(compId?: string): Promise<SimpleTreeType[]> {
  const { data } = await postApi().getSimpleTree(compId);
  return data ?? [];
}
</script>
