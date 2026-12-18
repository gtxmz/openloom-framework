/**
 * 数据处理流上下文变量推导：把「系统变量 + 接口入参定义 + 试运行入参 + 设置变量节点 + 常量数据节点 + 试运行快照」
 * 收敛为一份带来源的变量清单，供工具栏变量面板、属性面板 var-list 候选与 SQL 模板补全共用。
 *
 * 类型以后端判定为准：系统变量与接口入参取声明类型，常量按值类型换算，试运行快照取后端回传的运行时类型（varTypes），
 * 节点预览/试运行样例取后端列结构（kind/physicalType）映射的 Java 类型；后端未给时才按值近似推导。
 *
 * 与后端同源口径：系统变量见 DataFlowContext 构造，接口入参见 DyApiSqlExecutor.buildContext，
 * 常量数据节点为 builtin:const 的 predefinedVars（运行前注入），设置变量节点为 builtin:setVar 的
 * assignments[].name（运行时写变量）。
 */
import type { DfDefinition } from "../types/meta";

/** 上下文变量来源类型 */
export type ContextVarSource = "system" | "apiParam" | "input" | "setVar" | "const" | "runtime";

/** 上下文变量清单项 */
export interface ContextVarItem {
  /** 变量名（模板参数 / SnEL 引用名） */
  name: string;
  /** 来源类型 */
  source: ContextVarSource;
  /** 来源展示文本（面板与下拉分组标题） */
  sourceLabel: string;
  /** 变量说明 */
  description?: string;
  /** 引用写法（接口入参定义的嵌套路径，如 query.pageNo；顶层变量为空） */
  expression?: string;
  /** 是否可写入「返回变量」等顶层变量选择器 */
  selectable: boolean;
  /** 变量类型（系统/接口入参定义声明，或由试运行值推导；节点创建的变量未知时为空） */
  type?: string;
  /** 示例值（系统变量固定示例、接口入参定义的 example/defaultValue；未知为空） */
  example?: unknown;
  /** 试运行快照中的实际值 */
  value?: unknown;
}

/** 节点预览/试运行样例：变量名对应的后端判定类型与示例值 */
export interface ContextVarSample {
  /** Java 类型名（由列 kind/physicalType 映射） */
  type?: string;
  /** 示例值（首个非空值） */
  example?: unknown;
}

/** 宿主下传的接口入参定义（结构宽松，兼容 DyApiParam） */
export interface ContextVarApiParam {
  /** 参数名 */
  name?: string;
  /** 参数类型（后端枚举名，如 STRING/LONG/OBJECT） */
  type?: string;
  /** 传递位置：QUERY/HEADER/BODY（空按 QUERY） */
  location?: string;
  /** 参数说明 */
  description?: string;
  /** 示例值 */
  example?: unknown;
  /** 默认值（无示例值时兜底展示） */
  defaultValue?: unknown;
}

/** 收集参数 */
export interface CollectContextVarsOptions {
  /** 当前流程定义（画布快照） */
  definition?: DfDefinition | null;
  /** 场景（API=动态接口；TASK=定时任务） */
  scene?: DataFlowOwnerType;
  /** 试运行入参（按顶层变量注入） */
  testInputs?: Array<{ key?: string }>;
  /** 试运行变量通道快照 */
  runtimeVars?: Record<string, unknown> | null;
  /** 节点预览/试运行样例（变量名 → 后端判定类型与示例值），只为同名变量补缺 */
  sampleVars?: Record<string, ContextVarSample> | null;
  /** 后端判定的变量运行时类型（变量名 → Java 简单类名） */
  varTypes?: Record<string, string> | null;
  /** 接口入参定义 */
  apiParams?: ContextVarApiParam[];
}

