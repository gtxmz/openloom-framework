/**
 * list-items 属性编辑器的条目字段纯逻辑
 *
 * 抽成纯函数便于单元测试，编辑器只负责渲染与事件转发。
 */

import type { ListItemFieldConfig } from "../../../types/component";

/**
 * 条目字段是否显示
 * @param field 字段配置
 * @param item 当前条目
 * @param index 条目索引
 */
export function isListItemFieldVisible(field: ListItemFieldConfig, item: Record<string, any>, index: number): boolean {
  return field.show ? field.show(item, index) : true;
}

/**
 * 应用条目字段变更：写入新值并清空声明的互斥字段
 *
 * 用于「校验方式」这类单选字段：切换时清空另一侧的输入内容，
 * 避免配置里残留永不生效的死数据。
 * @param item 当前条目
 * @param field 字段配置
 * @param value 新值
 * @returns 新的条目对象（不修改原对象）
 */
export function applyListItemFieldChange(
  item: Record<string, any>,
  field: ListItemFieldConfig,
  value: any
): Record<string, any> {
  const next: Record<string, any> = { ...item, [field.name]: value };
  for (const name of field.clearFields || []) {
    next[name] = undefined;
  }
  return next;
}
