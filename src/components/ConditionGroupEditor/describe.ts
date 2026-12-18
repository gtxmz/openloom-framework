import { dictOptions } from "./dictOptions";
import { OPERATORS } from "./operators";
import type { ConditionFieldOption, ConditionGroup, ConditionItem, RoleConditionItem, RoleOption } from "./types";

/**
 * 条件组的一行中文摘要，供人工节点面板在折叠态展示规则生效条件。
 * 只用于展示，与求值语义无关。
 */

const LOGIC_LABELS: Record<string, string> = { AND: "且", OR: "或" };

/** 字段中文名（找不到时回退显示 fieldKey，存量配置里字段可能已被删除） */
function fieldLabel(fieldKey: string | undefined, fields: ConditionFieldOption[]): string {
  if (!fieldKey) return "?";
  return fields.find(f => f.fieldKey === fieldKey)?.label ?? fieldKey;
}

/** 编码类型字段把字典值换成字典项名称（字典异步加载完成前显示原值） */
function dictLabel(field: ConditionFieldOption | undefined, v: unknown): string {
  if (field?.type !== "CODE" || !field.dictId) return String(v);
  return dictOptions(field.dictId).find(o => o.value === String(v))?.label ?? String(v);
}

/** 值展示：数组用顿号连接，布尔显示是/否，空值显示「空」 */
function valueLabel(item: ConditionItem, field: ConditionFieldOption | undefined, fields: ConditionFieldOption[]): string {
  if (item.valueType === "FIELD") return `[${fieldLabel(typeof item.value === "string" ? item.value : undefined, fields)}]`;
  const format = (v: unknown): string => {
    if (v === null || v === undefined || v === "") return "空";
    if (typeof v === "boolean") return v ? "是" : "否";
    return dictLabel(field, v);
  };
  if (Array.isArray(item.value)) return item.value.map(format).join("、") || "空";
  return format(item.value);
}

/** 单个叶子条件的摘要 */
export function describeItem(item: ConditionItem, fields: ConditionFieldOption[]): string {
  const field = fields.find(f => f.fieldKey === item.fieldKey);
  const op = OPERATORS[item.operator]?.label ?? item.operator;
  if (item.operator === "isNull" || item.operator === "isNotNull") return `${fieldLabel(item.fieldKey, fields)} ${op}`;
  if (item.operator === "between") {
    const [low, high] = Array.isArray(item.value) ? item.value : [undefined, undefined];
    const range = `${formatRangeEnd(low)} ~ ${formatRangeEnd(high)}`;
    return `${fieldLabel(item.fieldKey, fields)} ${op} ${range}`;
  }
  return `${fieldLabel(item.fieldKey, fields)} ${op} ${valueLabel(item, field, fields)}`;
}

function formatRangeEnd(v: unknown): string {
  if (v === null || v === undefined || v === "") return "不限";
  return String(v);
}

/** 角色编码转名称（找不到时回退显示编码，存量配置里角色可能已被删除） */
function roleLabel(roleCode: string, roles: RoleOption[]): string {
  return roles.find(r => r.code === roleCode)?.name ?? roleCode;
}

/** 单个角色条件的摘要 */
export function describeRoleItem(item: RoleConditionItem, roles: RoleOption[] = []): string {
  const names = (item.roleCodes ?? []).map(code => roleLabel(code, roles)).join("、");
  const targets = names || "未选择角色";
  if (item.operator === "notIn") return `角色不包含任一[${targets}]`;
  if (item.operator === "includesAll") return `角色包含全部[${targets}]`;
  if (item.operator === "in") return `角色包含任一[${targets}]`;
  return `角色条件（${item.operator}）[${targets}]`;
}

/** 条件组摘要（嵌套组递归，用括号包裹）；无条件时返回空串 */
export function describeGroup(
  group: ConditionGroup | null | undefined,
  fields: ConditionFieldOption[],
  roles: RoleOption[] = []
): string {
  if (!group) return "";
  const joiner = ` ${LOGIC_LABELS[group.logic ?? "AND"] ?? "且"} `;
  const parts: string[] = [];
  for (const item of group.items ?? []) {
    if (item?.fieldKey) parts.push(describeItem(item, fields));
  }
  for (const roleItem of group.roleItems ?? []) {
    if (roleItem?.operator) parts.push(describeRoleItem(roleItem, roles));
  }
  for (const sub of group.groups ?? []) {
    const text = describeGroup(sub, fields, roles);
    if (text) parts.push(`(${text})`);
  }
  return parts.join(joiner);
}
