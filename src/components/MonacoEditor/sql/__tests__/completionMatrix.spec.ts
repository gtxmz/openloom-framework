/**
 * 生成式补全矩阵：脚本库 × 每个字符位置 × 多方言，逐点校验位置不变量。
 * <p>与手写用例互补：手写用例锁定具体场景，矩阵负责把"每个中途态"都跑一遍，
 * 一次收集全部违规而不是遇到第一个断言就中断。</p>
 */

import { describe, expect, it } from "vitest";
import { SqlCatalog } from "../catalog";
import { provideSqlCompletions } from "../completion";
import { getSqlDialect, type SqlDialect } from "../dialect";
import { lexSql, type SqlLexResult, type SqlToken } from "../lexer";
import type {
  SqlCatalogProvider,
  SqlServiceContext,
  SqlSuggestion,
  SqlTextModel,
  SqlTextPosition
} from "../types";

/** 表元数据 */
const TABLE_META = [
  { name: "sys_user", comment: "用户", tableType: "TABLE" },
  { name: "sys_dept", comment: "部门", tableType: "TABLE" },
  { name: "work_record", comment: "工单", tableType: "TABLE" },
  { name: "v_user", comment: "用户视图", tableType: "VIEW" }
];

/** 列元数据 */
const COLUMN_META: Record<string, { name: string; typeName: string }[]> = {
  sys_user: [
    { name: "id", typeName: "bigint" },
    { name: "username", typeName: "varchar" },
    { name: "dept_id", typeName: "bigint" },
    { name: "created_at", typeName: "datetime" }
  ],
  sys_dept: [
    { name: "id", typeName: "bigint" },
    { name: "name", typeName: "varchar" },
    { name: "parent_id", typeName: "bigint" }
  ],
  work_record: [
    { name: "id", typeName: "bigint" },
    { name: "title", typeName: "varchar" },
    { name: "owner_id", typeName: "bigint" }
  ],
  v_user: [
    { name: "id", typeName: "bigint" },
    { name: "username", typeName: "varchar" }
  ]
};

/** 外键元数据（用于关联条件推导不变量） */
const FOREIGN_KEY_META: Record<string, { name: string; column: string; refTable: string; refColumn: string }[]> = {
  sys_user: [{ name: "fk_user_dept", column: "dept_id", refTable: "sys_dept", refColumn: "id" }],
  work_record: [{ name: "fk_record_owner", column: "owner_id", refTable: "sys_user", refColumn: "id" }]
};

/** 元数据来源 */
const provider: SqlCatalogProvider = {
  namespaces: async () => [{ name: "openloom", catalog: "openloom", schema: null }],
  tables: async () => TABLE_META,
  columns: async table => COLUMN_META[table.name.toLowerCase()] ?? [],
  relations: async table => FOREIGN_KEY_META[table.name.toLowerCase()] ?? []
};

/** 跨位置共享的元数据目录（缓存只加载一次） */
const catalog = new SqlCatalog(provider);

/** 方言上下文 */
const MYSQL: SqlServiceContext = { dbType: "MYSQL", catalog: "openloom", schema: null };
const POSTGRESQL: SqlServiceContext = { dbType: "POSTGRESQL", catalog: "openloom", schema: "public" };
const ORACLE: SqlServiceContext = { dbType: "ORACLE", catalog: "openloom", schema: null };
const SQLSERVER: SqlServiceContext = { dbType: "SQLSERVER", catalog: "openloom", schema: "dbo" };

/** 表名清单（表达式位置不允许出现） */
const TABLE_NAMES = TABLE_META.map(table => table.name);

/** 子句引入关键字（括号内不允许出现） */
const CLAUSE_KEYWORDS = [
  "FROM",
  "WHERE",
  "JOIN",
  "LEFT",
  "RIGHT",
  "INNER",
  "OUTER",
  "FULL",
  "CROSS",
  "NATURAL",
  "GROUP",
  "ORDER",
  "HAVING",
  "UNION",
  "LIMIT",
  "ON",
  "USING"
];

/** 表达式子句（这些位置不能填表名） */
const EXPRESSION_CLAUSES = new Set(["select", "where", "on", "groupBy", "having", "orderBy", "set", "values"]);

