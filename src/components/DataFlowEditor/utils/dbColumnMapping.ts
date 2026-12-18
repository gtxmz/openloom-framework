/**
 * 数据库输出列映射的解析与同名匹配纯函数：属性控件与单元测试共用，
 * 保持存储结构（JSON 文本数组）与旧行完全兼容（旧行只有 source/target）。
 */

/** 列映射行（source/target 为必填键；primaryKey/notNull/comment 仅自动建表/补列生效；其余键原样保留） */
export interface DfColumnMappingRow {
  /** 上游来源列名 */
  source: string;
  /** 目标表列名 */
  target: string;
  /** 列注释（自动建表/补列时写入） */
  comment?: string;
  /** 是否主键（仅自动建表时生效） */
  primaryKey?: boolean;
  /** 是否非空（仅自动建表时生效；主键列隐含非空） */
  notNull?: boolean;
  /** 未声明的额外键（保留原值，避免覆盖手工配置） */
  [key: string]: any;
}

/** 目标表列元数据（仅取匹配所需的列名） */
export interface DfTargetColumnLike {
  /** 列名 */
  name: string;
}

const isBlank = (value: any): boolean => {
  if (value === undefined || value === null) return true;
  return typeof value === "string" && !value.trim();
};

/**
 * 解析列映射值（JSON 文本或数组）。
 *
 * @param value 字段值
 * @returns 行数组；非法 JSON 或非对象数组返回 null（与空数组区分）
 */
export const parseColumnMappings = (value: any): DfColumnMappingRow[] | null => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (parsed === undefined || parsed === null) return [];
  if (!Array.isArray(parsed)) return null;
  if (!parsed.every(item => item && typeof item === "object" && !Array.isArray(item))) return null;
  return parsed.map(item => ({
    ...(item as Record<string, any>),
    source: item.source === undefined || item.source === null ? "" : String(item.source),
    target: item.target === undefined || item.target === null ? "" : String(item.target)
  }));
};

/** 行是否为空（来源列与目标列都空） */
export const isBlankMapping = (row: DfColumnMappingRow): boolean =>
  isBlank(row.source) && isBlank(row.target);

/**
 * 行 → JSON 文本（来源与目标都空的行丢弃，其余键原样写回）。
 *
 * @param rows 映射行
 * @returns JSON 文本；无有效行为空串
 */
export const buildColumnMappings = (rows: DfColumnMappingRow[]): string => {
  const result = rows.filter(row => !isBlankMapping(row));
  return result.length ? JSON.stringify(result, null, 2) : "";
};

/**
 * 同名映射：为来源列生成同名目标行。
 * <p>目标表元数据已加载时仅匹配真实存在的同名列（大小写不敏感）；自动建表模式且无元数据时按同名新建；
 * 已有映射的来源列与已占用的目标列跳过。</p>
 *
 * @param sources       上游来源列清单
 * @param targetColumns 目标表元数据列（空表示未加载/表尚未创建）
 * @param createMode    是否自动建表模式
 * @param rows          已有映射行
 * @returns 新追加的映射行（不修改入参）
 */
export const sameNameMappings = (
  sources: string[],
  targetColumns: DfTargetColumnLike[],
  createMode: boolean,
  rows: DfColumnMappingRow[]
): DfColumnMappingRow[] => {
  const usedSources = new Set(rows.map(row => row.source.trim()));
  const usedTargets = new Set(
    rows.filter(row => row.target.trim()).map(row => row.target.trim().toLowerCase())
  );
  const targetByName = new Map(targetColumns.map(column => [column.name.toLowerCase(), column.name]));
  const added: DfColumnMappingRow[] = [];
  for (const raw of sources) {
    const source = String(raw ?? "").trim();
    if (!source || usedSources.has(source)) continue;
    const target = targetColumns.length
      ? targetByName.get(source.toLowerCase())
      : createMode
        ? source
        : undefined;
    if (!target || usedTargets.has(target.toLowerCase())) continue;
    added.push({ source, target, comment: "", primaryKey: false, notNull: false });
    usedSources.add(source);
    usedTargets.add(target.toLowerCase());
  }
  return added;
};
