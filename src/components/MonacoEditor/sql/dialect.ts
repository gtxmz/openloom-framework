/**
 * SQL 方言配置：关键字按语法作用域分类，方言族按数据库类型归一化。
 * <p>补全与诊断都只依据作用域取词：表达式位置不会出现语句关键字，
 * 语句起始位置不会出现函数与子句关键字。</p>
 */

/** 标识符定界符风格 */
export type SqlQuoteStyle = "backtick" | "bracket" | "double";

/** 投影别名在各子句中的可见性 */
export interface SqlAliasVisibility {
  /** WHERE 中能否引用投影别名 */
  where: boolean;
  /** GROUP BY 中能否引用投影别名 */
  groupBy: boolean;
  /** HAVING 中能否引用投影别名 */
  having: boolean;
  /** ORDER BY 中能否引用投影别名 */
  orderBy: boolean;
}

/** 关键字在语法中的可用位置 */
export type SqlKeywordScope =
  | "statement"
  | "clause"
  | "exprStart"
  | "exprTail"
  | "function"
  | "datatype";

/** 关键字条目 */
export interface SqlKeyword {
  /** 关键字文本（大写） */
  text: string;
  /** 可用位置 */
  scope: SqlKeywordScope;
}

/** 方言配置 */
export interface SqlDialect {
  /** 方言族标识 */
  id: string;
  /** 标识符定界符风格 */
  quoteStyle: SqlQuoteStyle;
  /** 该方言可用的全部关键字（通用 + 方言特色） */
  keywords: SqlKeyword[];
  /** 按作用域分组的关键字文本（构建时生成，避免每次过滤） */
  byScope: Record<SqlKeywordScope, string[]>;
  /** 投影别名可见性（补全与诊断同口径） */
  aliasVisibility: SqlAliasVisibility;
}

/** 通用关键字（各方言共有） */
const COMMON_KEYWORDS: SqlKeyword[] = [
  { text: "SELECT", scope: "statement" },
  { text: "WITH", scope: "statement" },
  { text: "RECURSIVE", scope: "statement" },
  { text: "INSERT", scope: "statement" },
  { text: "UPDATE", scope: "statement" },
  { text: "DELETE", scope: "statement" },
  { text: "CREATE", scope: "statement" },
  { text: "ALTER", scope: "statement" },
  { text: "DROP", scope: "statement" },
  { text: "TRUNCATE", scope: "statement" },
  { text: "FROM", scope: "clause" },
  { text: "WHERE", scope: "clause" },
  { text: "GROUP", scope: "clause" },
  { text: "BY", scope: "clause" },
  { text: "HAVING", scope: "clause" },
  { text: "ORDER", scope: "clause" },
  { text: "JOIN", scope: "clause" },
  { text: "LEFT", scope: "clause" },
  { text: "RIGHT", scope: "clause" },
  { text: "INNER", scope: "clause" },
  { text: "OUTER", scope: "clause" },
  { text: "FULL", scope: "clause" },
  { text: "NATURAL", scope: "clause" },
  { text: "CROSS", scope: "clause" },
  { text: "ON", scope: "clause" },
  { text: "USING", scope: "clause" },
  { text: "UNION", scope: "clause" },
  { text: "ALL", scope: "clause" },
  { text: "AS", scope: "clause" },
  { text: "INTO", scope: "clause" },
  { text: "VALUES", scope: "clause" },
  { text: "SET", scope: "clause" },
  { text: "TABLE", scope: "clause" },
  { text: "VIEW", scope: "clause" },
  { text: "INDEX", scope: "clause" },
  { text: "COLUMN", scope: "clause" },
  { text: "ADD", scope: "clause" },
  { text: "WINDOW", scope: "clause" },
  { text: "DISTINCT", scope: "clause" },
  { text: "NULL", scope: "exprStart" },
  { text: "NOT", scope: "exprStart" },
  { text: "EXISTS", scope: "exprStart" },
  { text: "CASE", scope: "exprStart" },
  { text: "CAST", scope: "exprStart" },
  { text: "DISTINCT", scope: "exprStart" },
  { text: "AND", scope: "exprTail" },
  { text: "OR", scope: "exprTail" },
  { text: "IS", scope: "exprTail" },
  { text: "IN", scope: "exprTail" },
  { text: "LIKE", scope: "exprTail" },
  { text: "BETWEEN", scope: "exprTail" },
  { text: "NOT", scope: "exprTail" },
  { text: "ASC", scope: "exprTail" },
  { text: "DESC", scope: "exprTail" },
  { text: "COUNT", scope: "function" },
  { text: "SUM", scope: "function" },
  { text: "AVG", scope: "function" },
  { text: "MAX", scope: "function" },
  { text: "MIN", scope: "function" }
];

