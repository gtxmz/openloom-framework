<template>
  <ComponentRenderer :schema="schema" :mode="mode" :model-value="cellValue" @update:model-value="onUpdate" />
</template>

<script setup lang="ts">
/**
 * 在线组件内渲染「设计器子组件」的入口（移动端）
 *
 * 移动端没有 Element Plus 表单上下文，不包 CellFormWrapper；
 * 只按单元格语义 provide 行上下文，让子组件事件代码拿到 row / rows / rowIndex / field。
 */
import { computed, defineAsyncComponent, provide, reactive } from "vue";
import type { ComponentSchema } from "../types";
import { DYNAMIC_ROWS_CELL_KEY } from "../hooks/useDynamicRowsContext";

defineOptions({ name: "SchemaCellRenderer" });

type OnlineSchemaCell = {
  rows: any[];
  row: Record<string, any>;
  rowIndex: number;
  field: string;
  containerId: string;
};

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  cell?: OnlineSchemaCell;
}>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const ComponentRenderer = defineAsyncComponent(() => import("../materials/ComponentRenderer.vue"));

if (props.cell) {
  provide(
    DYNAMIC_ROWS_CELL_KEY,
    reactive({
      get rows() {
        return props.cell!.rows;
      },
      get row() {
        return props.cell!.row;
      },
      get rowIndex() {
        return props.cell!.rowIndex;
      },
      get field() {
        return props.cell!.field;
      },
      get containerId() {
        return props.cell!.containerId;
      }
    })
  );
}

const cellValue = computed(() => (props.cell ? props.cell.row[props.cell.field] : props.modelValue));

function onUpdate(value: any) {
  if (props.cell) props.cell.row[props.cell.field] = value;
  emit("update:modelValue", value);
}
</script>