/** 子句关键字到子句名的映射（只看最外层括号内的词） */
const KEYWORD_CLAUSE: Record<string, string> = {
  SELECT: "select",
  FROM: "from",
  JOIN: "join",
  ON: "on",
  WHERE: "where",
  GROUP: "groupBy",
  HAVING: "having",
  ORDER: "orderBy",
  LIMIT: "limit",
  UNION: "setop",
  SET: "set",
  VALUES: "values",
  INTO: "into",
  UPDATE: "update",
  DELETE: "delete",
  WITH: "with"
};

/** 表位置关键字（其后必须给表） */
const TABLE_INTRO = new Set(["from", "join", "update", "into"]);

/**
 * 构造最小编辑器模型。
 *
 * @param text 全文
 * @returns 模型
 */
const createModel = (text: string): SqlTextModel => {
  const lines = text.split("\n");
  return {
    getValue: () => text,
    getOffsetAt: position => {
      let offset = 0;
      for (let index = 0; index < position.lineNumber - 1; index++) {
        offset += (lines[index]?.length ?? 0) + 1;
      }
      return offset + position.column - 1;
    },
    getPositionAt: (offset: number): SqlTextPosition => {
      let remaining = Math.max(0, Math.min(offset, text.length));
      for (let index = 0; index < lines.length; index++) {
        if (remaining <= lines[index].length) {
          return { lineNumber: index + 1, column: remaining + 1 };
        }
        remaining -= lines[index].length + 1;
      }
      const last = lines.length;
      return { lineNumber: last, column: (lines[last - 1]?.length ?? 0) + 1 };
    },
    getWordUntilPosition: position => {
      const line = lines[position.lineNumber - 1] ?? "";
      const before = line.slice(0, position.column - 1);
      const word = /[\w$]*$/.exec(before)?.[0] ?? "";
      return { word, startColumn: position.column - word.length, endColumn: position.column };
    }
  };
};

/**
 * 计算光标前的括号深度（基于词法单元，注释与字面量已排除）。
 *
 * @param tokens 光标前的词法单元
 * @returns 深度
 */
const depthOf = (tokens: SqlToken[]): number => {
  let depth = 0;
  tokens.forEach(token => {
    if (token.kind === "punct" && token.value === "(") {
      depth++;
    } else if (token.kind === "punct" && token.value === ")") {
      depth = Math.max(0, depth - 1);
    }
  });
  return depth;
};

/**
 * 取光标所在的最外层子句（子查询括号内出现的子句关键字不计入）。
 *
 * @param tokens 光标前的词法单元
 * @returns 子句名；无法判定返回空串
 */
const clauseOf = (tokens: SqlToken[]): string => {
  let depth = 0;
  let clause = "";
  tokens.forEach(token => {
    if (token.kind === "punct" && token.value === "(") {
      depth++;
      return;
    }
    if (token.kind === "punct" && token.value === ")") {
      depth = Math.max(0, depth - 1);
      return;
    }
    if (depth === 0 && token.kind === "word") {
      const mapped = KEYWORD_CLAUSE[token.value.toUpperCase()];
      if (mapped) {
        clause = mapped;
      }
    }
  });
  return clause;
};

/** 补全选项 */
const OPTIONS = {
  quote: (name: string) => name,
  qualify: (name: string) => name
};

/**
 * 取指定位置的全部补全项。
 *
 * @param script 脚本全文
 * @param offset 光标偏移
 * @param context 方言上下文
 * @returns 补全项
 */
const completeAt = async (
  script: string,
  offset: number,
  context: SqlServiceContext
): Promise<SqlSuggestion[]> => {
  const model = createModel(script);
  const result = await provideSqlCompletions(model, model.getPositionAt(offset), {
    context,
    catalog,
    ...OPTIONS
  });
  return result.suggestions;
};