/** 引擎自动注入的系统变量（与 DataFlowContext 构造一致） */
const SYSTEM_VAR_DEFS: Array<{ name: string; description: string; type: string; example: unknown }> = [
  { name: "triggerType", description: "触发方式（MANUAL/API/CRON）", type: "String", example: "MANUAL" },
  { name: "now", description: "本次运行开始时间", type: "LocalDateTime", example: "2026-01-01 08:00:00" },
  { name: "runId", description: "运行实例ID（仅正式运行有值）", type: "Long", example: "10001" },
  { name: "operatorId", description: "运行身份用户ID", type: "Long", example: "1" },
  { name: "operatorName", description: "运行身份用户名称", type: "String", example: "admin" },
  { name: "compId", description: "运行归属租户ID", type: "Long", example: "100" }
];

/** 动态接口入参变量（与 DyApiSqlExecutor.buildContext 一致） */
const API_INPUT_VAR_DEFS: Array<{ name: string; description: string; type: string; example: unknown }> = [
  { name: "query", description: "URL/表单参数（键→首值，值均为字符串）", type: "Map<String, String>", example: { pageNo: "1" } },
  { name: "body", description: "请求体原文", type: "String", example: '{"keyword":"abc"}' },
  {
    name: "jsonBody",
    description:
      "请求体 JSON 解析结果：对象为 Map<String, Object>、数组为 List<Object>、标量为 String/Number/Boolean，解析失败为 null",
    type: "Map<String, Object> / List<Object>",
    example: { keyword: "abc" }
  },
  { name: "header", description: "请求头（键→首值，值均为字符串）", type: "Map<String, String>", example: { "Content-Type": "application/json" } }
];

/** 入参类型枚举名 → Java 侧实际类型名 */
const API_PARAM_TYPE_NAMES: Record<string, string> = {
  STRING: "String",
  INTEGER: "Integer",
  NUMBER: "Number",
  BOOLEAN: "Boolean",
  OBJECT: "Map<String, Object>",
  ARRAY: "List<Object>"
};

const apiParamTypeName = (type?: string): string | undefined => {
  const name = String(type ?? "").trim().toUpperCase();
  if (!name) return undefined;
  return API_PARAM_TYPE_NAMES[name] ?? name;
};

/** 入参位置展示文本 */
const PARAM_LOCATION_LABELS: Record<string, string> = { QUERY: "Query", HEADER: "Header", BODY: "Body" };

/** 入参按位置推导引用写法（BODY 走 JSON 请求体字段；表单体同样可由 query 读取） */
const paramExpression = (name: string, location?: string): string => {
  const normalized = (location ?? "QUERY").toUpperCase();
  if (normalized === "HEADER") return `header.${name}`;
  if (normalized === "BODY") return `jsonBody.${name}`;
  return `query.${name}`;
};

/** 平台语义列类型（DynamicColumnKind）→ Java 类型名 */
const COLUMN_KIND_TYPE_NAMES: Record<string, string> = {
  ID: "Long",
  INT: "Integer",
  DECIMAL: "BigDecimal",
  STRING: "String",
  LONG_TEXT: "String",
  DATE: "LocalDate",
  TIME: "LocalTime",
  DATETIME: "LocalDateTime",
  BOOLEAN: "Boolean"
};

/** 物理类型名 → Java 类型名（语义类型为 AUTO 或方言别名时兜底） */
const physicalTypeName = (physicalType?: string): string | undefined => {
  const name = String(physicalType ?? "").trim().toUpperCase();
  if (!name) return undefined;
  if (name.includes("BIGINT") || name === "INT8") return "Long";
  if (name.includes("TIMESTAMP") || name.includes("DATETIME")) return "LocalDateTime";
  if (name === "DATE") return "LocalDate";
  if (name === "TIME" || name === "TIMETZ") return "LocalTime";
  if (name.includes("BOOL") || name === "BIT") return "Boolean";
  if (name.includes("DECIMAL") || name.includes("NUMERIC") || name === "NUMBER" || name.includes("MONEY")) {
    return "BigDecimal";
  }
  if (name === "INT" || name === "INTEGER" || name === "INT4" || name === "SMALLINT" || name.includes("TINYINT")) {
    return "Integer";
  }
  if (name.includes("CHAR") || name.includes("TEXT") || name.includes("CLOB") || name === "JSON" || name.includes("UUID")) {
    return "String";
  }
  return undefined;
};

