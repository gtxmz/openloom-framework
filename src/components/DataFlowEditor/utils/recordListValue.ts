/**
 * 行编辑控件（record-list）的取值辅助。
 */

import type { DfPropertyField } from "../types/meta";

/**
 * 下拉显示值兜底：行内未填时展示字段声明的默认值（只影响显示，不写回行数据）
 *
 * @param row   行对象
 * @param field 行内子字段声明
 * @returns 用于下拉显示的值
 */
export const selectValueOf = (row: Record<string, any>, field: DfPropertyField): any => {
  const value = row[field.name];
  if (value !== undefined && value !== null && value !== "") return value;
  const fallback = field.defaultValue;
  return fallback === undefined || fallback === null || fallback === "" ? undefined : fallback;
};