/** 手写脚本库：覆盖各类语句、子句、表达式与编辑器中途态 */
const HANDWRITTEN_SCRIPTS = [
  "",
  "SELECT ",
  "SELECT * FROM ",
  "SELECT * FROM sys_user",
  "SELECT * FROM sys_user t1",
  "SELECT * FROM sys_user t1 ",
  "SELECT * FROM sys_user\nt1 ",
  "SELECT * FROM sys_user\nw",
  "SELECT * FROM sys_user;",
  "SELECT * FROM sys_user; SELECT * FROM sys_dept",
  "SELECT * FROM sys_user WHERE ",
  "SELECT * FROM sys_user WHERE id > 1",
  "SELECT * FROM sys_user t1 LEFT ",
  "SELECT * FROM sys_user t1 LEFT JOIN ",
  "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON ",
  "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
  "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id\nw",
  "SELECT * FROM sys_user t1 GROUP ",
  "SELECT * FROM sys_user t1 GROUP BY ",
  "SELECT * FROM sys_user t1 ORDER ",
  "SELECT * FROM sys_user t1 ORDER BY id DESC ",
  "SELECT DISTINCT(id) FROM sys_user",
  "SELECT DISTINCT(id",
  "SELECT COUNT(DISTINCT t1.id) FROM sys_user t1",
  "SELECT COUNT(",
  "SELECT COUNT(*) ",
  "SELECT t1.id, t2.name FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
  "SELECT * FROM sys_user t1 INNER JOIN sys_dept t2 USING (id)",
  "SELECT * FROM sys_user t1 RIGHT JOIN sys_dept t2 ON t1.id = t2.id AND t2.id > 0",
  "SELECT * FROM sys_user t1 FULL OUTER JOIN sys_dept t2 ON t1.id = t2.id",
  "SELECT * FROM sys_user t1 CROSS JOIN sys_dept t2",
  "SELECT * FROM sys_user t1 NATURAL JOIN sys_dept t2",
  "SELECT * FROM sys_user t1, sys_dept t2 WHERE t1.id = t2.id",
  "SELECT * FROM (SELECT id FROM sys_user) x",
  "SELECT * FROM (",
  "SELECT * FROM sys_user WHERE EXISTS (SELECT 1 FROM sys_dept d WHERE d.id = sys_user.dept_id)",
  "SELECT * FROM sys_user WHERE id IN (SELECT id FROM sys_dept)",
  "SELECT * FROM sys_user WHERE id IN (",
  "WITH cte AS (SELECT id FROM sys_user) SELECT * FROM cte",
  "WITH cte AS (",
  "WITH a AS (SELECT 1 AS x), b AS (SELECT 2 AS y) SELECT * FROM a JOIN b ON a.x = b.y",
  "SELECT id FROM sys_user UNION ",
  "SELECT id FROM sys_user UNION SELECT id FROM sys_dept",
  "SELECT id FROM sys_user UNION ALL SELECT id FROM sys_dept",
  "SELECT ROW_NUMBER() OVER (PARTITION BY dept_id ORDER BY id) AS rn FROM sys_user",
  "SELECT CASE WHEN id > 0 THEN 'a' ELSE 'b' END AS flag FROM sys_user",
  "SELECT IFNULL(username, '') FROM sys_user",
  "SELECT * FROM sys_user GROUP BY dept_id HAVING COUNT(*) > 1 ORDER BY dept_id DESC LIMIT 10 OFFSET 5",
  "SELECT * FROM sys_user LIMIT 100",
  "UPDATE sys_user SET username = 'a', dept_id = 1 WHERE id = 2",
  "UPDATE sys_user SET ",
  "UPDATE sys_user t1 JOIN sys_dept t2 ON t1.dept_id = t2.id SET t1.username = t2.name",
  "DELETE FROM sys_user WHERE id = 1",
  "INSERT INTO sys_dept (id, name) VALUES (1, 'a')",
  "INSERT INTO sys_dept (id, name) SELECT id, name FROM sys_user",
  "CREATE VIEW v_test AS SELECT id FROM sys_user",
  "TRUNCATE TABLE sys_user",
  "SELECT * FROM `openloom`.`sys_user` t1",
  "SELECT * FROM `openloom`.`sys_user`\nw",
  'SELECT * FROM "openloom"."sys_user"',
  "SELECT * FROM sys_user -- 行注释 id",
  "SELECT * FROM sys_user /* 块注释 id */ WHERE id = 1",
  "SELECT * FROM sys_user # MySQL 注释",
  "SELECT 'SELECT id' AS txt FROM sys_user",
  "SELECT * FROM sys_user WHERE username = 'a' AND dept_id = 1",
  "SELECT (SELECT MAX(id) FROM sys_dept) AS m FROM sys_user",
  "SELECT * FROM sys_user WHERE id BETWEEN 1 AND 10",
  "SELECT * FROM sys_user WHERE username IS NULL",
  "SELECT * FROM sys_user WHERE username IS NOT NULL",
  "SELECT * FROM sys_user WHERE NOT id = 1",
  "select * from Sys_User T1 where T1.Id > 1",
  "SELECT * FROM sys_user T1 WHERE T1.Username LIKE 'a%'",
  "SELECT * FROM sys_user u JOIN sys_dept d ON ",
  "SELECT * FROM sys_user u JOIN sys_dept d ON u.dept_id = d.id",
  "SELECT * FROM sys_user u JOIN sys_dept d ON u.",
  "SELECT * FROM work_record w JOIN sys_user u ON ",
  "SELECT * FROM sys_user u JOIN sys_dept d",
  "SELECT * FROM sys_user u CROSS JOIN sys_dept d",
  "sel",
  "SELECT * FROM sys_user u\nlj",
  "SELECT dept_id, username, COUNT(*) FROM sys_user GROUP BY dept_id",
  // 缺陷回归：星号投影后输入关键字、正在输入的词恰是关键字、括号闭合后输入后继子句
  "SELECT * f",
  "SELECT * fr",
  "SELECT t.* f",
  "SELECT id, * in",
  "SELECT id, * into",
  "SELECT COUNT(*) f",
  "INSERT INTO sys_dept (id) value",
  "INSERT INTO sys_dept (id) valu",
  "UPDATE sys_user s",
  "UPDATE sys_user set ",
  "SELECT username FROM sys_user",
  "SELECT use",
  "SELECT DISTINCT(i",
  "SELECT * FROM sys_user u LEFT JOIN sys_dept d ON u.dept_id = d.id w",
  "SELECT * FROM sys_user u WHERE u.id > 1 o",
  "SELECT * FROM sys_user u GROUP BY u.id h"
];