/** 运行时 Java 类简单名 → 展示类型（容器类无法得知元素泛型，按 Object 展示） */
const RUNTIME_TYPE_NAMES: Record<string, string> = {
  HashMap: "Map<String, Object>",
  LinkedHashMap: "Map<String, Object>",
  TreeMap: "Map<String, Object>",
  ConcurrentHashMap: "Map<String, Object>",
  ArrayList: "List<Object>",
  LinkedList: "List<Object>",
  HashSet: "Set<Object>",
  LinkedHashSet: "Set<Object>",
  TreeSet: "Set<Object>"
};

/**
 * 列结构 → Java 类型名（后端平台语义类型优先，物理类型兜底）
 *
 * @param column 预览/试运行返回的列结构
 * @returns Java 类型名；无法判定时为空
 */
export const javaTypeOfColumn = (column?: { kind?: string; physicalType?: string } | null): string | undefined => {
  if (!column) return undefined;
  const kind = String(column.kind ?? "").trim().toUpperCase();
  return COLUMN_KIND_TYPE_NAMES[kind] ?? physicalTypeName(column.physicalType);
};

/** 运行时类简单名 → 展示类型名（未知类名原样返回） */
const runtimeTypeName = (simpleName?: string): string | undefined => {
  const name = String(simpleName ?? "").trim();
  if (!name) return undefined;
  return RUNTIME_TYPE_NAMES[name] ?? name;
};

/** 解析设置变量节点的赋值项（兼容 JSON 文本与数组，未写完的非法 JSON 忽略） */
const parseAssignments = (raw: unknown): Array<Record<string, unknown>> => {
  let parsed = raw;
  if (typeof raw === "string") {
    if (!raw.trim().startsWith("[")) return [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(item => item !== null && typeof item === "object") as Array<Record<string, unknown>>;
};

/** 由实际值推导 Java 侧类型名（用于快照值补类型；null/undefined 不推导） */
const inferTypeName = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return "List<Object>";
  if (typeof value === "number") return "Number";
  if (typeof value === "object") return "Map<String, Object>";
  if (typeof value === "boolean") return "Boolean";
  if (typeof value === "string") return "String";
  return undefined;
};

/** 常量值类型 → Java 类型名与示例值（NUMBER→BigDecimal、BOOLEAN→Boolean、JSON 按解析结构推断） */
const constVarMeta = (valueType: unknown, value: unknown): { type?: string; example?: unknown } => {
  const type = String(valueType ?? "STRING").trim().toUpperCase();
  if (type === "NUMBER") {
    const text = value === null || value === undefined ? "" : String(value).trim();
    const number = text ? Number(text) : NaN;
    return { type: "BigDecimal", example: Number.isFinite(number) ? number : value };
  }
  if (type === "BOOLEAN") {
    const text = String(value ?? "").trim().toLowerCase();
    if (text === "true") return { type: "Boolean", example: true };
    if (text === "false") return { type: "Boolean", example: false };
    return { type: "Boolean", example: value };
  }
  if (type === "JSON") {
    let parsed: unknown = value;
    if (typeof value === "string") {
      const text = value.trim();
      if (!text) {
        parsed = undefined;
      } else {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = undefined;
        }
      }
    }
    return { type: inferTypeName(parsed), example: parsed === undefined ? value : parsed };
  }
  return { type: "String", example: value };
};

/**
 * 收集上下文变量清单
 *
 * @param options 定义、场景、试运行入参与快照、后端运行时类型、节点预览/试运行样例、接口入参定义
 * @returns 变量清单（系统变量 → 接口入参定义 → 试运行入参 → 设置变量节点 → 常量数据节点 → 仅快照出现）
 */