/** MySQL 系关键字 */
const MYSQL_KEYWORDS: SqlKeyword[] = [
  { text: "SHOW", scope: "statement" },
  { text: "DESCRIBE", scope: "statement" },
  { text: "REPLACE", scope: "statement" },
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "IF", scope: "function" },
  { text: "IFNULL", scope: "function" },
  { text: "NOW", scope: "function" },
  { text: "CURDATE", scope: "function" },
  { text: "DATE_FORMAT", scope: "function" },
  { text: "GROUP_CONCAT", scope: "function" },
  { text: "CONCAT", scope: "function" },
  { text: "SUBSTRING", scope: "function" },
  { text: "DATE_ADD", scope: "function" },
  { text: "DATE_SUB", scope: "function" },
  { text: "DATEDIFF", scope: "function" },
  { text: "STR_TO_DATE", scope: "function" },
  { text: "CONVERT", scope: "function" },
  { text: "FIND_IN_SET", scope: "function" },
  { text: "JSON_EXTRACT", scope: "function" },
  { text: "LAST_INSERT_ID", scope: "function" },
  { text: "REPLACE", scope: "function" },
  { text: "TRIM", scope: "function" },
  { text: "LENGTH", scope: "function" },
  { text: "ROUND", scope: "function" }
];

/** PostgreSQL 系关键字 */
const POSTGRES_KEYWORDS: SqlKeyword[] = [
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "RETURNING", scope: "clause" },
  { text: "FETCH", scope: "clause" },
  { text: "ROWS", scope: "clause" },
  { text: "ONLY", scope: "clause" },
  { text: "LATERAL", scope: "clause" },
  { text: "ILIKE", scope: "exprTail" },
  { text: "ANY", scope: "exprTail" },
  { text: "COALESCE", scope: "function" },
  { text: "NOW", scope: "function" },
  { text: "DATE_TRUNC", scope: "function" },
  { text: "TO_CHAR", scope: "function" },
  { text: "TO_DATE", scope: "function" },
  { text: "EXTRACT", scope: "function" },
  { text: "UPPER", scope: "function" },
  { text: "LOWER", scope: "function" },
  { text: "STRING_AGG", scope: "function" },
  { text: "ARRAY_AGG", scope: "function" },
  { text: "NULLIF", scope: "function" },
  { text: "GREATEST", scope: "function" },
  { text: "LEAST", scope: "function" },
  { text: "INTERVAL", scope: "datatype" },
  { text: "SERIAL", scope: "datatype" },
  { text: "JSONB", scope: "datatype" },
  { text: "UUID", scope: "datatype" }
];

/** Oracle 系关键字 */
const ORACLE_KEYWORDS: SqlKeyword[] = [
  { text: "MERGE", scope: "statement" },
  { text: "MINUS", scope: "clause" },
  { text: "CONNECT", scope: "clause" },
  { text: "START", scope: "clause" },
  { text: "LEVEL", scope: "clause" },
  { text: "FETCH", scope: "clause" },
  { text: "ROWS", scope: "clause" },
  { text: "ONLY", scope: "clause" },
  { text: "ROWNUM", scope: "exprStart" },
  { text: "SYSDATE", scope: "exprStart" },
  { text: "ROWID", scope: "exprStart" },
  { text: "PRIOR", scope: "exprStart" },
  { text: "NVL", scope: "function" },
  { text: "NVL2", scope: "function" },
  { text: "DECODE", scope: "function" },
  { text: "TO_CHAR", scope: "function" },
  { text: "TO_DATE", scope: "function" },
  { text: "TO_NUMBER", scope: "function" },
  { text: "TRUNC", scope: "function" },
  { text: "SUBSTR", scope: "function" },
  { text: "INSTR", scope: "function" },
  { text: "LENGTH", scope: "function" },
  { text: "NUMBER", scope: "datatype" },
  { text: "VARCHAR2", scope: "datatype" },
  { text: "NVARCHAR2", scope: "datatype" },
  { text: "CLOB", scope: "datatype" },
  { text: "NCLOB", scope: "datatype" },
  { text: "BLOB", scope: "datatype" },
  { text: "RAW", scope: "datatype" }
];