/** 选择列表组合 */
const SELECT_LISTS = [
  "*",
  "t1.id",
  "t1.id, t2.name",
  "DISTINCT(t1.id)",
  "COUNT(*)",
  "CASE WHEN t1.id > 0 THEN 1 ELSE 0 END",
  "t1.*",
  "COUNT(DISTINCT t1.id)",
  "IFNULL(t1.username, '')",
  "t1.id AS uid, t2.name AS dept"
];
/** FROM 组合 */
const FROM_PARTS = [
  "sys_user t1",
  "sys_user AS t1",
  "sys_user t1, sys_dept t2",
  "`openloom`.`sys_user` t1",
  "sys_user",
  "work_record t1"
];
/** JOIN 组合 */
const JOINS = [
  "",
  "LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
  "INNER JOIN sys_dept t2 USING (id)",
  "RIGHT JOIN sys_dept t2 ON t1.id = t2.id AND t2.id > 0",
  "CROSS JOIN sys_dept t2",
  "LEFT JOIN work_record t3 ON t1.id = t3.owner_id"
];
/** 收尾子句组合 */
const TAILS = [
  "",
  "GROUP BY t1.id",
  "ORDER BY t1.id DESC",
  "LIMIT 10 OFFSET 5",
  "GROUP BY t1.id HAVING COUNT(*) > 1 ORDER BY t1.id LIMIT 10",
  "ORDER BY t1.id DESC LIMIT 10"
];
/** WHERE 条件组合 */
const WHERE_PARTS = [
  "WHERE t1.id > 1",
  "WHERE t1.username LIKE 'a%' AND t1.dept_id IS NOT NULL",
  "WHERE t1.id IN (SELECT id FROM sys_dept)"
];
/** 集合运算关键字 */
const SET_OPS = ["UNION", "UNION ALL", "INTERSECT", "EXCEPT"];

/**
 * 生成全部脚本（手写 + 笛卡尔组合：选择列表 × FROM × JOIN × 收尾子句 × WHERE）。
 *
 * @returns 脚本列表
 */
