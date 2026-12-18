import type { DfDefinition, DfNodeSpec } from "../types/meta";

/**
 * 写入串行本地推导：与后端 DefinitionValidator.writeMutexWarnings 同口径。
 * <p>数据库写入按「数据源+表」、API 写入按「协议+主机+端口」分组，同组只能排队执行；
 * 地址含动态变量无法静态确定目标时与所有写入节点串行。纯展示用途，不阻塞保存。</p>
 */

/** 写目标冲突项 */
export interface DataFlowWriteMutexConflict {
  /** 提示文案（与后端校验警告同口径） */
  message: string;
  /** 涉及的写节点ID */
  nodeIds: string[];
}

const DB_WRITE_TYPE = "builtin:dbWrite";
const API_WRITE_TYPE = "builtin:apiWrite";

/** 选表值归一（兼容 `{catalog,schema,table}` 对象、JSON 文本与纯字符串；与后端 TableRefs 三形态同口径） */
const toTableRef = (value: any): { schema?: string | null; table?: string } | null => {
  let parsed = value;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return null;
    if (text.startsWith("{")) {
      try {
        parsed = JSON.parse(text);
      } catch {
        return { table: text };
      }
    } else {
      return { table: text };
    }
  }
  if (!parsed || typeof parsed !== "object" || !parsed.table) return null;
  return { schema: parsed.schema ?? null, table: String(parsed.table) };
};

/** 按表模式取写入目标表限定名（schema.table；CREATE 用 targetSchema + targetTable，与后端 ofForWrite 同口径） */
const writeQualifiedName = (properties: Record<string, any>): string => {
  const mode = String(properties.tableMode ?? "EXISTING").trim().toUpperCase() || "EXISTING";
  if (mode === "CREATE") {
    const table = String(properties.targetTable ?? "").trim();
    if (!table) return "";
    const schema = String(properties.targetSchema ?? "").trim();
    return schema ? `${schema}.${table}` : table;
  }
  const ref = toTableRef(properties.table);
  if (!ref?.table) return "";
  const schema = (ref.schema ?? "").trim();
  return schema ? `${schema}.${ref.table.trim()}` : ref.table.trim();
};

/** 数据库写入互斥键：数据源 + 表限定名（统一小写比较）；目标表未配置时返回 null 不参与推导 */
const dbMutexKey = (properties: Record<string, any>): string | null => {
  const table = writeQualifiedName(properties).toLowerCase();
  if (!table) return null;
  const ds = String(properties.dsRef ?? "").trim();
  return `db|${ds}|${table}`;
};

/** API 写入互斥键：地址中首个模板变量之前的前缀解析主机；未配置地址返回 null，解析不出主机返回空串（与所有写入串行） */
const apiMutexKey = (properties: Record<string, any>): string | null => {
  const url = String(properties.url ?? "").trim();
  if (!url) return null;
  const placeholder = url.indexOf("{{");
  const prefix = placeholder >= 0 ? url.slice(0, placeholder) : url;
  try {
    const parsed = new URL(prefix);
    if (!parsed.hostname) return "";
    return `api|${parsed.protocol}//${parsed.hostname}:${parsed.port || "-1"}`;
  } catch {
    return "";
  }
};

/** 互斥键转可读文案（与后端 describeWriteTarget 同口径） */
const describeTarget = (key: string): string => {
  const parts = key.split("|");
  if (parts.length >= 3 && parts[0] === "db") {
    const ds = parts[1].trim() || "默认数据源";
    return `写入同一张表（数据源「${ds}」、表「${parts.slice(2).join("|")}」）`;
  }
  if (parts.length >= 2 && parts[0] === "api") {
    return `调用同一主机（${parts.slice(1).join("|")}）`;
  }
  return `写入同一目标（${key}）`;
};

/** 写节点展示名（未命名时用节点类型默认名） */
const writeNodeName = (node: DfNodeSpec): string =>
  node.name?.trim() || (node.type === DB_WRITE_TYPE ? "数据库输出" : "API输出");

/**
 * 计算当前定义的写入串行提示
 *
 * @param definition 当前图定义
 * @returns 冲突提示清单（无冲突时为空）
 */
export const computeWriteMutexConflicts = (
  definition: DfDefinition | null | undefined
): DataFlowWriteMutexConflict[] => {
  const writes = (definition?.nodes ?? []).filter(
    node => node.type === DB_WRITE_TYPE || node.type === API_WRITE_TYPE
  );
  if (writes.length < 2) return [];
  const groups = new Map<string, { ids: string[]; names: string[] }>();
  const dynamic: Array<{ id: string; name: string }> = [];
  for (const node of writes) {
    const properties = node.properties ?? {};
    const key = node.type === DB_WRITE_TYPE ? dbMutexKey(properties) : apiMutexKey(properties);
    if (key === null) {
      // 写入目标尚未配置：不参与串行推导
      continue;
    }
    if (key === "") {
      dynamic.push({ id: node.id, name: writeNodeName(node) });
      continue;
    }
    const group = groups.get(key) ?? { ids: [], names: [] };
    group.ids.push(node.id);
    group.names.push(writeNodeName(node));
    groups.set(key, group);
  }
  const conflicts: DataFlowWriteMutexConflict[] = [];
  for (const [key, group] of groups) {
    if (group.ids.length < 2) continue;
    conflicts.push({
      message: `节点「${group.names.join("」与「")}」${describeTarget(key)}，将排队串行执行，无法并行`,
      nodeIds: [...group.ids]
    });
  }
  for (const item of dynamic) {
    conflicts.push({
      message: `节点「${item.name}」的写入目标含动态变量，无法静态确定，将与所有写入节点串行执行`,
      nodeIds: [item.id]
    });
  }
  return conflicts;
};