/** SQL Server 关键字 */
const SQLSERVER_KEYWORDS: SqlKeyword[] = [
  { text: "MERGE", scope: "statement" },
  { text: "TOP", scope: "clause" },
  { text: "FETCH", scope: "clause" },
  { text: "ROWS", scope: "clause" },
  { text: "ONLY", scope: "clause" },
  { text: "OVER", scope: "clause" },
  { text: "PARTITION", scope: "clause" },
  { text: "GETDATE", scope: "function" },
  { text: "ISNULL", scope: "function" },
  { text: "DATEADD", scope: "function" },
  { text: "DATEDIFF", scope: "function" },
  { text: "CONVERT", scope: "function" },
  { text: "ROW_NUMBER", scope: "function" },
  { text: "RANK", scope: "function" },
  { text: "DENSE_RANK", scope: "function" },
  { text: "DATEPART", scope: "function" },
  { text: "CHARINDEX", scope: "function" },
  { text: "LEN", scope: "function" },
  { text: "STUFF", scope: "function" },
  { text: "IIF", scope: "function" },
  { text: "NVARCHAR", scope: "datatype" }
];

/** H2 关键字 */
const H2_KEYWORDS: SqlKeyword[] = [
  { text: "MERGE", scope: "statement" },
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "TOP", scope: "clause" },
  { text: "ROWNUM", scope: "exprStart" },
  { text: "SYSDATE", scope: "exprStart" },
  { text: "NOW", scope: "function" },
  { text: "IFNULL", scope: "function" },
  { text: "COALESCE", scope: "function" },
  { text: "GROUP_CONCAT", scope: "function" },
  { text: "DATEADD", scope: "function" },
  { text: "DATEDIFF", scope: "function" }
];

/** SQLite 关键字 */
const SQLITE_KEYWORDS: SqlKeyword[] = [
  { text: "PRAGMA", scope: "statement" },
  { text: "ATTACH", scope: "statement" },
  { text: "INSERT", scope: "statement" },
  { text: "REPLACE", scope: "statement" },
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "AUTOINCREMENT", scope: "clause" },
  { text: "GLOB", scope: "exprTail" },
  { text: "DATETIME", scope: "function" },
  { text: "STRFTIME", scope: "function" },
  { text: "JULIANDAY", scope: "function" },
  { text: "IFNULL", scope: "function" },
  { text: "IIF", scope: "function" },
  { text: "REPLACE", scope: "function" }
];

/** ClickHouse 关键字 */
const CLICKHOUSE_KEYWORDS: SqlKeyword[] = [
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "SETTINGS", scope: "clause" },
  { text: "PREWHERE", scope: "clause" },
  { text: "SAMPLE", scope: "clause" },
  { text: "FINAL", scope: "clause" },
  { text: "FORMAT", scope: "clause" },
  { text: "GLOBAL", scope: "clause" },
  { text: "ANY", scope: "clause" },
  { text: "TODATE", scope: "function" },
  { text: "TODATETIME", scope: "function" },
  { text: "NOW", scope: "function" },
  { text: "TODAY", scope: "function" },
  { text: "COUNTIF", scope: "function" },
  { text: "UNIQ", scope: "function" },
  { text: "GROUPARRAY", scope: "function" },
  { text: "TOSTRING", scope: "function" }
];

/** DB2 关键字 */
const DB2_KEYWORDS: SqlKeyword[] = [
  { text: "FETCH", scope: "clause" },
  { text: "ROWS", scope: "clause" },
  { text: "ONLY", scope: "clause" },
  { text: "VALUE", scope: "function" },
  { text: "COALESCE", scope: "function" },
  { text: "ROW_NUMBER", scope: "function" },
  { text: "CHAR", scope: "datatype" },
  { text: "DATE", scope: "datatype" },
  { text: "TIMESTAMP", scope: "datatype" }
];

