/**
 * 节点属性规则本地执行器：消费 /dataflow/nodeTypes 下发的 required / visibleWhen / defaultValue / rules，
 * 与后端 SchemaRuleValidator 同一套语义与文案，保证工具栏校验、画布提示、属性面板行内提示不依赖后端往返；
 * 后端仍在保存/试运行/真实运行时执行同一份规则复核（前端只做提前发现，不是安全防线）。
 */

import type { DfDefinition, DfFieldRule, DfNodeSpec, DfNodeTypeMeta, DfPropertyField } from "../types/meta";
import { isPropertyVisible } from "../types/propertyVisible";

/** 单节点属性问题 */
export interface DfPropertyIssue {
  /** 节点ID */
  nodeId: string;
  /** 节点展示名 */
  nodeName: string;
  /** 字段配置键（图级问题无） */
  field?: string;
  /** 问题类型：必填缺失 / 已填非法 */
  kind: "REQUIRED" | "INVALID";
  /** 提示文案（与后端同口径） */
  message: string;
}

/** 图级问题（常量重名、场景规则等） */
export interface DfGraphIssue {
  /** 提示文案 */
  message: string;
  /** 关联节点（存在时画布节点同步标橙） */
  nodeId?: string;
}

const VALUE_TYPE_NUMBER = "NUMBER";
const VALUE_TYPE_BOOLEAN = "BOOLEAN";
const VALUE_TYPE_JSON = "JSON";

/**
 * 判断空值（null/空白串/空集合/空对象）。
 *
 * @param value 值
 * @returns 空返回 true
 */
const isEmpty = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  if (value instanceof Date) return false;
  if (typeof value === "object") return Object.keys(value as object).length === 0;
  return false;
};

/** 值转字符串（null → 空串） */
const toText = (value: unknown): string => (value === undefined || value === null ? "" : String(value));

/** 字段默认值表 */
const defaultsOf = (fields: DfPropertyField[]): Record<string, any> => {
  const defaults: Record<string, any> = {};
  for (const field of fields) {
    defaults[field.name] = field.defaultValue;
  }
  return defaults;
};

/** 字段有效值：节点配置优先，缺失时回退 schema 默认值 */
const effectiveValue = (field: DfPropertyField, model: Record<string, any>, defaults: Record<string, any>): any => {
  const value = model?.[field.name];
  return value === undefined || value === null ? defaults[field.name] : value;
};

/** 节点展示名（名称为空用 ID） */
const nodeDisplayName = (node: DfNodeSpec): string => node.name?.trim() || node.id;

/** 字段是否可见（条件求值回退默认值） */
const fieldVisible = (
  field: DfPropertyField,
  model: Record<string, any>,
  defaults: Record<string, any>
): boolean => isPropertyVisible(field.visibleWhen, model, defaults);

/** 判断值是否可当数字 */
const asNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = Number(toText(value).trim());
  return Number.isFinite(parsed) ? parsed : null;
};

/** 判断值是否可当布尔 */
const isBooleanText = (value: unknown): boolean => {
  if (typeof value === "boolean") return true;
  const text = toText(value).trim().toLowerCase();
  return text === "true" || text === "false";
};

/** 字符串是否为合法 JSON */
const isJsonText = (text: string): boolean => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/** 文本是否可按列/变量清单解析（JSON 数组或逗号分隔） */
const looksLikeList = (text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed.startsWith("[")) return true;
  try {
    return Array.isArray(JSON.parse(trimmed));
  } catch {
    return false;
  }
};

/** 文本是否为合法选表配置（含 table 的 JSON 对象） */
const looksLikeTableRef = (text: string): boolean => {
  try {
    const parsed = JSON.parse(text);
    return Boolean(parsed && typeof parsed === "object" && !Array.isArray(parsed) && !isEmpty(parsed.table));
  } catch {
    return false;
  }
};

/** 值转集合（数组 / JSON 数组文本 / 逗号分隔文本） */
const toList = (value: unknown): unknown[] => {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return [...value];
  const text = toText(value).trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // 解析失败按逗号分隔兜底（与后端一致）
    }
  }
  return text
    .split(",")
    .filter(part => part.trim())
    .map(part => part.trim());
};

/**
 * 解析 JSON 对象数组（非数组或元素非对象时报错）。
 *
 * @param value 值
 * @param prefix 提示前缀
 * @param label 字段标签
 * @returns 对象元素清单
 */
