import type { ConditionFieldOption, ConditionOperator } from "./types";

/** 条件值的形态：决定渲染哪种值控件、以及提交给求值器的数据结构 */
export type ValueShape = "single" | "array" | "range" | "none";

/** 操作符元数据 */
export interface OperatorMeta {
  /** 中文标签 */
  label: string;
  /** 值形态 */
  valueShape: ValueShape;
}

/**
 * 操作符元数据表。
 *
 * 算子词汇与后端 BizDataFilterOp / FieldPermEvaluator 支持的集合一致，
 * 新增算子必须同时改后端求值器与共享用例集 field-perm-cases.json。
 */
export const OPERATORS: Record<ConditionOperator, OperatorMeta> = {
  eq: { label: "等于", valueShape: "single" },
  ne: { label: "不等于", valueShape: "single" },
  like: { label: "包含", valueShape: "single" },
  notLike: { label: "不包含", valueShape: "single" },
  gt: { label: "大于", valueShape: "single" },
  ge: { label: "大于等于", valueShape: "single" },
  lt: { label: "小于", valueShape: "single" },
  le: { label: "小于等于", valueShape: "single" },
  in: { label: "属于", valueShape: "array" },
  notIn: { label: "不属于", valueShape: "array" },
  between: { label: "介于", valueShape: "range" },
  isNull: { label: "为空", valueShape: "none" },
  isNotNull: { label: "不为空", valueShape: "none" }
};

const TEXT_OPS: ConditionOperator[] = ["eq", "ne", "like", "notLike", "isNull", "isNotNull"];
const CODE_OPS: ConditionOperator[] = ["eq", "ne", "in", "notIn", "isNull", "isNotNull"];
const NUMBER_OPS: ConditionOperator[] = ["eq", "ne", "gt", "ge", "lt", "le", "between", "in", "isNull", "isNotNull"];
const DATE_OPS: ConditionOperator[] = ["eq", "ne", "gt", "ge", "lt", "le", "between", "isNull", "isNotNull"];
const REF_OPS: ConditionOperator[] = ["eq", "ne", "in", "notIn", "isNull", "isNotNull"];
/** 子表整表：只能判有无明细行 */
const SUB_TABLE_OPS: ConditionOperator[] = ["isNull", "isNotNull"];
/** 类型缺失或未知时的保守集合 */
const FALLBACK_OPS: ConditionOperator[] = ["eq", "ne", "isNull", "isNotNull"];

/**
 * 字段类型 → 可用操作符。
 *
 * 按类型收窄是为了避免配出恒不命中的条件（如对日期用「属于」、对长文本用「大于」）；
 * 求值器本身支持全部算子，这里的白名单只约束配置期。
 */
const TYPE_OPERATORS: Record<string, ConditionOperator[]> = {
  TEXT: TEXT_OPS,
  LONG_TEXT: TEXT_OPS,
  BILL_NO: TEXT_OPS,
  CODE: CODE_OPS,
  INTEGER: NUMBER_OPS,
  DECIMAL: NUMBER_OPS,
  DATE: DATE_OPS,
  TIME: DATE_OPS,
  DATETIME: DATE_OPS,
  //布尔额外放开为空/不为空：未勾选时值为 null，而「等于 false」按空值语义不命中，只能靠为空表达
  BOOLEAN: ["eq", "isNull", "isNotNull"],
  ID: REF_OPS,
  //数组(1000) 可查询（jset 多值命中）；数组(max) 物理为长文本不可查询，不开放条件算子
  ARRAY_1000: REF_OPS,
  ARRAY_MAX: [],
  OBJECT: REF_OPS
};

/** 取字段可用的操作符列表（子表容器优先于类型判断） */
export function operatorsFor(field?: ConditionFieldOption): ConditionOperator[] {
  if (!field) return FALLBACK_OPS;
  if (field.subTable) return SUB_TABLE_OPS;
  return (field.type && TYPE_OPERATORS[field.type]) || FALLBACK_OPS;
}

/** 取操作符元数据（未知算子回退为单值等于，避免渲染崩溃） */
export function operatorMeta(operator?: ConditionOperator): OperatorMeta {
  return (operator && OPERATORS[operator]) || OPERATORS.eq;
}

/** 该字段是否允许指定算子（存量配置可能带着已不在白名单里的算子，回显时据此提示） */
export function isOperatorAllowed(field: ConditionFieldOption | undefined, operator?: ConditionOperator): boolean {
  return !!operator && operatorsFor(field).includes(operator);
}

/** 字段切换后的缺省算子（取白名单首项） */
export function defaultOperator(field?: ConditionFieldOption): ConditionOperator {
  return operatorsFor(field)[0] ?? "eq";
}

/** 按值形态生成空值（切换算子时重置，避免把单值塞进数组形态） */
export function emptyValueFor(shape: ValueShape): unknown {
  if (shape === "array") return [];
  if (shape === "range") return [undefined, undefined];
  return undefined;
}

/**
 * 把已有值裁剪成目标形态：数组形态保证是数组、区间形态保证两元素、无形态直接清空。
 * 单值形态保留原值（如从「属于」切回「等于」时取第一个元素，减少重填成本）。
 */
export function coerceValue(value: unknown, shape: ValueShape): unknown {
  if (shape === "none") return undefined;
  if (shape === "array") {
    if (Array.isArray(value)) return value;
    return value === undefined || value === null || value === "" ? [] : [value];
  }
  if (shape === "range") {
    if (Array.isArray(value)) return [value[0], value[1]];
    return value === undefined || value === null || value === "" ? [undefined, undefined] : [value, undefined];
  }
  if (Array.isArray(value)) return value[0];
  return value;
}

/** 日期/时间控件的取值格式（与后端归一化后的 yyyy-MM-dd[ HH:mm:ss] 对齐） */
export const DATE_VALUE_FORMATS: Record<string, string> = {
  DATE: "YYYY-MM-DD",
  DATETIME: "YYYY-MM-DD HH:mm:ss",
  TIME: "HH:mm:ss"
};

/** el-date-picker 的 type（TIME 走 el-time-picker，此处仅覆盖日期类） */
export function datePickerType(fieldType?: string): "date" | "datetime" {
  return fieldType === "DATETIME" ? "datetime" : "date";
}

/** 是否数值类型（决定用 el-input-number 及精度） */
export function isNumberType(fieldType?: string): boolean {
  return fieldType === "INTEGER" || fieldType === "DECIMAL";
}

/** 数值控件精度：整数 0 位，小数不限（由字段 scale 决定，配置期不约束） */
export function numberPrecision(fieldType?: string): number | undefined {
  return fieldType === "INTEGER" ? 0 : undefined;
}

/** 字段类型中文名（下拉与规则列表展示用） */
const TYPE_LABELS: Record<string, string> = {
  TEXT: "短文本",
  LONG_TEXT: "长文本",
  CODE: "编码",
  BILL_NO: "单据号",
  INTEGER: "整数",
  DECIMAL: "小数",
  DATE: "日期",
  TIME: "时间",
  DATETIME: "日期时间",
  BOOLEAN: "布尔",
  ID: "引用",
  ARRAY_MAX: "数组(max)",
  ARRAY_1000: "数组(1000)",
  OBJECT: "对象"
};

/** 取字段类型的中文标签（子表容器标注整表粒度，未知类型回退原始类型串） */
export function fieldTypeLabel(field?: ConditionFieldOption): string {
  if (!field) return "";
  if (field.subTable) return "子表(整表)";
  return (field.type && TYPE_LABELS[field.type]) || field.type || "";
}
