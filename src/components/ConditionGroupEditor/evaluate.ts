/**
 * 人工节点字段权限求值器——后端 `com.open.loom.core.domain.flow.FieldPermEvaluator` 的 TS 孪生实现。
 *
 * 两端共用 `field-perm-cases.json` 用例集（真源在 core/src/test/resources 下），
 * `pnpm test` 会逐条跑同一批断言。改这里的语义必须同步改 Java 侧并补齐用例，
 * 否则会出现「前端判可编辑、后端判越权」的撕裂。
 *
 * 核心语义：
 * - 基线：base = mode（缺省 READONLY）→ 按 rules 顺序，fieldKey 匹配的规则覆盖 base，
 *   静态规则（when 为空）恒覆盖，动态规则命中才覆盖，后者胜出
 * - 角色约束不是独立配置区，而是规则 when 条件组里的叶子条件（roleItems），
 *   与字段条件任意 AND/OR 嵌套；顺序覆盖对命中/未命中角色一视同仁，不再多角色取最宽
 * - 子表列：整表 HIDDEN → 列全隐藏；否则按序命中列规则覆盖整表结果，无命中则继承整表
 * - 子表行：整表不可写 → 增删改全禁；否则取最后一条命中的整表规则，
 *   缺省项按该规则 perm 推导（可写→允许）
 * - 所有比较都在归一化后的字符串上进行，期望值的字段类型以被判断字段为准
 * - 被引用字段为空时，除 isNull/isNotNull 外一律不命中（含 ne）；匹配空值请显式用 isNull
 * - 不命中、不可比、未支持算子、空条件组、嵌套超深一律返回 false 并 console.warn；
 *   由于基础模式缺省为只读，效果即保守降级为只读
 */
import { compareNormalized, normalizeForCompare } from "./normalize";
import type {
  ConditionGroup,
  ConditionItem,
  EvalContext,
  FieldPermConfig,
  FieldPermRule,
  FieldPermValue,
  FieldTypes,
  RoleConditionItem,
  RowPerm
} from "./types";

/** 基础模式：全部可编辑 */
export const MODE_EDITABLE = "EDITABLE";
/** 基础模式：全部只读（缺省） */
export const MODE_READONLY = "READONLY";
/** 字段权限：可编辑 */
export const PERM_EDITABLE = "EDITABLE";
/** 字段权限：只读 */
export const PERM_READONLY = "READONLY";
/** 字段权限：必填（隐含可写） */
export const PERM_REQUIRED = "REQUIRED";
/** 字段权限：隐藏 */
export const PERM_HIDDEN = "HIDDEN";
/** 子表列寻址分隔符（与后端 BizDesignFieldConstants.REF_ATTR_SEPARATOR 孪生，两端须同步修改） */
export const COLUMN_KEY_SEPARATOR = "$";
/** 条件组最大嵌套深度（与后端 FieldPermEvaluator.MAX_GROUP_DEPTH 及配置期校验一致） */
export const MAX_GROUP_DEPTH = 3;

/** 行权限求值结果（三项均非空，缺省 false） */
export interface RowPermResult {
  create: boolean;
  update: boolean;
  delete: boolean;
}

/** 本文件支持的算子全集，用于识别配置里的非法/过期算子 */
const SUPPORTED_OPERATORS = new Set([
  "eq",
  "ne",
  "like",
  "notLike",
  "gt",
  "ge",
  "lt",
  "le",
  "in",
  "notIn",
  "between",
  "isNull",
  "isNotNull"
]);

/**
 * 从上下文取字段值。用 hasOwnProperty 而非直接下标：ctx 是普通对象，
 * 字段名撞上 `constructor`/`valueOf` 这类原型成员时会取到函数，后端 Map.get 则返回 null。
 */
function readContext(ctx: EvalContext | null | undefined, fieldKey: string): unknown {
  if (!ctx || !Object.prototype.hasOwnProperty.call(ctx, fieldKey)) return undefined;
  return ctx[fieldKey];
}

/** 大小写不敏感地比较枚举字面量（后端用 equalsIgnoreCase） */
function sameText(actual: string | undefined, expected: string): boolean {
  return typeof actual === "string" && actual.toUpperCase() === expected;
}

/**
 * 求单个字段的最终权限（mode → rules 顺序覆盖）
 *
 * @param perm 字段权限配置；为 null/undefined 时按缺省模式返回只读
 *             （调用方应先判空：为空表示节点未启用字段权限，不应进入本函数）
 * @param fieldKey 目标字段（主表 fieldKey、子模型 code 或 `子模型code$列fieldKey`）
 * @param ctx 求值上下文（= 数据库当前行 merge 本次提交数据）
 * @param fieldTypes 字段类型表，用于值归一化
 * @param roleCodes 当前用户角色编码集合，可为空（含角色条件的规则不命中）
 */