const objectList = (value: unknown, prefix: string, label: string): Array<Record<string, any>> => {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error(`${prefix}${label}不是合法 JSON`);
    }
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${prefix}${label}必须是数组`);
  }
  return parsed.filter((item): item is Record<string, any> => Boolean(item) && typeof item === "object" && !Array.isArray(item));
};

/**
 * 控件类型基础校验（数字/布尔/JSON/列清单/选表结构）。
 *
 * @param field 属性字段
 * @param value 有效值
 * @param prefix 提示前缀
 * @returns 错误文案；合法返回 null
 */
const controlTypeError = (field: DfPropertyField, value: unknown, prefix: string): string | null => {
  switch (field.type) {
    case "number":
      return asNumber(value) === null ? `${prefix}${field.label}必须是数字` : null;
    case "boolean":
      return isBooleanText(value) ? null : `${prefix}${field.label}必须是布尔值`;
    case "json":
    case "record-list":
    case "db-column-mapping":
      return typeof value === "string" && value.trim() && !isJsonText(value)
        ? `${prefix}${field.label}不是合法 JSON`
        : null;
    case "column-list":
    case "var-list": {
      if (typeof value === "string" && value.trim() && !looksLikeList(value)) {
        return `${prefix}${field.label}必须是列/变量清单`;
      }
      if (Array.isArray(value) && value.some(item => Boolean(item) && typeof item === "object")) {
        return `${prefix}${field.label}必须是列/变量清单`;
      }
      return null;
    }
    case "table": {
      const error = `${prefix}选表配置格式错误：期望包含 catalog/schema/table 的对象`;
      if (typeof value === "string" && value.trim() && !looksLikeTableRef(value)) return error;
      if (value && typeof value === "object" && !Array.isArray(value) && isEmpty((value as any).table)) return error;
      return null;
    }
    case "assignee-list": {
      let parsed: unknown = value;
      if (typeof value === "string") {
        try {
          parsed = JSON.parse(value);
        } catch {
          return `${prefix}${field.label}不是合法 JSON`;
        }
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return `${prefix}${field.label}必须是对象`;
      }
      const record = parsed as Record<string, any>;
      if (!isEmpty(record.matchMode)) {
        const mode = toText(record.matchMode).trim().toUpperCase();
        if (mode !== "OR" && mode !== "AND") return `${prefix}${field.label}的匹配方式仅支持 OR/AND`;
      }
      for (const key of ["users", "depts", "roles", "posts"]) {
        const target = record[key];
        if (target && typeof target === "object" && !Array.isArray(target)) {
          return `${prefix}${field.label}的 ${key} 必须为标识清单`;
        }
      }
      return null;
    }
    case "channel-select": {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        isEmpty((value as Record<string, any>).channelId)
      ) {
        return `${prefix}${field.label}配置格式错误：缺少 channelId`;
      }
      return null;
    }
    case "subflow": {
      let parsed: unknown = value;
      if (typeof value === "string") {
        try {
          parsed = JSON.parse(value);
        } catch {
          return `${prefix}${field.label}不是合法 JSON`;
        }
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return `${prefix}${field.label}必须是对象`;
      }
      const nodes = (parsed as Record<string, any>).nodes;
      if (!Array.isArray(nodes) || !nodes.length) {
        return `${prefix}${field.label}为空，请先编辑内部流程`;
      }
      return null;
    }
    default:
      return null;
  }
};

/**
 * 按类型字段解析值（NUMBER/BOOLEAN/JSON 生效，其余按字符串放行）。
 *
 * @param type 类型
 * @param value 值
 * @param prefix 提示前缀
 * @param message 自定义提示
 * @param label 字段标签
 * @returns 错误文案；合法返回 null
 */
const typedValueError = (
  type: string,
  value: unknown,
  prefix: string,
  message: string | undefined,
  label: string
): string | null => {
  const fallback = (text: string): string => `${prefix}${message || text}`;
  switch (type) {
    case VALUE_TYPE_NUMBER:
      return asNumber(value) === null ? fallback(`${label}不是合法数字`) : null;
    case VALUE_TYPE_BOOLEAN:
      return isBooleanText(value) ? null : fallback(`${label}不是合法布尔值`);
    case VALUE_TYPE_JSON:
      return typeof value === "string" && value.trim() && !isJsonText(value)
        ? fallback(`${label}不是合法 JSON`)
        : null;
    default:
      return null;
  }
};

/** 数值展示 */
const trimNumber = (value: number | undefined): string => (value === undefined || value === null ? "" : String(value));

/**
 * 正则全匹配（与后端 Pattern.matches 语义一致）：`\p{L}` 等 Unicode 属性需 u 标志，
 * 非法标志或非法正则回退为不匹配（避免配置错误时整面板抛异常）。
 *
 * @param pattern 正则源串
 * @param text 待检文本
 * @returns 是否整体匹配
 */
const matchPattern = (pattern: string, text: string): boolean => {
  const tryMatch = (flags: string): boolean => new RegExp(`^(?:${pattern})$`, flags).test(text);
  try {
    return tryMatch("u");
  } catch {
    try {
      return tryMatch("");
    } catch {
      return false;
    }
  }
};

/**
 * 执行单条字段规则。
 *
 * @param rule 规则
 * @param field 属性字段
 * @param value 有效值
 * @param model 节点配置
 * @param defaults 默认值表
 * @param prefix 提示前缀
 * @returns 错误文案；合法返回 null
 */
const ruleError = (
  rule: DfFieldRule,
  field: DfPropertyField,
  value: unknown,
  model: Record<string, any>,
  defaults: Record<string, any>,
  prefix: string
): string | null => {
  const message = rule.message?.trim() ? `${prefix}${rule.message}` : null;
  const fallback = (text: string): string => message || `${prefix}${text}`;
  switch (rule.kind) {
    case "PATTERN": {
      if (!rule.pattern) return null;
      return matchPattern(rule.pattern, toText(value)) ? null : fallback(`${field.label}格式不合法`);
    }
    case "EQUALS":
      return toText(value).toLowerCase() === toText(rule.equalsValue).toLowerCase()
        ? null
        : fallback(`${field.label}取值不合法`);
    case "MIN": {
      const number = asNumber(value);
      if (number === null) return `${prefix}${field.label}必须是数字`;
      return rule.min === undefined || number >= rule.min
        ? null
        : fallback(`${field.label}不能小于 ${trimNumber(rule.min)}`);
    }
    case "MAX": {
      const number = asNumber(value);
      if (number === null) return `${prefix}${field.label}必须是数字`;
      return rule.max === undefined || number <= rule.max
        ? null
        : fallback(`${field.label}不能大于 ${trimNumber(rule.max)}`);
    }
    case "ITEMS_REQUIRED": {
      const items = objectList(value, prefix, field.label);
      return items.some(item => isEmpty(item[rule.itemField ?? ""])) ? fallback("存在未设置的项") : null;
    }
    case "ITEM_ONE_OF": {
      const items = objectList(value, prefix, field.label);
      const allowed = (rule.values ?? []).map(candidate => candidate.toLowerCase());
      for (const item of items) {
        const itemValue = item[rule.itemField ?? ""];
        if (isEmpty(itemValue)) continue;
        if (!allowed.includes(toText(itemValue).toLowerCase())) {
          return fallback(`${field.label}存在不支持的取值：${toText(itemValue)}`);
        }
      }
      return null;
    }
    case "SAME_LENGTH": {
      const other = model?.[rule.otherField ?? ""];
      const otherValue = other === undefined || other === null ? defaults[rule.otherField ?? ""] : other;
      return toList(value).length === toList(otherValue).length
        ? null
        : fallback(`${field.label}与 ${rule.otherField} 数量不一致`);
    }
    case "TYPED_VALUE": {
      const rawType = model?.[rule.typeField ?? ""];
      const type = rawType === undefined || rawType === null ? defaults[rule.typeField ?? ""] : rawType;
      return typedValueError(toText(type).toUpperCase(), value, prefix, rule.message, field.label);
    }
    default:
      return null;
  }
};

/**
 * 收集单个节点的属性问题（必填缺失 + 已填非法），顺序与后端一致：
 * 先全部必填，再按字段顺序执行控件类型与规则。
 *
 * @param node 节点定义
 * @param meta 节点类型元数据（未注册返回空）
 * @returns 问题清单（无问题为空数组）
 */
export const collectNodeIssues = (node: DfNodeSpec, meta?: DfNodeTypeMeta): DfPropertyIssue[] => {
  const fields = meta?.properties ?? [];
  if (!fields.length) return [];
  const model = node.properties ?? {};
  const defaults = defaultsOf(fields);
  const nodeName = nodeDisplayName(node);
  const prefix = `节点「${nodeName}」`;
  const issues: DfPropertyIssue[] = [];
  const visibleFields = fields.filter(field => fieldVisible(field, model, defaults));

  for (const field of visibleFields) {
    if (field.required && isEmpty(effectiveValue(field, model, defaults))) {
      issues.push({ nodeId: node.id, nodeName, field: field.name, kind: "REQUIRED", message: `${prefix}缺少必填配置：${field.label}` });
    }
  }
  for (const field of visibleFields) {
    const value = effectiveValue(field, model, defaults);
    if (isEmpty(value)) continue;
    try {
      const message = controlTypeError(field, value, prefix);
      if (message) {
        issues.push({ nodeId: node.id, nodeName, field: field.name, kind: "INVALID", message });
        continue;
      }
      for (const rule of field.rules ?? []) {
        const error = ruleError(rule, field, value, model, defaults, prefix);
        if (error) {
          issues.push({ nodeId: node.id, nodeName, field: field.name, kind: "INVALID", message: error });
          break;
        }
      }
    } catch (error) {
      issues.push({
        nodeId: node.id,
        nodeName,
        field: field.name,
        kind: "INVALID",
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }
  return issues;
};

/**
 * 收集图级问题（与后端 DefinitionValidator 同口径）：常量重名、场景规则（接口输出唯一/末端、定时任务禁接口输出）。
 *
 * @param definition 图定义
 * @param scene 宿主场景
 * @returns 图级问题（无问题为空数组）
 */
export const collectGraphIssues = (definition: DfDefinition, scene: "API" | "TASK" = "API"): DfGraphIssue[] => {
  const issues: DfGraphIssue[] = [];
  const nodes = definition?.nodes ?? [];
  const edges = definition?.edges ?? [];

  const varOwners = new Map<string, string>();
  for (const node of nodes) {
    if (node.type !== "builtin:const") continue;
    const name = toText(node.properties?.name).trim();
    if (!name) continue;
    if (varOwners.has(name)) {
      issues.push({ message: `常量名称[${name}]重复定义`, nodeId: node.id });
    } else {
      varOwners.set(name, node.id);
    }
  }

  // 条件分支：至少一条出线、恰好一条默认线、非默认线必须配置条件、默认线不得配置条件（与后端校验同口径）
  for (const node of nodes) {
    if (node.type !== "builtin:conditionBranch") continue;
    const label = nodeDisplayName(node);
    const outs = edges.filter(edge => edge.source === node.id);
    if (!outs.length) {
      issues.push({ message: `条件分支「${label}」至少需要连接一条出线`, nodeId: node.id });
      continue;
    }
    const defaults = outs.filter(edge => edge.properties?.default === true);
    if (defaults.length !== 1) {
      issues.push({
        message: `条件分支「${label}」必须指定且仅指定一条默认连线（当前 ${defaults.length} 条）`,
        nodeId: node.id
      });
      continue;
    }
    if (toText(defaults[0].properties?.condition).trim()) {
      issues.push({ message: `条件分支「${label}」的默认连线不能再配置条件`, nodeId: node.id });
      continue;
    }
    const missing = outs.some(
      edge => defaults[0] !== edge && !toText(edge.properties?.condition).trim()
    );
    if (missing) {
      issues.push({ message: `条件分支「${label}」的非默认连线必须配置条件`, nodeId: node.id });
    }
  }

  const apiOuts = nodes.filter(node => node.type === "builtin:apiOut");
  if (scene === "TASK") {
    if (apiOuts.length) {
      issues.push({ message: "定时任务的数据处理流不能包含「接口输出」节点", nodeId: apiOuts[0].id });
    }
    return issues;
  }
  if (!apiOuts.length) {
    issues.push({ message: "数据处理流缺少「接口输出」节点，无法定义接口返回内容" });
  } else if (apiOuts.length > 1) {
    issues.push({ message: "数据处理流存在多个「接口输出」节点，只允许一个", nodeId: apiOuts[1].id });
  } else {
    const apiOutId = apiOuts[0].id;
    if (edges.some(edge => edge.source === apiOutId)) {
      issues.push({ message: "「接口输出」节点必须是末端节点，不能再连接下游", nodeId: apiOutId });
    }
  }
  return issues;
};

/**
 * 计算校验用入线数：循环容器子图中未接线的消费型节点由运行时自动接「循环项」当前行
 * （后端 LoopSubFlowAugmenter 同时被运行与保存校验复用），保存校验须按补线后的口径判断，
 * 否则「子图只放一个 Java 脚本」会误报输入连线不足。
 *
 * @param actualIn 画布实际入线数
 * @param meta 节点元数据（仅用 inputArity）
 * @param nested 是否为循环容器子图编辑器（nestDepth > 0）
 * @returns 校验用入线数
 */
export const effectiveInputCount = (
  actualIn: number,
  meta: Pick<DfNodeTypeMeta, "inputArity">,
  nested: boolean
): number => (nested && actualIn === 0 && meta.inputArity > 0 ? actualIn + 1 : actualIn);
