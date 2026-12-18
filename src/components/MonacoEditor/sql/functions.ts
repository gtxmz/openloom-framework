/**
 * 内置函数签名表：补全时按签名插入参数占位，悬停时展示签名与说明。
 * <p>表只承载"写法提示"，不参与语义校验：表里没有的函数仍然照常补全，
 * 只是插入一个通用的 expr 占位，悬停也不给说明。</p>
 */

/** 函数签名定义 */
export interface SqlFunctionDef {
  /** 函数名（大写） */
  name: string;
  /** 参数名（按顺序；空数组表示无参） */
  params: string[];
  /** 说明（悬停展示） */
  doc: string;
  /** 自定义插入片段（覆盖按参数生成的默认片段） */
  snippet?: string;
  /** 是否带括号（伪列类函数不带，默认带） */
  parens?: boolean;
}

/** 内置函数签名表（同名函数跨方言共用一份签名） */
const SQL_FUNCTIONS: SqlFunctionDef[] = [
  // ---- 通用聚合 ----
  { name: "COUNT", params: ["expr"], doc: "统计行数；COUNT(*) 统计全部行，COUNT(expr) 忽略 NULL" },
  { name: "SUM", params: ["expr"], doc: "求和，忽略 NULL" },
  { name: "AVG", params: ["expr"], doc: "求平均值，忽略 NULL" },
  { name: "MAX", params: ["expr"], doc: "取最大值" },
  { name: "MIN", params: ["expr"], doc: "取最小值" },

  // ---- MySQL ----
  { name: "IF", params: ["cond", "then_value", "else_value"], doc: "条件表达式：cond 为真返回 then_value，否则返回 else_value" },
  { name: "IFNULL", params: ["expr", "alt_value"], doc: "expr 为 NULL 时返回 alt_value" },
  { name: "NOW", params: [], doc: "当前日期时间" },
  { name: "CURDATE", params: [], doc: "当前日期" },
  { name: "DATE_FORMAT", params: ["date", "format"], doc: "按格式串格式化日期，如 %Y-%m-%d" },
  { name: "GROUP_CONCAT", params: ["expr"], doc: "把分组内的值拼成一个字符串，可配合 SEPARATOR" },
  { name: "CONCAT", params: ["str1", "str2"], doc: "拼接字符串，任一参数为 NULL 时结果为 NULL" },
  { name: "SUBSTRING", params: ["str", "start", "len"], doc: "截取子串，起始位置从 1 开始" },
  { name: "DATE_ADD", params: ["date", "interval_expr"], doc: "日期加偏移，如 DATE_ADD(d, INTERVAL 1 DAY)" },
  { name: "DATE_SUB", params: ["date", "interval_expr"], doc: "日期减偏移，如 DATE_SUB(d, INTERVAL 1 DAY)" },
  { name: "DATEDIFF", params: ["date1", "date2"], doc: "两个日期相差的天数" },
  { name: "STR_TO_DATE", params: ["str", "format"], doc: "按格式串把字符串解析成日期" },
  { name: "CONVERT", params: ["expr", "type"], doc: "类型转换，如 CONVERT(x, CHAR)" },
  { name: "FIND_IN_SET", params: ["str", "str_list"], doc: "返回 str 在逗号分隔列表中的位置（从 1 开始，未找到为 0）" },
  { name: "JSON_EXTRACT", params: ["json_doc", "path"], doc: "按路径从 JSON 中取值，如 '$.a.b'" },
  { name: "LAST_INSERT_ID", params: [], doc: "最近一次自增插入产生的 ID" },
  { name: "REPLACE", params: ["str", "from_str", "to_str"], doc: "把 str 中的 from_str 全部替换为 to_str" },
  { name: "TRIM", params: ["str"], doc: "去掉首尾空格" },
  { name: "LENGTH", params: ["str"], doc: "字符串字节长度" },
  { name: "ROUND", params: ["num", "digits"], doc: "四舍五入到指定小数位" },

  // ---- PostgreSQL ----
  { name: "COALESCE", params: ["value", "fallback"], doc: "返回第一个非 NULL 的参数" },
  { name: "DATE_TRUNC", params: ["unit", "ts"], doc: "把时间戳截断到指定精度，如 'day'、'month'" },
  { name: "TO_CHAR", params: ["value", "format"], doc: "按格式串把日期/数值转成字符串" },
  { name: "TO_DATE", params: ["str", "format"], doc: "按格式串把字符串解析成日期" },
  { name: "EXTRACT", params: ["field", "source"], doc: "从日期/时间里取字段，如 EXTRACT(YEAR FROM ts)" },
  { name: "UPPER", params: ["str"], doc: "转大写" },
  { name: "LOWER", params: ["str"], doc: "转小写" },
  { name: "STRING_AGG", params: ["expr", "separator"], doc: "把分组内的值按分隔符拼接成字符串" },
  { name: "ARRAY_AGG", params: ["expr"], doc: "把分组内的值聚合成数组" },
  { name: "NULLIF", params: ["value1", "value2"], doc: "两值相等时返回 NULL，否则返回 first" },
  { name: "GREATEST", params: ["value1", "value2"], doc: "取参数中的最大值" },
  { name: "LEAST", params: ["value1", "value2"], doc: "取参数中的最小值" },

  // ---- Oracle ----
  { name: "NVL", params: ["expr", "alt_value"], doc: "expr 为 NULL 时返回 alt_value" },
  { name: "NVL2", params: ["expr", "not_null_value", "null_value"], doc: "expr 非 NULL 返回 not_null_value，否则返回 null_value" },
  { name: "DECODE", params: ["expr", "search", "result", "default"], doc: "等值匹配：expr 等于 search 时返回 result，可多组配对，都不匹配返回 default" },
  { name: "TO_NUMBER", params: ["str", "format"], doc: "按格式串把字符串转成数值" },
  { name: "TRUNC", params: ["num", "digits"], doc: "截断数值到指定小数位（不四舍五入）" },
  { name: "SUBSTR", params: ["str", "start", "len"], doc: "截取子串，起始位置从 1 开始" },
  { name: "INSTR", params: ["str", "substr", "start"], doc: "返回子串在字符串中的位置（从 1 开始，未找到为 0）" },

  // ---- SQL Server ----
  { name: "GETDATE", params: [], doc: "当前日期时间" },
  { name: "ISNULL", params: ["expr", "alt_value"], doc: "expr 为 NULL 时返回 alt_value" },
  { name: "DATEADD", params: ["unit", "num", "date"], doc: "日期加偏移，如 DATEADD(day, 1, d)" },
  { name: "ROW_NUMBER", params: [], snippet: "ROW_NUMBER() OVER (${1:PARTITION BY expr ORDER BY expr})", doc: "窗口函数：为结果集分配连续行号" },
  { name: "RANK", params: [], snippet: "RANK() OVER (${1:ORDER BY expr})", doc: "窗口函数：并列同名次，之后跳号" },
  { name: "DENSE_RANK", params: [], snippet: "DENSE_RANK() OVER (${1:ORDER BY expr})", doc: "窗口函数：并列同名次，之后不跳号" },
  { name: "DATEPART", params: ["unit", "date"], doc: "取日期的指定部分，如 DATEPART(year, d)" },
  { name: "CHARINDEX", params: ["substr", "str"], doc: "返回子串位置（从 1 开始，未找到为 0）" },
  { name: "LEN", params: ["str"], doc: "字符串长度（不含尾部空格）" },
  { name: "STUFF", params: ["str", "start", "len", "replace_str"], doc: "从 start 起删除 len 个字符并插入 replace_str" },
  { name: "IIF", params: ["cond", "true_value", "false_value"], doc: "条件表达式：cond 为真返回 true_value，否则返回 false_value" },

  // ---- H2 / SQLite ----
  { name: "DATETIME", params: ["expr"], doc: "按给定值/时间偏移得到日期时间" },
  { name: "STRFTIME", params: ["format", "time"], doc: "按格式串格式化时间，如 %Y-%m-%d" },
  { name: "JULIANDAY", params: ["expr"], doc: "把日期时间转成儒略日数值" },

  // ---- ClickHouse ----
  { name: "TODATE", params: ["expr"], doc: "转成日期" },
  { name: "TODATETIME", params: ["expr"], doc: "转成日期时间" },
  { name: "TODAY", params: [], doc: "今天（日期）" },
  { name: "COUNTIF", params: ["cond"], doc: "统计满足条件的行数" },
  { name: "UNIQ", params: ["expr"], doc: "去重计数（近似）" },
  { name: "GROUPARRAY", params: ["expr"], doc: "把分组内的值聚合成数组" },
  { name: "TOSTRING", params: ["expr"], doc: "转成字符串" },

  // ---- DB2 ----
  { name: "VALUE", params: ["expr", "alt_value"], doc: "expr 为 NULL 时返回 alt_value" },

  // ---- DuckDB ----
  { name: "LIST", params: ["expr"], doc: "把分组内的值聚合成列表" },
  { name: "STRUCT", params: ["expr"], doc: "构造结构体，如 STRUCT_PACK 的简写" },
  { name: "MAP", params: ["keys", "values"], doc: "构造映射" },

  // ---- TDengine ----
  { name: "LAST", params: ["expr"], doc: "取时间窗口内最后一个值" },
  { name: "FIRST", params: ["expr"], doc: "取时间窗口内第一个值" },
  { name: "LAST_ROW", params: [], doc: "取最近一行" },
  { name: "DIFF", params: ["expr"], doc: "相邻行差值" },
  { name: "DERIVATIVE", params: ["expr"], doc: "按时间间隔求变化率" },
  { name: "CUMULATIVE_SUM", params: ["expr"], doc: "累加求和" },
  { name: "TWA", params: ["expr"], doc: "时间加权平均" },
  { name: "SPREAD", params: ["expr"], doc: "最大值与最小值之差" },
  { name: "STDDEV", params: ["expr"], doc: "标准差" }
];

