<template>
  <slot />
</template>

<script setup lang="ts">
/**
 * 卡片列表字段单元格上下文包装器
 *
 * 与 DynamicRows 的 CellFormWrapper 类似，但移动端（Vant）字段组件不依赖
 * el-form 上下文（el-form-item 校验），因此无需代理 formContextKey，
 * 仅 provide 行上下文（DYNAMIC_ROWS_CELL_KEY），使字段内的子组件事件处理器
 * 可以访问当前行数据（row）、全部行数据（rows）、行索引（rowIndex）、字段名（field）。
 */
import { reactive, provide } from "vue";
import { DYNAMIC_ROWS_CELL_KEY } from "../../hooks/useDynamicRowsContext";

defineOptions({ name: "CardFieldCell" });

const props = defineProps<{
  /** 全部行数据 */
  rows: any[];
  /** 当前行数据对象（Vue reactive 对象） */
  rowModel: Record<string, any>;
  /** 当前行索引（从 0 开始） */
  rowIndex: number;
  /** 当前字段名 */
  field: string;
  /** 父容器（卡片列表）组件 ID，用于复合注册键 */
  containerId: string;
}>();

// reactive 包裹使 getter 变为响应式，确保 props 变化时 computed eventContext 能重新求值
// row 和 rows 必须使用 getter，否则 provide 在 setup 阶段仅执行一次，
// wrapper.row 会被固定为创建时的旧行引用，rows 重建后事件处理器拿到的仍是旧行
provide(
  DYNAMIC_ROWS_CELL_KEY,
  reactive({
    get rows() {
      return props.rows;
    },
    get row() {
      return props.rowModel;
    },
    get rowIndex() {
      return props.rowIndex;
    },
    get field() {
      return props.field;
    },
    get containerId() {
      return props.containerId;
    }
  })
);
</script>