/** DuckDB 关键字 */
const DUCKDB_KEYWORDS: SqlKeyword[] = [
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "QUALIFY", scope: "clause" },
  { text: "PIVOT", scope: "clause" },
  { text: "UNPIVOT", scope: "clause" },
  { text: "SAMPLE", scope: "clause" },
  { text: "DESCRIBE", scope: "statement" },
  { text: "SUMMARIZE", scope: "statement" },
  { text: "LIST", scope: "function" },
  { text: "STRUCT", scope: "function" },
  { text: "MAP", scope: "function" },
  { text: "DATE_TRUNC", scope: "function" },
  { text: "STRFTIME", scope: "function" }
];

/** TDengine 关键字 */
const TDENGINE_KEYWORDS: SqlKeyword[] = [
  { text: "LIMIT", scope: "clause" },
  { text: "OFFSET", scope: "clause" },
  { text: "SLIMIT", scope: "clause" },
  { text: "SOFFSET", scope: "clause" },
  { text: "INTERVAL", scope: "clause" },
  { text: "FILL", scope: "clause" },
  { text: "LAST", scope: "function" },
  { text: "FIRST", scope: "function" },
  { text: "LAST_ROW", scope: "function" },
  { text: "DIFF", scope: "function" },
  { text: "DERIVATIVE", scope: "function" },
  { text: "CUMULATIVE_SUM", scope: "function" },
  { text: "TWA", scope: "function" },
  { text: "SPREAD", scope: "function" },
  { text: "STDDEV", scope: "function" },
  { text: "TBNAME", scope: "exprStart" }
];

/** 方言族 → 方言特色关键字 */
const FAMILY_KEYWORDS: Record<string, SqlKeyword[]> = {
  MYSQL: MYSQL_KEYWORDS,
  POSTGRESQL: POSTGRES_KEYWORDS,
  ORACLE: ORACLE_KEYWORDS,
  SQLSERVER: SQLSERVER_KEYWORDS,
  H2: H2_KEYWORDS,
  SQLITE: SQLITE_KEYWORDS,
  CLICKHOUSE: CLICKHOUSE_KEYWORDS,
  DB2: DB2_KEYWORDS,
  DUCKDB: DUCKDB_KEYWORDS,
  TDENGINE: TDENGINE_KEYWORDS,
  GENERIC: []
};

/** 方言族 → 标识符定界符风格 */
const FAMILY_QUOTE_STYLE: Record<string, SqlQuoteStyle> = {
  MYSQL: "backtick",
  CLICKHOUSE: "backtick",
  TDENGINE: "backtick",
  SQLSERVER: "bracket"
};

/**
 * 投影别名可见性默认值（SQL 标准：别名只在 ORDER BY 可见）。
 * <p>各方言的实际支持面不同，由下方按族覆盖。</p>
 */
const DEFAULT_ALIAS_VISIBILITY: SqlAliasVisibility = {
  where: false,
  groupBy: false,
  having: false,
  orderBy: true
};

/** 方言族 → 投影别名可见性覆盖（未覆盖的项取默认值） */
const FAMILY_ALIAS_VISIBILITY: Record<string, Partial<SqlAliasVisibility>> = {
  // MySQL/MariaDB：GROUP BY、HAVING、ORDER BY 均可引用别名，WHERE 不可
  MYSQL: { groupBy: true, having: true },
  // PostgreSQL：GROUP BY 与 ORDER BY 可引用，HAVING、WHERE 不可
  POSTGRESQL: { groupBy: true },
  // Oracle：GROUP BY 与 ORDER BY 可引用，HAVING、WHERE 不可
  ORACLE: { groupBy: true },
  // SQL Server：只有 ORDER BY 可引用
  SQLSERVER: {},
  // H2：只有 ORDER BY 可引用
  H2: {},
  // SQLite：GROUP BY、HAVING、ORDER BY 均可引用
  SQLITE: { groupBy: true, having: true },
  // ClickHouse：GROUP BY、HAVING、ORDER BY 均可引用
  CLICKHOUSE: { groupBy: true, having: true },
  // DB2：只有 ORDER BY 可引用
  DB2: {},
  // DuckDB：支持侧向列别名，WHERE 起即可引用
  DUCKDB: { where: true, groupBy: true, having: true },
  // TDengine：GROUP BY、HAVING、ORDER BY 均可引用
  TDENGINE: { groupBy: true, having: true }
};

/** 方言族集合 */
const FAMILIES = Object.keys(FAMILY_KEYWORDS);

