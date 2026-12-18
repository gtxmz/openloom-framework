import type { InjectionKey } from "vue";

/**
 * DynamicRows 单元格上下文
 * 由 CellFormWrapper provide，ComponentRenderer inject
 * 使列组件的事件处理器中可以访问当前行数据、行索引、字段名
 */
export interface DynamicRowsCellContext {
  /** 全部行数据 */
  rows: any[];
  /** 当前行响应式数据 */
  row: Record<string, any>;
  /** 行索引（从 0 开始） */
  rowIndex: number;
  /** 当前列字段名 */
  field: string;
  /** 父容器（动态行/卡片列表）组件 ID，用于复合注册键 `${容器ID}_${行索引}_${组件ID}` */
  containerId: string;
}

export const DYNAMIC_ROWS_CELL_KEY: InjectionKey<DynamicRowsCellContext> = Symbol("dynamicRowsCell");