const buildScripts = (): string[] => {
  const scripts = [...HANDWRITTEN_SCRIPTS];
  SELECT_LISTS.forEach(list => {
    FROM_PARTS.forEach(from => {
      JOINS.forEach(join => {
        TAILS.forEach(tail => {
          scripts.push(`SELECT ${list} FROM ${from} ${join} ${tail}`.replace(/\s+/g, " ").trim());
        });
      });
      WHERE_PARTS.forEach(where => {
        scripts.push(`SELECT ${list} FROM ${from} ${where}`.replace(/\s+/g, " ").trim());
        scripts.push(`SELECT ${list} FROM ${from} ${where} ORDER BY 1`.replace(/\s+/g, " ").trim());
      });
    });
  });
  // 集合运算：每个选择列表 × FROM × 运算符
  SELECT_LISTS.slice(0, 4).forEach(list => {
    FROM_PARTS.forEach(from => {
      SET_OPS.forEach(setOp => {
        scripts.push(`SELECT ${list} FROM ${from} ${setOp} SELECT ${list} FROM sys_dept t2`);
      });
    });
  });
  // 写操作与 CTE
  const updates = [
    "UPDATE sys_user SET username = 'a'",
    "UPDATE sys_user SET username = 'a', dept_id = 1 WHERE id = 2",
    "UPDATE sys_user t1 JOIN sys_dept t2 ON t1.dept_id = t2.id SET t1.username = t2.name"
  ];
  const inserts = [
    "INSERT INTO sys_dept (id, name) VALUES (1, 'a')",
    "INSERT INTO sys_dept (id, name) VALUES (1, 'a'), (2, 'b')",
    "INSERT INTO sys_dept (id, name) SELECT id, name FROM sys_user"
  ];
  const deletes = ["DELETE FROM sys_user WHERE id = 1", "DELETE FROM sys_user"];
  const ctes = [
    "WITH cte AS (SELECT id FROM sys_user) SELECT * FROM cte",
    "WITH cte AS (SELECT id, username FROM sys_user WHERE id > 1) SELECT * FROM cte c JOIN sys_dept d ON c.id = d.id",
    "WITH a AS (SELECT 1 AS x), b AS (SELECT 2 AS y) SELECT * FROM a JOIN b ON a.x = b.y"
  ];
  scripts.push(...updates, ...inserts, ...deletes, ...ctes);
  // 小写形态：关键字与标识符全小写，覆盖大小写不敏感匹配与别名解析
  const lower = scripts.filter(script => /[A-Z]/.test(script) && script.length <= 140).map(script => script.toLowerCase());
  return [...scripts, ...lower];
};

/**
 * 关键字键入上下文：base 为光标前已写出的语句，keywords 为该位置必须还能写出的后继关键字。
 * <p>这张表是业务口径的兜底断言，不依赖 clauseFlow 的实现，防止"两处一起漏"。</p>
 */