/** 方言缓存 */
const dialectCache = new Map<string, SqlDialect>();

/**
 * 归一化数据库类型：去空格/下划线/横线并转大写。
 *
 * @param dbType 数据库类型名（可空）
 * @returns 归一化结果
 */
export const normalizeDbType = (dbType?: string): string =>
  (dbType ?? "").toUpperCase().replace(/[\s_-]/g, "");

/**
 * 把数据库类型映射到方言族。
 *
 * @param dbType 数据库类型名（DatabaseEnum / DynamicDatabase 枚举名）
 * @returns 方言族标识（未知类型返回 GENERIC）
 */
export const resolveDialectFamily = (dbType?: string): string => {
  const db = normalizeDbType(dbType);
  if (!db) {
    return "GENERIC";
  }
  if (db.includes("MYSQL") || db === "MARIADB") {
    return "MYSQL";
  }
  if (db.includes("SQLSERVER") || db.startsWith("MSSQL")) {
    return "SQLSERVER";
  }
  if (db.includes("POSTGRES") || db.includes("PGSQL") || db.includes("KINGBASE") || db.includes("GAUSS")) {
    return "POSTGRESQL";
  }
  if (db.includes("ORACLE") || db.includes("DAMENG") || db === "DM") {
    return "ORACLE";
  }
  if (db.includes("CLICKHOUSE")) {
    return "CLICKHOUSE";
  }
  if (db.includes("TDENGINE") || db === "TSDB") {
    return "TDENGINE";
  }
  if (db.includes("DUCKDB")) {
    return "DUCKDB";
  }
  if (db.includes("SQLITE")) {
    return "SQLITE";
  }
  if (db.includes("DB2")) {
    return "DB2";
  }
  if (db === "H2") {
    return "H2";
  }
  return FAMILIES.includes(db) ? db : "GENERIC";
};

/** 按作用域分组 */
const groupByScope = (keywords: SqlKeyword[]): Record<SqlKeywordScope, string[]> => {
  const groups: Record<SqlKeywordScope, string[]> = {
    statement: [],
    clause: [],
    exprStart: [],
    exprTail: [],
    function: [],
    datatype: []
  };
  const seen = new Set<string>();
  keywords.forEach(keyword => {
    const key = `${keyword.scope}:${keyword.text}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    groups[keyword.scope].push(keyword.text);
  });
  return groups;
};

/**
 * 取指定数据库类型的方言配置（按方言族缓存）。
 *
 * @param dbType 数据库类型名（可空，空视为通用方言）
 * @returns 方言配置
 */
export const getSqlDialect = (dbType?: string): SqlDialect => {
  const family = resolveDialectFamily(dbType);
  const cached = dialectCache.get(family);
  if (cached) {
    return cached;
  }
  const keywords = [...COMMON_KEYWORDS, ...(FAMILY_KEYWORDS[family] ?? [])];
  const dialect: SqlDialect = {
    id: family,
    quoteStyle: FAMILY_QUOTE_STYLE[family] ?? "double",
    keywords,
    byScope: groupByScope(keywords),
    aliasVisibility: { ...DEFAULT_ALIAS_VISIBILITY, ...(FAMILY_ALIAS_VISIBILITY[family] ?? {}) }
  };
  dialectCache.set(family, dialect);
  return dialect;
};

/**
 * 判断关键字是否被指定方言支持（用于"方言不兼容"告警）。
 * <p>通用关键字与当前方言清单中的词一律视为支持；只有出现在别的方言特色清单中的词才判为不支持。</p>
 *
 * @param text 关键字文本
 * @param dialect 当前方言
 * @returns true 表示当前方言不支持该词
 */
export const isForeignKeyword = (text: string, dialect: SqlDialect): boolean => {
  const upper = text.toUpperCase();
  if (dialect.byScope.clause.includes(upper) ||
    dialect.byScope.statement.includes(upper) ||
    dialect.byScope.exprStart.includes(upper) ||
    dialect.byScope.exprTail.includes(upper) ||
    dialect.byScope.function.includes(upper) ||
    dialect.byScope.datatype.includes(upper) ||
    COMMON_KEYWORDS.some(item => item.text === upper)) {
    return false;
  }
  return FAMILIES.some(family => family !== dialect.id && (FAMILY_KEYWORDS[family] ?? []).some(item => item.text === upper));
};
