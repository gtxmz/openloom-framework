<template>
  <CellFormWrapper
    v-if="cell"
    :rows="cell?.rows ?? []"
    :row-model="cell?.row ?? {}"
    :row-index="cell?.rowIndex ?? 0"
    :field="cell?.field ?? ''"
    :container-id="cell?.containerId ?? ''"
  >
    <ComponentRenderer :schema="schema" :mode="mode" :model-value="cellValue" @update:model-value="onUpdate" />
  </CellFormWrapper>
  <ComponentRenderer v-else :schema="schema" :mode="mode" :model-value="modelValue" @update:model-value="onUpdate" />
</template>

<script setup lang="ts">
/**
 * 在线组件内渲染「设计器子组件」的入口（PC 端）
 *
 * 在线组件的子节点来自 schema.children，由宿主通过 props.__host.children 下发。
 * 传 cell 时按动态行/卡片列表的单元格语义渲染：行对象作为表单数据源，
 * 子组件事件代码里可直接拿到 row / rows / rowIndex / field。
 */
import { computed, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../types";
import CellFormWrapper from "../materials/form/CellFormWrapper.vue";

defineOptions({ name: "SchemaCellRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  cell?: OnlineSchemaCell;
}>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

type OnlineSchemaCell = {
  rows: any[];
  row: Record<string, any>;
  rowIndex: number;
  field: string;
  containerId: string;
};

// 递归渲染器与 ComponentRenderer 之间存在循环依赖，异步引入打断
const ComponentRenderer = defineAsyncComponent(() => import("../materials/ComponentRenderer.vue"));

const cellValue = computed(() => (props.cell ? props.cell.row[props.cell.field] : props.modelValue));

function onUpdate(value: any) {
  if (props.cell) props.cell.row[props.cell.field] = value;
  emit("update:modelValue", value);
}
</script>
