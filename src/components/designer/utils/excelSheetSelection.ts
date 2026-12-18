/**
 * Excel 表格在画布上的单元格选区共享状态。
 *
 * 画布内的框选由渲染器维护，属性面板（单元格样式编辑器）需要读取同一份选区
 * 来显示作用范围与写入目标；两者分属不同组件树，故以模块级状态共享，
 * 并带 componentId 区分不同表格，避免串表。
 */
import { ref, type Ref } from "vue";
import type { ExcelRect } from "./excelGrid";

export interface ExcelSheetSelectionState {
  componentId: string;
  rect: ExcelRect;
}

const state = ref<ExcelSheetSelectionState | null>(null);

/** 记录某个表格的当前选区（rect 为 null 等价于清空） */
export function setExcelSheetSelection(componentId: string, rect: ExcelRect | null): void {
  if (!rect) {
    clearExcelSheetSelection(componentId);
    return;
  }
  state.value = { componentId, rect: { ...rect } };
}

/** 清空选区：不传 componentId 时无条件清空 */
export function clearExcelSheetSelection(componentId?: string): void {
  if (!componentId || state.value?.componentId === componentId) state.value = null;
}

/** 读取选区状态（响应式） */
export function useExcelSheetSelection(): Ref<ExcelSheetSelectionState | null> {
  return state;
}