/** 函数名（大写）→ 签名定义 */
const FUNCTION_INDEX = new Map(SQL_FUNCTIONS.map(def => [def.name.toUpperCase(), def]));

/** 方言未收录时的兜底片段 */
const FALLBACK_SNIPPET = "${1:expr}";

/**
 * 按名称查函数签名（大小写不敏感）。
 *
 * @param name 函数名
 * @returns 签名定义；没收录返回 undefined
 */
export const findSqlFunction = (name: string): SqlFunctionDef | undefined =>
  FUNCTION_INDEX.get(name.toUpperCase());

/**
 * 生成签名文本（如 COUNT(expr)、NOW()）。
 *
 * @param def 签名定义
 * @returns 签名文本
 */
export const sqlFunctionSignature = (def: SqlFunctionDef): string => {
  if (def.parens === false) {
    return def.name;
  }
  return `${def.name}(${def.params.join(", ")})`;
};

/**
 * 生成补全插入片段（monaco snippet 语法）。
 *
 * @param def 签名定义
 * @returns 插入片段
 */
export const sqlFunctionSnippet = (def: SqlFunctionDef): string => {
  if (def.snippet) {
    return def.snippet;
  }
  if (def.parens === false) {
    return def.name;
  }
  if (!def.params.length) {
    return `${def.name}()`;
  }
  const args = def.params.map((param, index) => `\${${index + 1}:${param}}`).join(", ");
  return `${def.name}(${args})`;
};

/**
 * 生成未收录函数的插入片段（只给一个通用参数占位）。
 *
 * @param name 函数名
 * @returns 插入片段
 */
export const fallbackSqlFunctionSnippet = (name: string): string => `${name}(${FALLBACK_SNIPPET})`;

/**
 * 生成悬停展示的 Markdown：签名代码块 + 说明。
 *
 * @param def 签名定义
 * @returns Markdown 文本
 */
export const sqlFunctionHover = (def: SqlFunctionDef): string =>
  ["```sql", sqlFunctionSignature(def), "```", "", def.doc].join("\n");