export function resolveField(
  perm: FieldPermConfig | null | undefined,
  fieldKey: string,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): FieldPermValue {
  if (!perm || !fieldKey) return PERM_READONLY;
  return resolveFieldRule(perm, fieldKey, ctx, fieldTypes, roleCodes).perm;
}

/** 规则归约结果：最终权限 + 生效规则下标（-1 表示无规则命中、取自基础模式） */
interface RuleResolution {
  perm: FieldPermValue;
  ruleIndex: number;
}

/** 字段规则归约：mode → rules 按序覆盖，记录最后一条命中的规则 */
function resolveFieldRule(
  perm: FieldPermConfig,
  fieldKey: string,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): RuleResolution {
  let result: RuleResolution = {
    perm: sameText(perm.mode, MODE_EDITABLE) ? PERM_EDITABLE : PERM_READONLY,
    ruleIndex: -1
  };
  const rules = perm.rules ?? [];
  for (let index = 0; index < rules.length; index++) {
    const rule = rules[index];
    if (!rule || rule.fieldKey !== fieldKey) continue;
    if (rule.when != null && !evalGroupAtDepth(rule.when, ctx, fieldTypes, roleCodes, 1)) continue;
    result = { perm: normalizePerm(rule.perm), ruleIndex: index };
  }
  return result;
}

/**
 * 求子表列的最终权限
 *
 * <p>整表 HIDDEN 时列一律 HIDDEN；否则从整表结果出发，按 rules 顺序命中列规则
 * （`子模型code$列fieldKey`）覆盖，后者胜出；无命中列规则则继承整表结果。</p>
 *
 * @param perm 字段权限配置
 * @param tableKey 子模型 code
 * @param columnKey 子表列 fieldKey
 * @param ctx 求值上下文
 * @param fieldTypes 字段类型表
 * @param roleCodes 当前用户角色编码集合，可为空
 */
export function resolveColumnPerm(
  perm: FieldPermConfig | null | undefined,
  tableKey: string,
  columnKey: string,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): FieldPermValue {
  if (!perm || !tableKey || !columnKey) return PERM_READONLY;
  const tablePerm = resolveField(perm, tableKey, ctx, fieldTypes, roleCodes);
  if (tablePerm === PERM_HIDDEN) return PERM_HIDDEN;
  const key = tableKey + COLUMN_KEY_SEPARATOR + columnKey;
  let base: FieldPermValue = tablePerm;
  for (const rule of perm.rules ?? []) {
    if (!rule || rule.fieldKey !== key) continue;
    if (rule.when != null && !evalGroupAtDepth(rule.when, ctx, fieldTypes, roleCodes, 1)) continue;
    base = normalizePerm(rule.perm);
  }
  return base;
}

/**
 * 求子表行权限
 *
 * <p>整表结果为只读/隐藏时增删改全禁；否则取最后一条命中的整表规则，
 * 缺失项按该规则 perm 推导（可写→允许）。</p>
 *
 * @param perm 字段权限配置
 * @param tableKey 子模型 code
 * @param ctx 求值上下文
 * @param fieldTypes 字段类型表
 * @param roleCodes 当前用户角色编码集合，可为空
 */
export function resolveRowPerm(
  perm: FieldPermConfig | null | undefined,
  tableKey: string,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): RowPermResult {
  if (!perm || !tableKey) return { create: false, update: false, delete: false };
  const tablePerm = resolveField(perm, tableKey, ctx, fieldTypes, roleCodes);
  if (!isWritable(tablePerm)) return { create: false, update: false, delete: false };
  let lastRule: FieldPermRule | null = null;
  for (const rule of perm.rules ?? []) {
    if (rule?.fieldKey === tableKey && (rule.when == null || evalGroupAtDepth(rule.when, ctx, fieldTypes, roleCodes, 1))) {
      lastRule = rule;
    }
  }
  return effectiveRowPerm(lastRule, sameText(perm.mode, MODE_EDITABLE));
}

/** 规则的有效行权限：显式配置优先，缺省项按该规则 perm 推导 */
function effectiveRowPerm(rule: FieldPermRule | null, writable: boolean): RowPermResult {
  const allowed = rule === null ? writable : isWritable(rule.perm);
  const rp: RowPerm | null | undefined = rule?.rowPerm;
  return {
    create: rp?.create ?? allowed,
    update: rp?.update ?? allowed,
    delete: rp?.delete ?? allowed
  };
}

/** 权限枚举归一化：null/未知值按 READONLY 降级 */
export function normalizePerm(perm: string | null | undefined): FieldPermValue {
  if (sameText(perm ?? undefined, PERM_REQUIRED)) return PERM_REQUIRED;
  if (sameText(perm ?? undefined, PERM_EDITABLE)) return PERM_EDITABLE;
  if (sameText(perm ?? undefined, PERM_HIDDEN)) return PERM_HIDDEN;
  return PERM_READONLY;
}