const KEYWORD_CONTEXTS: { base: string; keywords: string[] }[] = [
  { base: "SELECT *", keywords: ["FROM"] },
  { base: "SELECT id, *", keywords: ["FROM", "UNION", "INTO"] },
  { base: "SELECT t1.*", keywords: ["FROM"] },
  { base: "SELECT COUNT(*)", keywords: ["FROM"] },
  {
    base: "SELECT id FROM sys_user",
    keywords: ["JOIN", "LEFT", "RIGHT", "INNER", "FULL", "CROSS", "NATURAL", "WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "UNION"]
  },
  { base: "SELECT id FROM sys_user t1 LEFT", keywords: ["JOIN", "OUTER"] },
  { base: "SELECT id FROM sys_user t1 LEFT JOIN sys_dept t2", keywords: ["ON", "USING"] },
  {
    base: "SELECT id FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
    keywords: ["JOIN", "LEFT", "WHERE", "GROUP", "ORDER", "LIMIT"]
  },
  { base: "SELECT id FROM sys_user WHERE id > 1", keywords: ["GROUP", "HAVING", "ORDER", "LIMIT", "UNION"] },
  { base: "SELECT id FROM sys_user GROUP BY id", keywords: ["HAVING", "ORDER", "LIMIT"] },
  { base: "SELECT id FROM sys_user ORDER BY id", keywords: ["LIMIT"] },
  { base: "UPDATE sys_user", keywords: ["SET"] },
  { base: "INSERT INTO sys_dept (id)", keywords: ["VALUES", "SELECT"] }
];

/** 关键字与 base 之间的分隔形态 */
const SEPARATORS = [" ", "\n", "\t", "  "];

/**
 * 生成关键字键入探针：每种方言 × 每个上下文 × 每个后继关键字 × 每个前缀长度 × 每种分隔形态。
 * <p>完整写出关键字会切换子句，故只取 1..len-1 的前缀；方言未收录的词直接跳过。</p>
 *
 * @returns 探针列表
 */
const buildKeywordProbes = (): { script: string; keyword: string; context: SqlServiceContext }[] => {
  const probes: { script: string; keyword: string; context: SqlServiceContext }[] = [];
  [MYSQL, POSTGRESQL, ORACLE, SQLSERVER].forEach(context => {
    const dialect: SqlDialect = getSqlDialect(context.dbType);
    const available = new Set([
      ...dialect.byScope.statement,
      ...dialect.byScope.clause,
      ...dialect.byScope.exprStart,
      ...dialect.byScope.exprTail
    ]);
    KEYWORD_CONTEXTS.forEach(({ base, keywords }) => {
      keywords.forEach(keyword => {
        if (!available.has(keyword)) {
          return;
        }
        for (let length = 1; length < keyword.length; length++) {
          SEPARATORS.forEach(separator => {
            probes.push({ script: `${base}${separator}${keyword.slice(0, length).toLowerCase()}`, keyword, context });
          });
        }
      });
    });
  });
  return probes;
};

/** 全量关键字探针 */
const KEYWORD_PROBES = buildKeywordProbes();

/**
 * 别名候选探针：表达式位置输入别名首字母，必须给出作用域内的表别名。
 * <p>光标可落在语句中间（FROM 写在列之后），这条不变量与"关键字必须可写"同等重要。</p>
 */
const ALIAS_PROBES: { script: string; offset: number; aliases: string[] }[] = [
  { script: "SELECT t FROM sys_user t1", offset: "SELECT t".length, aliases: ["t1"] },
  {
    script: "SELECT t FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
    offset: "SELECT t".length,
    aliases: ["t1", "t2"]
  },
  {
    script: "SELECT t1.id, t FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id",
    offset: "SELECT t1.id, t".length,
    aliases: ["t1", "t2"]
  },
  {
    script: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id WHERE t",
    offset: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id WHERE t".length,
    aliases: ["t1", "t2"]
  },
  {
    script: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id ORDER BY t",
    offset: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id ORDER BY t".length,
    aliases: ["t1", "t2"]
  },
  {
    script: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id GROUP BY t",
    offset: "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.dept_id = t2.id GROUP BY t".length,
    aliases: ["t1", "t2"]
  },
  {
    script: "SELECT  FROM work_record w JOIN sys_user u ON w.owner_id = u.id",
    offset: "SELECT ".length,
    aliases: ["w", "u"]
  }
];

/** 全量脚本（MySQL） */
const ALL_SCRIPTS = buildScripts();

/** 多方言代表脚本 */
const DIALECT_SCRIPTS = [
  "SELECT * FROM sys_user t1 LEFT JOIN sys_dept t2 ON t1.id = t2.id",
  "SELECT * FROM sys_user WHERE id IN (1, 2)",
  "SELECT * FROM sys_user\nw",
  "WITH cte AS (SELECT id FROM sys_user) SELECT * FROM cte",
  "SELECT id FROM sys_user UNION SELECT id FROM sys_dept",
  "INSERT INTO sys_dept (id, name) VALUES (1, 'a')",
  "UPDATE sys_user SET username = 'a' WHERE id = 1",
  "DELETE FROM sys_user WHERE id = 1",
  "SELECT * FROM [openloom].[sys_user]",
  "SELECT COUNT(DISTINCT id) FROM sys_user"
];

/**
 * 判断光标是否位于已闭合字面量内（闭合字面量内不给候选）。
 *
 * @param script 脚本全文
 * @param lexed 词法结果
 * @param offset 光标偏移
 * @returns 是否命中
 */
const inClosedLiteral = (script: string, lexed: SqlLexResult, offset: number): boolean =>
  lexed.stringRanges.some(range => {
    if (offset <= range.start || offset >= range.end) {
      return false;
    }
    const raw = script.slice(range.start, range.end);
    const opener = raw[0] ?? "";
    const closer = opener === "[" ? "]" : opener;
    return raw.length > 1 && raw.endsWith(closer);
  });

/**
 * 校验单个光标位置的补全结果，把违规写入收集器。
 *
 * @param script 脚本全文
 * @param offset 光标偏移
 * @param context 方言上下文
 * @param lexed 词法结果
 * @param suggestions 补全项
 * @param violations 违规收集器
 */
const checkPosition = (
  script: string,
  offset: number,
  context: SqlServiceContext,
  lexed: SqlLexResult,
  suggestions: SqlSuggestion[],
  violations: string[]
): void => {
  const where = `[${context.dbType}] ${JSON.stringify(script).slice(0, 60)}@${offset} 前文=${JSON.stringify(
    script.slice(Math.max(0, offset - 10), offset)
  )}`;
  const push = (message: string) => {
    if (violations.length < 300) {
      violations.push(`${where} → ${message}`);
    }
  };

  // 注释内不给候选
  if (lexed.commentRanges.some(range => offset > range.start && offset < range.end)) {
    if (suggestions.length) {
      push(`注释内仍有 ${suggestions.length} 个候选`);
    }
    return;
  }
  // 已闭合字面量内不给候选
  if (inClosedLiteral(script, lexed, offset)) {
    if (suggestions.length) {
      push(`已闭合字面量内仍有 ${suggestions.length} 个候选`);
    }
    return;
  }

  const tokensBefore = lexed.tokens.filter(token => token.kind !== "eof" && token.end <= offset);
  const depth = depthOf(tokensBefore);
  const clause = clauseOf(tokensBefore);
  const last = tokensBefore[tokensBefore.length - 1];
  const prefix = /[\w$]*$/.exec(script.slice(0, offset))?.[0] ?? "";
  const labels = suggestions.map(item => item.label);

  // 括号内不接子句关键字
  if (depth > 0) {
    CLAUSE_KEYWORDS.forEach(keyword => {
      if (labels.includes(keyword)) {
        push(`括号内出现子句关键字 ${keyword}`);
      }
    });
  }
  // WHERE 条件里不能接 JOIN
  if (depth === 0 && clause === "where") {
    ["JOIN", "LEFT", "RIGHT", "INNER", "FULL", "CROSS", "NATURAL"].forEach(keyword => {
      if (labels.includes(keyword)) {
        push(`WHERE 内出现连接关键字 ${keyword}`);
      }
    });
  }
  // 表达式位置不给表名
  if (depth === 0 && EXPRESSION_CLAUSES.has(clause)) {
    TABLE_NAMES.forEach(name => {
      if (labels.includes(name)) {
        push(`表达式位置出现表名 ${name}`);
      }
    });
  }
  // 表位置必须给表（光标正贴着该关键字末尾时视为仍在输入该关键字，有前缀过滤，不校验）
  if (
    !prefix &&
    depth === 0 &&
    last?.kind === "word" &&
    TABLE_INTRO.has(last.value.toLowerCase()) &&
    !TABLE_NAMES.some(name => labels.includes(name))
  ) {
    push("表位置没有给出表候选");
  }
  // 语句起始必须给 SELECT
  if (!prefix && (!last || (last.kind === "punct" && last.value === ";"))) {
    if (!labels.includes("SELECT")) {
      push("语句起始没有给出 SELECT");
    }
  }
  // 前缀严格命中
  if (prefix) {
    labels.forEach(label => {
      if (!label.toLowerCase().startsWith(prefix.toLowerCase())) {
        push(`前缀 ${prefix} 命中无关候选 ${label}`);
      }
    });
  }
  // 候选自身完整性
  suggestions.forEach(item => {
    if (!item.label) {
      push("出现空 label");
    }
    if (!item.sortText) {
      push(`候选 ${item.label} 缺少 sortText`);
    } else if (!/^-?\d+_\d+_/.test(item.sortText)) {
      push(`候选 ${item.label} 的 sortText 格式非法：${item.sortText}`);
    }
    // 片段必须带 InsertAsSnippet 规则，否则占位符会被原样插入
    if (item.kind === 15 && item.insertTextRules !== 4) {
      push(`片段 ${item.label} 缺少 InsertAsSnippet 规则`);
    }
    // 外键关联条件只能出现在 ON 条件或 JOIN 表引用之后
    if (item.label.includes(" = ")) {
      if (!/^[\w$]+(\.[\w$]+)? = [\w$]+(\.[\w$]+)?$/.test(item.label)) {
        push(`关联候选格式非法：${item.label}`);
      }
      if (clause !== "on" && clause !== "join") {
        push(`关联候选出现在 ${clause || "未知"} 子句：${item.label}`);
      }
    }
  });
  // label 不重复
  const seen = new Set<string>();
  labels.forEach(label => {
    if (seen.has(label)) {
      push(`候选 ${label} 重复`);
    }
    seen.add(label);
  });
};

describe("SQL 补全生成式矩阵", () => {
  it("脚本库×每个字符位置×多方言，逐点校验位置不变量", async () => {
    const violations: string[] = [];
    let positions = 0;
    let suggestionCount = 0;

    /** 跑一个脚本的全部光标位置 */
    const runScript = async (script: string, context: SqlServiceContext) => {
      const dialect: SqlDialect = getSqlDialect(context.dbType);
      const lexed = lexSql(script, dialect.quoteStyle === "bracket");
      for (let offset = 0; offset <= script.length; offset++) {
        positions++;
        const suggestions = await completeAt(script, offset, context);
        suggestionCount += suggestions.length;
        checkPosition(script, offset, context, lexed, suggestions, violations);
      }
    };

    for (const script of ALL_SCRIPTS) {
      await runScript(script, MYSQL);
    }
    for (const context of [POSTGRESQL, ORACLE, SQLSERVER]) {
      for (const script of DIALECT_SCRIPTS) {
        await runScript(script, context);
      }
    }

    // 关键字逐字键入：业务上必须能写出的后继关键字，在每个前缀长度上都要被命中
    const keywordViolations: string[] = [];
    let keywordProbes = 0;
    for (const probe of KEYWORD_PROBES) {
      keywordProbes++;
      const suggestions = await completeAt(probe.script, probe.script.length, probe.context);
      suggestionCount += suggestions.length;
      const labels = suggestions.map(item => item.label);
      if (!labels.includes(probe.keyword) && keywordViolations.length < 100) {
        keywordViolations.push(
          `${JSON.stringify(probe.script)} → 缺少后继关键字 ${probe.keyword}（实际候选：${labels.slice(0, 12).join(",") || "空"}）`
        );
      }
    }

    // 别名候选：表达式位置输入别名首字母，作用域内的表别名必须出现
    const aliasViolations: string[] = [];
    let aliasProbes = 0;
    for (const probe of ALIAS_PROBES) {
      aliasProbes++;
      const suggestions = await completeAt(probe.script, probe.offset, MYSQL);
      suggestionCount += suggestions.length;
      const labels = suggestions.map(item => item.label);
      probe.aliases.forEach(alias => {
        if (!labels.includes(alias) && aliasViolations.length < 100) {
          aliasViolations.push(
            `${JSON.stringify(probe.script)}@${probe.offset} → 缺少别名 ${alias}（实际候选：${labels.slice(0, 12).join(",") || "空"}）`
          );
        }
      });
    }

    console.log(
      `[补全矩阵] 脚本 ${ALL_SCRIPTS.length + DIALECT_SCRIPTS.length * 3} 条，光标位置 ${positions} 个，` +
        `关键字探针 ${keywordProbes} 个，别名探针 ${aliasProbes} 个，候选 ${suggestionCount} 个，` +
        `违规 ${violations.length + keywordViolations.length + aliasViolations.length} 条`
    );

    // 规模下限：防止后续删脚本导致覆盖悄悄退化
    expect(ALL_SCRIPTS.length).toBeGreaterThanOrEqual(5000);
    expect(positions).toBeGreaterThan(300000);
    expect(keywordProbes).toBeGreaterThanOrEqual(2000);
    expect(aliasProbes).toBeGreaterThanOrEqual(5);
    expect(suggestionCount).toBeGreaterThan(3000000);
    expect(violations.slice(0, 30)).toEqual([]);
    expect(keywordViolations.slice(0, 30)).toEqual([]);
    expect(aliasViolations.slice(0, 30)).toEqual([]);
  }, 180000);
});
