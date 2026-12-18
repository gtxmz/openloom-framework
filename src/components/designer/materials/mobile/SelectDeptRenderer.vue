<template>
  <SimpleTreeField
    :schema="schema"
    :mode="mode"
    :model-value="modelValue"
    :event-handlers="eventHandlers"
    :style="style"
    :load-tree="loadDeptTree"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
/**
 * 移动端部门选择渲染器（值形态与 PC 一致：单选 id 字符串、多选 id 数组）
 */
import type { ComponentSchema } from "../../types";
import { deptApi } from "@/api/modules/platform/dept";
import SimpleTreeField from "./SimpleTreeField.vue";

defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

/** 部门树（后端按当前租户回落 compId） */
async function loadDeptTree(compId?: string): Promise<SimpleTreeType[]> {
  const { data } = await deptApi().getSimpleTree(compId);
  return data ?? [];
}
</script>
