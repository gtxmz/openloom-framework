import type { DfPropertyField } from "../types/meta";

/**
 * 列候选来源声明（字段 columnSource）解析与候选推导。
 * <p>来源形态：`input:N` 取第 N 个输入端口的上游输出列；`table:<顶层属性名>` 取该属性所选表的元数据列；
 * `mapping:<顶层属性名>` 取该映射类属性（JSON 文本数组或数组）中每项的 target 列，元数据按自动建表继承
 * 快照（同属性 createColumns）与映射行（comment/primaryKey/notNull）合并。多个来源以逗号分隔，按声明顺序
 * 取首个非空来源；全部为空时，声明含 input 来源则回退试运行样例列（与既有单来源行为一致），否则返回空。</p>
 */

/** 单个列候选来源 */
export type ColumnSource =
  | { kind: "input"; port: number }
  | { kind: "mapping"; attr: string }
  | { kind: "table"; attr: string };

/** 解析单个来源文本，无法识别返回 null */
export const parseColumnSource = (source: string): ColumnSource | null => {
  const trimmed = source.trim();
  const input = /^input:(\d+)$/.exec(trimmed);
  if (input) return { kind: "input", port: Number(input[1]) };
  const mapping = /^mapping:([A-Za-z_$][\w$]*)$/.exec(trimmed);
  if (mapping) return { kind: "mapping", attr: mapping[1] };
  const table = /^table:([A-Za-z_$][\w$]*)$/.exec(trimmed);
  if (table) return { kind: "table", attr: table[1] };
  return null;
};

/** 拆解 columnSource 声明为来源清单（逗号分隔，无法识别的项丢弃） */
export const columnSourceList = (columnSource?: string): ColumnSource[] => {
  if (!columnSource) return [];
  const sources: ColumnSource[] = [];
  for (const item of columnSource.split(",")) {
    const parsed = parseColumnSource(item);
    if (parsed) sources.push(parsed);
  }
  return sources;
};

/** 声明中出现的输入端口清单（去重保序） */
export const columnSourcePorts = (columnSource?: string): number[] => {
  const ports: number[] = [];
  for (const source of columnSourceList(columnSource)) {
    if (source.kind === "input" && !ports.includes(source.port)) ports.push(source.port);
  }
  return ports;
};

/** 列类型显示文本（字符类带长度、小数类带精度；语义类型 STRING/DECIMAL 同口径） */
export const columnTypeLabel = (column: { typeName?: string; size?: number | null; scale?: number | null }): string => {
  const type = column.typeName ?? "";
  if (!type) return "";
  if (column.size && /char|binary|string/i.test(type)) return `${type}(${column.size})`;
  if (column.size && /decimal|numeric/i.test(type)) return `${type}(${column.size},${column.scale ?? 0})`;
  return type;
};

/** 值为数组或 JSON 文本数组时解析为数组，其余返回空 */
const parseArray = (value: unknown): Record<string, any>[] => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(item => item !== null && typeof item === "object") as Record<string, any>[];
};

/** 文本值去空白（空串返回 null） */
const textOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
};

/** 布尔值归一（兼容 true/"true"） */
const boolOf = (value: unknown): boolean => value === true || String(value).toLowerCase() === "true";

/** 数值归一（非数字返回 null） */
const numOrNull = (value: unknown): number | null => {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

/** 映射类属性的目标列候选（target 列名 + 快照/映射行元数据，去重保序） */
export const mappingCandidates = (value: unknown, createColumns?: unknown): DataFlowColumnMeta[] => {
  const inherited = new Map<string, Record<string, any>>();
  for (const column of parseArray(createColumns)) {
    const name = textOrNull(column.name);
    if (name) inherited.set(name.toLowerCase(), column);
  }
  const candidates: DataFlowColumnMeta[] = [];
  const seen = new Set<string>();
  for (const row of parseArray(value)) {
    const target = textOrNull(row.target);
    if (!target || seen.has(target.toLowerCase())) continue;
    seen.add(target.toLowerCase());
    const base = inherited.get(target.toLowerCase());
    const primaryKey = Object.prototype.hasOwnProperty.call(row, "primaryKey")
      ? boolOf(row.primaryKey)
      : boolOf(base?.primaryKey);
    const notNull = Object.prototype.hasOwnProperty.call(row, "notNull")
      ? boolOf(row.notNull)
      : boolOf(base?.notNull);
    const remarks = Object.prototype.hasOwnProperty.call(row, "comment")
      ? textOrNull(row.comment)
      : textOrNull(base?.comment);
    candidates.push({
      name: target,
      typeName: textOrNull(base?.kind) ?? "",
      size: numOrNull(base?.length),
      scale: numOrNull(base?.scale),
      remarks,
      primaryKey,
      nullable: !(notNull || primaryKey)
    });
  }
  return candidates;
};

/** 映射类属性的目标列名（去重保序） */
export const mappingTargets = (value: unknown): string[] =>
  mappingCandidates(value).map(column => column.name);

/** 列候选解析上下文 */
export interface ColumnCandidateContext {
  /** 端口 → 上游输出列（含元数据） */
  inputColumns?: Record<number, DataFlowColumnMeta[]>;
  /** table:<属性名> 形式来源的元数据列（按属性名提供；未知返回空） */
  tableColumns?: (attr: string) => DataFlowColumnMeta[];
  /** 节点属性（mapping:<属性名> 使用；映射来源同时读取同属性 createColumns 快照） */
  properties?: Record<string, any>;
  /** 试运行样例列（无元数据，input 来源无上游列时的兜底） */
  sampleColumns?: string[];
}

/** 解析单个来源的候选列 */
const candidatesOf = (source: ColumnSource, ctx: ColumnCandidateContext): DataFlowColumnMeta[] => {
  if (source.kind === "input") return ctx.inputColumns?.[source.port] ?? [];
  if (source.kind === "mapping") {
    return mappingCandidates(ctx.properties?.[source.attr], ctx.properties?.createColumns);
  }
  return ctx.tableColumns?.(source.attr) ?? [];
};

/** 候选列（带元数据）：按声明顺序取首个非空来源；全空时含 input 来源回退样例列，否则为空 */
export const resolveColumnCandidateItems = (
  field: DfPropertyField,
  ctx: ColumnCandidateContext
): DataFlowColumnMeta[] => {
  const sources = columnSourceList(field.columnSource);
  if (!sources.length) return (ctx.sampleColumns ?? []).map(name => ({ name, typeName: "" }));
  for (const source of sources) {
    const candidates = candidatesOf(source, ctx);
    if (candidates.length) return candidates;
  }
  const hasInput = sources.some(source => source.kind === "input");
  return hasInput ? (ctx.sampleColumns ?? []).map(name => ({ name, typeName: "" })) : [];
};

/** 候选列名：按声明顺序取首个非空来源（供只认列名的控件使用） */
export const resolveColumnCandidates = (field: DfPropertyField, ctx: ColumnCandidateContext): string[] =>
  resolveColumnCandidateItems(field, ctx).map(column => column.name);