/** 是否可写（EDITABLE 或 REQUIRED） */
export function isWritable(perm: string | null | undefined): boolean {
  const normalized = normalizePerm(perm);
  return normalized === PERM_EDITABLE || normalized === PERM_REQUIRED;
}

/**
 * 批量求可编辑字段集合（EDITABLE ∪ REQUIRED，保持入参顺序）
 *
 * @param fieldKeys 参与判定的全部字段（主表 fieldKey + 子模型 code）
 * @param roleCodes 当前用户角色编码集合，可为空
 */
export function resolveEditable(
  perm: FieldPermConfig | null | undefined,
  fieldKeys: Iterable<string> | null | undefined,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): Set<string> {
  const editable = new Set<string>();
  if (!fieldKeys) return editable;
  for (const key of fieldKeys) {
    if (isWritable(resolveField(perm, key, ctx, fieldTypes, roleCodes))) editable.add(key);
  }
  return editable;
}

/**
 * 字段权限说明（仅 UI 展示用，不参与共享用例）：返回最终权限与生效规则下标。
 * ruleIndex=-1 表示无规则命中、结果取自基础模式；否则调用方可从 perm.rules[ruleIndex] 读条件。
 */
export interface FieldPermExplanation {
  perm: FieldPermValue;
  ruleIndex: number;
}

export function explainField(
  perm: FieldPermConfig | null | undefined,
  fieldKey: string,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): FieldPermExplanation {
  if (!perm || !fieldKey) return { perm: PERM_READONLY, ruleIndex: -1 };
  return resolveFieldRule(perm, fieldKey, ctx, fieldTypes, roleCodes);
}

/**
 * 收集权限配置在求值时会读取的上下文字段：rules 条件里的 fieldKey，
 * 以及 valueType=FIELD 时的比较目标。
 *
 * 运行时页面用它把响应式依赖收敛到这几个字段。表单值每次输入都在变，若让整棵 schema 的重算
 * 依赖全量表单值，用户每敲一个字符就要深拷贝一次 schema，大表单会明显卡顿。
 */
export function collectPermDeps(perm: FieldPermConfig | null | undefined): Set<string> {
  const deps = new Set<string>();
  for (const rule of perm?.rules ?? []) {
    if (rule?.when) collectGroupDeps(rule.when, deps);
  }
  return deps;
}

function collectGroupDeps(group: ConditionGroup, deps: Set<string>) {
  for (const item of group.items ?? []) {
    if (!item) continue;
    if (item.fieldKey) deps.add(item.fieldKey);
    // 与另一字段比较时，目标字段的值同样参与求值
    if (sameText(item.valueType, "FIELD") && typeof item.value === "string" && item.value) deps.add(item.value);
  }
  for (const sub of group.groups ?? []) {
    if (sub) collectGroupDeps(sub, deps);
  }
}

/** 条件组求值（对外入口，深度从 1 起算；roleCodes 为当前用户角色编码集合） */
export function evalGroup(
  group: ConditionGroup | null | undefined,
  ctx: EvalContext,
  fieldTypes?: FieldTypes,
  roleCodes?: readonly string[] | null
): boolean {
  return evalGroupAtDepth(group, ctx, fieldTypes, roleCodes, 1);
}

function evalGroupAtDepth(
  group: ConditionGroup | null | undefined,
  ctx: EvalContext,
  fieldTypes: FieldTypes | undefined,
  roleCodes: readonly string[] | null | undefined,
  depth: number
): boolean {
  if (!group) return false;
  if (depth > MAX_GROUP_DEPTH) {
    console.warn(`[字段权限] 条件组嵌套超过 ${MAX_GROUP_DEPTH} 层，超出部分判为不命中`);
    return false;
  }

  const isAnd = !sameText(group.logic, "OR");
  const results: boolean[] = [];
  for (const item of group.items ?? []) {
    if (item) results.push(evalItem(item, ctx, fieldTypes));
  }
  for (const roleItem of group.roleItems ?? []) {
    if (roleItem) results.push(evalRoleItem(roleItem, roleCodes));
  }
  for (const sub of group.groups ?? []) {
    if (sub) results.push(evalGroupAtDepth(sub, ctx, fieldTypes, roleCodes, depth + 1));
  }
  // 空组判为不命中：宁可保持基础模式，也不让未配置的条件意外放行
  if (results.length === 0) return false;
  return isAnd ? !results.includes(false) : results.includes(true);
}

