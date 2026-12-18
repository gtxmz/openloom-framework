import type { InjectionKey } from "vue";

/**
 * 循环容器单元格上下文
 * 由 LoopCellWrapper provide，ComponentRenderer inject
 * 使列组件的事件处理器中可以访问当前行数据、行索引、字段名
 */
export interface LoopCellContext {
  /** 全部行数据 */
  rows: any[];
  /** 当前行响应式数据 */
  row: Record<string, any>;
  /** 行索引（从 0 开始） */
  rowIndex: number;
  /** 当前子组件字段名 */
  field: string;
  /** 父容器（循环容器）组件 ID，用于复合注册键 `${容器ID}_${行索引}_${组件ID}` */
  containerId: string;
  /** 模板子组件的原始 ID（克隆前，不含 __loop_${index} 后缀） */
  childId: string;
}

export const LOOP_CELL_KEY: InjectionKey<LoopCellContext> = Symbol("loopCell");
