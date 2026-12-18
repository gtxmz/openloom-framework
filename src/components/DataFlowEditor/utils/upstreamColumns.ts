import { dataFlow } from "@/api/modules/system/dataFlow";
import type { DfDefinition, DfNodeSpec } from "../types/meta";

/**
 * 上游输出列推导：按输入端口沿连线回溯，得到候选列清单（含类型/注释等元数据）。
 * <p>仅覆盖可静态确定的路径：数据库查询（选表读取）取其勾选列（按勾选顺序）或表全部列的实际元数据；
 * 行过滤/排序/限行/去重不改列结构，继续向上穿透；join 合并左右列（右列重名追加后缀，元数据保留）。
 * 其余节点（含手写 SQL、字段映射、聚合等）返回空，由调用方回退到试运行样例或手输。</p>
 */

/** 不改列结构的节点类型（输出列 = 输入列；循环容器完成信号同样继承上游列结构） */
const COLUMN_PASSTHROUGH_TYPES = new Set([
  "builtin:filter",
  "builtin:sort",
  "builtin:limit",
  "builtin:dedupe",
  "builtin:branch",
  "builtin:conditionBranch",
  "builtin:virtual",
  "builtin:delay",
  "builtin:loop"
]);

/** 表列清单缓存：同一会话内按 数据源+目录+模式+表 复用；失败时移除避免永久失败 */
const tableColumnsCache = new Map<string, Promise<DataFlowColumnMeta[]>>();

/** 列清单值归一（兼容 JSON 数组文本与数组） */
const toStringList = (value: any): string[] => {
  if (Array.isArray(value)) {
    return value.filter(item => item !== null && item !== undefined).map(item => String(item));
  }
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(item => String(item)) : [];
    } catch {
      return [];
    }
  }
  return [];
};

/** 选表值归一（兼容 `{catalog,schema,table}` 对象、JSON 文本与纯表名字符串） */
const toTableRef = (value: any): { catalog?: string | null; schema?: string | null; table?: string } | null => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return null;
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = { table: value };
    }
  }
  if (!parsed || typeof parsed !== "object" || !parsed.table) {
    return null;
  }
  return {
    catalog: parsed.catalog ?? null,
    schema: parsed.schema ?? null,
    table: String(parsed.table)
  };
};

/** 按表元数据取全部列（带会话缓存；失败剔除缓存并返回空） */
export const loadTableColumns = (
  dsRef: string,
  tableRef: { catalog?: string | null; schema?: string | null; table?: string }
): Promise<DataFlowColumnMeta[]> => {
  const key = [dsRef, tableRef.catalog ?? "", tableRef.schema ?? "", tableRef.table ?? ""].join("|");
  const cached = tableColumnsCache.get(key);
  if (cached) return cached;
  const task = dataFlow()
    .metaColumns({
      dsName: dsRef || undefined,
      catalog: tableRef.catalog || undefined,
      schema: tableRef.schema || undefined,
      table: tableRef.table!
    })
    .then(res => res.data ?? [])
    .catch(() => {
      tableColumnsCache.delete(key);
      return [] as DataFlowColumnMeta[];
    });
  tableColumnsCache.set(key, task);
  return task;
};

/**
 * 按选表值（对象 / JSON 文本 / 纯字符串）解析元数据列。
 *
 * @param dsRef 数据源名称（空=默认数据源）
 * @param tableValue 选表值三形态
 * @returns 列清单；表未选定或解析失败返回空
 */
export const resolveTableColumns = (dsRef: string, tableValue: any): Promise<DataFlowColumnMeta[]> => {
  const tableRef = toTableRef(tableValue);
  if (!tableRef?.table) return Promise.resolve([]);
  return loadTableColumns(dsRef, tableRef);
};

/** 选表读取的输出列：勾选列按勾选顺序过滤元数据，未勾选返回全表列 */
const readNodeColumns = async (properties: Record<string, any>): Promise<DataFlowColumnMeta[]> => {
  const tableRef = toTableRef(properties.tableRef);
  if (!tableRef?.table) return [];
  const all = await loadTableColumns(String(properties.dsRef ?? ""), tableRef);
  const selected = toStringList(properties.columns);
  if (!selected.length) return all;
  const byName = new Map(all.map(column => [column.name, column]));
  return selected.map(name => byName.get(name) ?? { name, typeName: "" });
};

/** 单节点输出列（不认识该节点返回空） */
const outputColumnsOf = async (
  node: DfNodeSpec,
  resolveUpstream: (nodeId: string, port: number) => Promise<DataFlowColumnMeta[]>
): Promise<DataFlowColumnMeta[]> => {
  const properties = node.properties ?? {};
  if (node.type === "builtin:dbRead") {
    const mode = String(properties.mode ?? "SQL");
    if (mode !== "TABLE") return [];
    return readNodeColumns(properties);
  }
  if (node.type === "builtin:join") {
    // 与后端 JoinNode 同口径：输出=左列全集+右列，右侧与左侧重名的列循环追加 rightSuffix
    const left = await resolveUpstream(node.id, 0);
    const right = await resolveUpstream(node.id, 1);
    const suffix = String(properties.rightSuffix ?? "").trim() || "_r";
    const used = new Set(left.map(column => column.name));
    const merged = [...left];
    for (const column of right) {
      let unique = column.name;
      while (used.has(unique)) unique += suffix;
      used.add(unique);
      merged.push(unique === column.name ? column : { ...column, name: unique });
    }
    return merged;
  }
  if (COLUMN_PASSTHROUGH_TYPES.has(node.type)) {
    return resolveUpstream(node.id, 0);
  }
  return [];
};

/**
 * 创建上游列解析器（绑定当前图定义读取）
 *
 * @param definitionGetter 读取当前图定义（每次调用取最新，随画布编辑变化）
 * @returns 按「节点 + 输入端口」解析上游输出列的方法（含元数据）
 */
export const createUpstreamColumnResolver = (definitionGetter: () => DfDefinition) => {
  const resolve = async (
    nodeId: string,
    port: number,
    visited: Set<string>
  ): Promise<DataFlowColumnMeta[]> => {
    const definition = definitionGetter();
    // 同一端口可能有多条入边（虚拟节点/可复用锚点）：按入边顺序取第一条能解析出列的
    const candidates = definition.edges.filter(
      item => item.target === nodeId && (item.targetPort ?? 0) === port
    );
    for (const edge of candidates) {
      const source = definition.nodes.find(item => item.id === edge.source);
      if (!source || visited.has(source.id)) continue;
      // 每条分支独立记录访问链：join 双路可能共享同一上游（自关联），不能因另一路已访问而判空
      const branchVisited = new Set(visited);
      branchVisited.add(source.id);
      const columns = await outputColumnsOf(source, (id, nextPort) => resolve(id, nextPort, branchVisited));
      if (columns.length) return columns;
    }
    return [];
  };

  return (nodeId: string, port: number): Promise<DataFlowColumnMeta[]> => resolve(nodeId, port, new Set([nodeId]));
};