/**
 * 角色条件求值
 *
 * in：当前用户拥有任一目标角色；notIn：不拥有任一目标角色（用户无角色时命中）；
 * includesAll：拥有全部目标角色。目标角色为空时 in/includesAll 不命中、notIn 命中。
 */
function evalRoleItem(item: RoleConditionItem, roleCodes: readonly string[] | null | undefined): boolean {
  if (!item.operator) return false;
  const mine = new Set(roleCodes ?? []);
  const targets = (item.roleCodes ?? []).filter(code => !!code);
  const op = item.operator;
  if (op === "notIn") return targets.length === 0 || targets.every(code => !mine.has(code));
  if (targets.length === 0) return false;
  if (op === "in") return targets.some(code => mine.has(code));
  if (op === "includesAll") return targets.every(code => mine.has(code));
  console.warn(`[字段权限] 角色条件使用了不支持的算子 ${op}，判为不命中`);
  return false;
}

/** 叶子条件求值 */
function evalItem(item: ConditionItem, ctx: EvalContext, fieldTypes?: FieldTypes): boolean {
  if (!item.fieldKey || !item.operator) return false;

  // 期望值与实际值共用被判断字段的类型，否则 "1" 与 1 会在两侧走不同归一化分支
  const type = fieldTypes?.[item.fieldKey];
  const actual = normalizeForCompare(type, readContext(ctx, item.fieldKey));
  const op = item.operator;

  if (op === "isNull") return actual === null;
  if (op === "isNotNull") return actual !== null;
  // 被引用字段为空：除 isNull/isNotNull 外一律不命中，避免空值参与比较产生歧义
  if (actual === null) return false;

  if (!SUPPORTED_OPERATORS.has(op)) {
    console.warn(`[字段权限] 条件使用了不支持的算子 ${op}，判为不命中`);
    return false;
  }

  const expectedRaw = resolveExpectedRaw(item, ctx);
  const expected = normalizeForCompare(type, expectedRaw);

  switch (op) {
    case "eq":
      return expected !== null && expected === actual;
    case "ne":
      return expected !== null && expected !== actual;
    case "like":
      return expected !== null && actual.includes(expected);
    case "notLike":
      return expected !== null && !actual.includes(expected);
    case "gt":
    case "ge":
    case "lt":
    case "le":
      return compareOp(op, actual, expected);
    case "in": {
      const candidates = normalizeAll(expectedRaw, type);
      return candidates !== null && candidates.has(actual);
    }
    case "notIn": {
      const candidates = normalizeAll(expectedRaw, type);
      return candidates !== null && !candidates.has(actual);
    }
    case "between":
      return betweenOp(actual, expectedRaw, type);
    default:
      return false;
  }
}

/** 取条件的期望原始值：valueType=FIELD 时从上下文按字段名取，否则取配置的常量 */
function resolveExpectedRaw(item: ConditionItem, ctx: EvalContext): unknown {
  if (!sameText(item.valueType, "FIELD")) return item.value;
  if (item.value === null || item.value === undefined) return undefined;
  return readContext(ctx, String(item.value));
}

/** 大小比较算子：期望值为空时判为不命中 */
function compareOp(op: string, actual: string, expected: string | null): boolean {
  if (expected === null) return false;
  const cmp = compareNormalized(actual, expected);
  switch (op) {
    case "gt":
      return cmp > 0;
    case "ge":
      return cmp >= 0;
    case "lt":
      return cmp < 0;
    case "le":
      return cmp <= 0;
    default:
      return false;
  }
}

/** 区间算子：期望值必须是两元素数组，闭区间 */
function betweenOp(actual: string, expectedRaw: unknown, type: string | undefined): boolean {
  const values = asArray(expectedRaw);
  if (values.length !== 2) {
    console.warn("[字段权限] between 算子需要两元素值，判为不命中");
    return false;
  }
  const low = normalizeForCompare(type, values[0]);
  const high = normalizeForCompare(type, values[1]);
  if (low === null || high === null) return false;
  return compareOp("ge", actual, low) && compareOp("le", actual, high);
}

/** 期望值集合归一化（in/notIn 用）：逐项归一化并去空，非数组按单元素处理；无有效元素时返回 null */
function normalizeAll(raw: unknown, type: string | undefined): Set<string> | null {
  const set = new Set<string>();
  for (const v of asArray(raw)) {
    const key = normalizeForCompare(type, v);
    if (key !== null) set.add(key);
  }
  return set.size === 0 ? null : set;
}

/**
 * 期望值转数组：数组原样、单值包装为单元素数组、null/undefined 转空数组。
 * Java 侧对 null 返回 null，差异由 normalizeAll 的「无有效元素返回 null」与 between 的
 * `length !== 2` 分支抹平，两端结果一致。
 */
function asArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  return raw === null || raw === undefined ? [] : [raw];
}
