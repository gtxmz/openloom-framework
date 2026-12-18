import type { ComponentSchema } from "../../types";

/** 列渲染函数内 renderSchema 的调用选项 */
export interface CellSchemaRenderOptions {
  /** 显式指定组件值；不传时按 schema.field 从当前行自动注入 */
  modelValue?: any;
}

/**
 * 深拷贝并补齐单元格 schema 的组件 ID。
 *
 * 重复渲染场景下每行一份 schema，ID 采用与行号无关的稳定路径（列表ID__列字段__调用序号），
 * 避免翻页/排序引起实例注册键漂移；用户已配置的 ID 原样保留。
 */
export function normalizeCellSchema(
  schema: ComponentSchema,
  listId: string,
  fieldKey: string,
  callIndex = 0
): ComponentSchema {
  return normalizeNode(schema, `${listId}__${fieldKey}__${callIndex}`);
}

/** 递归补齐节点与子组件 ID（只复制改动路径，避免污染调用方传入的对象） */
function normalizeNode(schema: ComponentSchema, idPrefix: string): ComponentSchema {
  const next: ComponentSchema = { ...schema };
  if (!next.id) next.id = idPrefix;
  if (Array.isArray(schema.children)) {
    next.children = schema.children.map((child, index) => normalizeNode(child, `${idPrefix}_${index}`));
  }
  return next;
}

/**
 * 列展示组件 schema：cell.field 留空时回退所在列字段，保证按行取到列值（无 field 会注入整行）。
 * 数据来自列配置（BizColumnConfig.cell），结构对齐 ComponentSchema 的常用键。
 */
export function resolveCellSchema(
  cell: BizColumnCellSchema | undefined,
  columnField: string
): ComponentSchema | undefined {
  if (!cell?.type) return undefined;
  return { ...cell, field: cell.field || columnField } as ComponentSchema;
}

/**
 * 计算单元格内组件值。
 *
 * 优先级：显式传值 > 当前行字段值（有 field，缺失置 null 以免回落表单数据/默认值）> 整行数据（无 field）。
 */
export function resolveCellModelValue(
  schema: ComponentSchema,
  row: Record<string, any> | null | undefined,
  options?: CellSchemaRenderOptions
): any {
  if (options && Object.prototype.hasOwnProperty.call(options, "modelValue")) return options.modelValue;
  if (schema.field) {
    const value = row?.[schema.field];
    return value === undefined ? null : value;
  }
  return row;
}