export const collectContextVars = (options: CollectContextVarsOptions = {}): ContextVarItem[] => {
  const { definition, scene, testInputs = [], runtimeVars = null, sampleVars = null, varTypes = null, apiParams = [] } =
    options;
  const items: ContextVarItem[] = [];
  /** 顶层变量索引：同名只保留首次出现的来源（系统变量优先） */
  const topLevelIndex = new Map<string, ContextVarItem>();

  const addTopLevel = (item: ContextVarItem) => {
    if (!item.name || topLevelIndex.has(item.name)) return;
    topLevelIndex.set(item.name, item);
    items.push(item);
  };

  const systemDefs = scene === "TASK" ? SYSTEM_VAR_DEFS : [...SYSTEM_VAR_DEFS, ...API_INPUT_VAR_DEFS];
  systemDefs.forEach(def =>
    addTopLevel({
      name: def.name,
      source: "system",
      sourceLabel: "系统变量",
      description: def.description,
      selectable: true,
      type: def.type,
      example: def.example
    })
  );

  apiParams.forEach(param => {
    const name = String(param?.name ?? "").trim();
    if (!name) return;
    const location = (param.location ?? "QUERY").toUpperCase();
    // 接口入参定义是按位置嵌套的路径变量，不是顶层变量，仅作引用参考（不按顶层名去重）
    items.push({
      name,
      source: "apiParam",
      sourceLabel: "接口入参定义",
      description: param.description || `位置：${PARAM_LOCATION_LABELS[location] ?? location}`,
      expression: paramExpression(name, location),
      selectable: false,
      type: apiParamTypeName(param.type),
      example: param.example ?? param.defaultValue
    });
  });

  testInputs.forEach(input => {
    const name = String(input?.key ?? "").trim();
    if (!name) return;
    addTopLevel({
      name,
      source: "input",
      sourceLabel: "试运行入参",
      description: "试运行按顶层变量注入",
      selectable: true
    });
  });

  (definition?.nodes ?? []).forEach(node => {
    if (node.type !== "builtin:setVar") return;
    const nodeLabel = node.name?.trim() || node.id;
    parseAssignments(node.properties?.assignments).forEach(assignment => {
      const name = String(assignment.name ?? "").trim();
      if (!name) return;
      addTopLevel({
        name,
        source: "setVar",
        sourceLabel: `变量输出节点「${nodeLabel}」`,
        description: "变量输出节点赋值写入",
        selectable: true
      });
    });
  });

  (definition?.nodes ?? []).forEach(node => {
    if (node.type !== "builtin:const") return;
    const name = String(node.properties?.name ?? "").trim();
    if (!name) return;
    const nodeLabel = node.name?.trim() || node.id;
    const meta = constVarMeta(node.properties?.valueType, node.properties?.value);
    addTopLevel({
      name,
      source: "const",
      sourceLabel: `常量输入节点「${nodeLabel}」`,
      description: "运行前注入变量通道，下游可直接引用",
      selectable: true,
      type: meta.type,
      example: meta.example
    });
  });

  if (runtimeVars) {
    Object.keys(runtimeVars).forEach(name => {
      if (!topLevelIndex.has(name)) {
        addTopLevel({
          name,
          source: "runtime",
          sourceLabel: "试运行快照",
          description: "仅试运行时出现的变量",
          selectable: true
        });
      }
    });
    topLevelIndex.forEach(item => {
      if (Object.prototype.hasOwnProperty.call(runtimeVars, item.name)) {
        item.value = runtimeVars[item.name];
      }
    });
  }

  if (varTypes) {
    // 后端运行时类型：只补未知类型，不覆盖系统变量与接口入参的声明类型
    items.forEach(item => {
      if (item.type) return;
      const type = runtimeTypeName(varTypes[item.name]);
      if (type) item.type = type;
    });
  }

  if (sampleVars) {
    // 后端列类型与示例值：只补未知类型和缺失示例值，不覆盖声明
    items.forEach(item => {
      if (!item.name || !Object.prototype.hasOwnProperty.call(sampleVars, item.name)) return;
      const sampled = sampleVars[item.name];
      if (!sampled) return;
      if (!item.type && sampled.type) item.type = sampled.type;
      if ((item.example === undefined || item.example === null) && sampled.example !== undefined && sampled.example !== null) {
        item.example = sampled.example;
      }
    });
  }

  // 兜底：后端未给类型时按快照值推导（数字无法区分 Integer/Long/BigDecimal，仅作近似）
  if (runtimeVars) {
    items.forEach(item => {
      if (!item.type) item.type = inferTypeName(item.value);
    });
  }

  return items;
};
