/**
 * SQL 诊断：语法问题、语义问题（未知表/列、别名、方言兼容）与执行错误回填定位。
 * <p>诊断以"不打扰"为原则：光标正在输入的位置不报未闭合，元数据不可用时不报未知对象，
 * 关键字同名与查询别名不计入未知列，避免把正常写法标成错误。</p>
 */

import type { SqlClause, SqlExpr, SqlRelation, SqlStatement } from "./ast";
import { bindStatement, resolveQualifier, type QueryScope } from "./binder";
import type { SqlCatalog } from "./catalog";
import { getSqlDialect, isForeignKeyword, type SqlAliasVisibility, type SqlDialect } from "./dialect";
import { scanSqlStatements } from "./statementScanner";
import { parseSqlStatement } from "./parser";
import type { SqlDiagnostic, SqlServiceContext, SqlTextPosition } from "./types";

/** 诊断选项 */
export interface SqlDiagnosticsOptions {
  /** 服务上下文 */
  context: SqlServiceContext;
  /** 元数据目录 */
  catalog: SqlCatalog;
  /** 光标在脚本中的偏移：位于光标处的未完成语法不报错 */
  cursorOffset?: number;
}

/** 执行错误定位结果（行列从 1 开始，区间右开） */
export interface SqlErrorLocation {
  /** 起始行号 */
  startLineNumber: number;
  /** 起始列号 */
  startColumn: number;
  /** 结束行号 */
  endLineNumber: number;
  /** 结束列号 */
  endColumn: number;
}

/** 单语句超过该长度时跳过语义校验（解析与元数据开销过大的兜底） */
const SEMANTIC_LIMIT = 5000;

/** 参与列校验的子句 */
const COLUMN_CLAUSES = new Set<SqlClause["clause"]>([
  "select",
  "where",
  "on",
  "having",
  "groupBy",
  "orderBy",
  "set",
  "values",
  "insertColumns"
]);

/** 可以引用 SELECT 投影别名的子句（具体是否允许由方言决定） */
const ALIAS_VISIBLE_CLAUSES = new Set<SqlClause["clause"]>(["where", "groupBy", "having", "orderBy"]);

/**
 * 计算文本偏移对应的行列（从 1 开始）。
 *
 * @param text 全文
 * @param offset 偏移
 * @returns 行列
 */
const positionAt = (text: string, offset: number): SqlTextPosition => {
  const limit = Math.max(0, Math.min(offset, text.length));
  let lineNumber = 1;
  let lineStart = 0;
  for (let index = 0; index < limit; index++) {
    if (text[index] === "\n") {
      lineNumber += 1;
      lineStart = index + 1;
    }
  }
  return { lineNumber, column: limit - lineStart + 1 };
};

/**
 * 把脚本区间转成诊断项。
 *
 * @param text 全文
 * @param start 起始偏移
 * @param end 结束偏移
 * @param message 消息
 * @param severity 级别
 * @param code 规则编码
 * @returns 诊断项
 */
const toDiagnostic = (
  text: string,
  start: number,
  end: number,
  message: string,
  severity: "error" | "warning",
  code: string
): SqlDiagnostic => {
  const safeStart = Math.max(0, Math.min(start, text.length));
  const safeEnd = Math.max(safeStart + 1, Math.min(end, text.length));
  const from = positionAt(text, safeStart);
  const to = positionAt(text, safeEnd);
  return {
    severity,
    message,
    startLineNumber: from.lineNumber,
    startColumn: from.column,
    endLineNumber: to.lineNumber,
    endColumn: to.column,
    code
  };
};

/**
 * 计算两个词的编辑距离（用于"是不是想输入 xxx"）。
 *
 * @param left 词 A
 * @param right 词 B
 * @returns 编辑距离
 */
const editDistance = (left: string, right: string): number => {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix: number[] = new Array(rows * cols);
  for (let row = 0; row < rows; row++) {
    matrix[row * cols] = row;
  }
  for (let col = 0; col < cols; col++) {
    matrix[col] = col;
  }
  for (let row = 1; row < rows; row++) {
    for (let col = 1; col < cols; col++) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1;
      matrix[row * cols + col] = Math.min(
        matrix[(row - 1) * cols + col] + 1,
        matrix[row * cols + col - 1] + 1,
        matrix[(row - 1) * cols + col - 1] + cost
      );
    }
  }
  return matrix[rows * cols - 1];
};

/**
 * 在候选集中找最接近的名字。
 *
 * @param name 输入名
 * @param candidates 候选名
 * @returns 建议名；无明显接近项返回 null
 */
const closestName = (name: string, candidates: string[]): string | null => {
  let best: string | null = null;
  let bestDistance = 3;
  candidates.forEach(candidate => {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  });
  return best;
};

/**
 * 遍历表达式树。
 *
 * @param expr 根表达式
 * @param visit 访问器
 */
const walkExpr = (expr: SqlExpr, visit: (expr: SqlExpr) => void): void => {
  visit(expr);
  expr.children.forEach(child => walkExpr(child, visit));
};

/**
 * 判断名称是否为变量（SQL Server 的 @name / @@name）：变量不是表也不是列，不参与未知对象校验。
 *
 * @param name 名称
 * @returns 是否变量
 */
const isVariable = (name: string | undefined): boolean => !!name && name.startsWith("@");

/**
 * 转义正则元字符（别名/列名可能含 $ 等符号）。
 *
 * @param value 原文
 * @returns 转义后的文本
 */
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 判断某个 JOIN 表引用是否由 CROSS/NATURAL 引入（这两类连接本来就不写 ON）。
 *
 * @param text 语句文本
 * @param relationStart 表引用起始偏移
 * @returns 是否 CROSS/NATURAL 连接
 */
const isCrossOrNaturalJoin = (text: string, relationStart: number): boolean => {
  const before = text.slice(0, relationStart).toLowerCase();
  const joinIndex = before.lastIndexOf("join");
  if (joinIndex < 0) {
    return false;
  }
  const segment = before.slice(Math.max(0, joinIndex - 24), joinIndex);
  return /\b(cross|natural)\b/.test(segment);
};

/**
 * 判断名称是否为当前方言的关键字/函数名（这类名称可能被解析成列引用，不能判为未知列）。
 *
 * @param name 名称
 * @param dialect 方言
 * @returns 是否为已知词
 */
const isKnownWord = (name: string, dialect: SqlDialect): boolean => {
  const upper = name.toUpperCase();
  return (
    dialect.byScope.statement.includes(upper) ||
    dialect.byScope.clause.includes(upper) ||
    dialect.byScope.exprStart.includes(upper) ||
    dialect.byScope.exprTail.includes(upper) ||
    dialect.byScope.function.includes(upper) ||
    dialect.byScope.datatype.includes(upper)
  );
};

/**
 * 收集指定 UNION 分段的 SELECT 输出别名（GROUP BY / HAVING / ORDER BY 可能允许引用）。
 *
 * @param statement 语句
 * @param part 分段序号
 * @returns 别名集合（小写）
 */
const collectSelectAliases = (statement: SqlStatement, part: number): Set<string> => {
  const aliases = new Set<string>();
  statement.clauses
    .filter(clause => clause.clause === "select" && clause.part === part)
    .forEach(clause => {
      clause.items.forEach(item => {
        if (item.alias) {
          aliases.add(item.alias.toLowerCase());
        }
      });
    });
  return aliases;
};

/**
 * 校验单条语句的语义问题。
 *
 * @param statement 语句
 * @param context 服务上下文
 * @param catalog 元数据目录
 * @param dialect 方言
 * @param text 全文
 * @param cursorOffset 光标偏移（全文）
 * @returns 诊断项
 */
const checkSemantics = async (
  statement: SqlStatement,
  context: SqlServiceContext,
  catalog: SqlCatalog,
  dialect: SqlDialect,
  text: string,
  cursorOffset?: number
): Promise<SqlDiagnostic[]> => {
  const diagnostics: SqlDiagnostic[] = [];
  const base = statement.base;
  const statementEnd = base + statement.text.length;
  // 光标落在语句末尾之后的空白区时，仍视为在语句末端（输入过程中很常见）
  const trailing =
    cursorOffset !== undefined && cursorOffset >= statementEnd
      ? (text.slice(statementEnd).match(/^\s*/)?.[0].length ?? 0)
      : 0;
  // 光标所在区间视为"正在写"，不报语义错误：中间态名称会大量误报
  const cursorLocal =
    cursorOffset !== undefined && cursorOffset >= base && cursorOffset <= statementEnd + trailing
      ? Math.min(cursorOffset - base, statement.text.length)
      : -1;
  const add = (start: number, end: number, message: string, severity: "error" | "warning", code: string) => {
    if (cursorLocal >= start && cursorLocal <= end) {
      return;
    }
    diagnostics.push(toDiagnostic(text, base + start, base + end, message, severity, code));
  };
  if (statement.kind === "ddl" || statement.kind === "other") {
    return diagnostics;
  }
  if (statement.text.length > SEMANTIC_LIMIT) {
    return diagnostics;
  }

  // 作用域按 UNION 分段缓存，避免重复请求元数据
  const scopes = new Map<number, QueryScope>();
  const scopeOf = async (part: number): Promise<QueryScope> => {
    const cached = scopes.get(part);
    if (cached) {
      return cached;
    }
    const scope = await bindStatement(statement, part, context, catalog);
    scopes.set(part, scope);
    return scope;
  };

  // 别名重复与未使用
  const relations = statement.clauses
    .filter(clause => clause.clause === "from")
    .flatMap(clause => clause.relations);
  const aliasSeen = new Map<string, SqlRelation>();
  relations.forEach(relation => {
    const alias = (relation.alias ?? "").toLowerCase();
    if (!alias) {
      return;
    }
    const existing = aliasSeen.get(alias);
    if (existing) {
      const range = relation.aliasRange ?? { start: relation.start, end: relation.end };
      add(range.start, range.end, `别名 "${relation.alias}" 重复定义`, "error", "duplicate-alias");
    } else {
      aliasSeen.set(alias, relation);
    }
  });

  // 未使用的别名：显式起了别名却全语句没有 alias. 引用；
  // 带未限定 * 的查询不判断（用户可能有意取整表列，报了反而误导）
  const hasUnqualifiedStar = statement.clauses.some(
    clause => clause.clause === "select" && clause.items.some(item => item.kind === "star" && !item.qualifier)
  );
  if (!hasUnqualifiedStar) {
    relations.forEach(relation => {
      if (relation.usage !== "from" || relation.subquery || !relation.name || !relation.alias) {
        return;
      }
      if (isVariable(relation.name)) {
        return;
      }
      if (relation.alias.toLowerCase() === relation.name.toLowerCase()) {
        return;
      }
      const pattern = new RegExp(`(^|[^\\w$])${escapeRegExp(relation.alias)}\\.`, "i");
      if (pattern.test(statement.text)) {
        return;
      }
      const range = relation.aliasRange ?? { start: relation.start, end: relation.end };
      add(range.start, range.end, `别名 "${relation.alias}" 已定义但未使用`, "warning", "unused-alias");
    });
  }

  // JOIN 缺少连接条件：语句里没有任何 ON/USING 时才报，避免多表连接场景误判
  if (!/\b(on|using)\b/i.test(statement.text)) {
    relations
      .filter(relation => relation.usage === "join" && !isCrossOrNaturalJoin(statement.text, relation.start))
      .forEach(relation => {
        add(
          relation.start,
          relation.end,
          "JOIN 缺少 ON/USING 连接条件（交叉连接请显式写 CROSS JOIN）",
          "warning",
          "join-without-condition"
        );
      });
  }

  // GROUP BY 缺列：只检查 SELECT 里的"纯列"输出，函数与表达式保守跳过
  const selectClause = statement.clauses.find(clause => clause.clause === "select");
  const groupClause = statement.clauses.find(clause => clause.clause === "groupBy");
  if (selectClause && groupClause && groupClause.items.length) {
    const hasStar = selectClause.items.some(item => item.kind === "star");
    if (!hasStar) {
      const grouped = new Set<string>();
      groupClause.items.forEach(root => {
        walkExpr(root, expr => {
          if (expr.kind === "column" && expr.name) {
            grouped.add(expr.name.toLowerCase());
          }
        });
      });
      selectClause.items.forEach(item => {
        if (item.kind !== "column" || !item.name) {
          return;
        }
        if (isVariable(item.name)) {
          return;
        }
        if (grouped.has(item.name.toLowerCase())) {
          return;
        }
        // 按投影别名分组（SELECT a AS x ... GROUP BY x）同样算已分组
        if (item.alias && grouped.has(item.alias.toLowerCase())) {
          return;
        }
        add(
          item.start,
          item.end,
          `列 "${item.name}" 未出现在 GROUP BY 中（开启 ONLY_FULL_GROUP_BY 时会报错）`,
          "warning",
          "group-by-missing-column"
        );
      });
    }
  }

  // 未知表
  const tables = await catalog.loadTables();
  if (tables) {
    const names = tables.map(table => table.name);
    const lowerNames = names.map(name => name.toLowerCase());
    relations.forEach(relation => {
      if (!relation.name || relation.subquery) {
        return;
      }
      // 表变量（DECLARE @t TABLE ...）不是库里的表
      if (isVariable(relation.name)) {
        return;
      }
      // 显式指定了其它库/模式时，当前表清单不适用
      const explicitOtherNamespace =
        (relation.schema && context.schema && relation.schema.toLowerCase() !== context.schema.toLowerCase()) ||
        (relation.catalog && context.catalog && relation.catalog.toLowerCase() !== context.catalog.toLowerCase());
      if (explicitOtherNamespace) {
        return;
      }
      if (lowerNames.includes(relation.name.toLowerCase())) {
        return;
      }
      const suggestion = closestName(relation.name, names);
      const message = suggestion
        ? `表或视图 "${relation.name}" 不存在，是否想输入 "${suggestion}"？`
        : `表或视图 "${relation.name}" 不存在`;
      add(relation.start, relation.end, message, "error", "unknown-table");
    });
  }

  const selectAliases = new Map<number, Set<string>>();
  const aliasesOf = (part: number): Set<string> => {
    let cached = selectAliases.get(part);
    if (!cached) {
      cached = collectSelectAliases(statement, part);
      selectAliases.set(part, cached);
    }
    return cached;
  };
  const reported = new Set<string>();

  for (const clause of statement.clauses) {
    if (!COLUMN_CLAUSES.has(clause.clause)) {
      continue;
    }
    const scope = await scopeOf(clause.part);
    // 隐式作用域（语句还没写 FROM）只服务补全：此时校验列会大面积误报
    if (!scope.relations.length || scope.implicit) {
      continue;
    }
    const insertTarget = clause.clause === "insertColumns" ? scope.relations[0] : null;

    clause.items.forEach(root => {
      walkExpr(root, expr => {
        // 别名限定符不存在（u.xxx 中的 u 未定义）
        const qualifier = expr.qualifier;
        if (qualifier && (expr.kind === "column" || expr.kind === "star")) {
          const relation = resolveQualifier(scope, qualifier);
          if (!relation) {
            const key = `alias|${qualifier}`;
            if (!reported.has(key)) {
              reported.add(key);
              add(expr.start, expr.end, `表别名 "${qualifier}" 未在 FROM/JOIN 中定义`, "error", "unknown-alias");
            }
          }
          return;
        }
        if (expr.kind !== "column" || !expr.name) {
          return;
        }
        const name = expr.name;
        // 变量（@x / @@rowcount）不是列
        if (isVariable(name)) {
          return;
        }
        const lower = name.toLowerCase();
        if (isKnownWord(name, dialect) && !insertTarget) {
          return;
        }

        // INSERT 列清单：只校验目标表
        if (insertTarget) {
          if (
            !isVariable(insertTarget.name) &&
            insertTarget.columns &&
            !insertTarget.columns.some(column => column.name.toLowerCase() === lower)
          ) {
            const key = `insert-column|${lower}`;
            if (!reported.has(key)) {
              reported.add(key);
              const suggestion = closestName(name, insertTarget.columns.map(column => column.name));
              add(
                expr.start,
                expr.end,
                suggestion
                  ? `目标表不存在列 "${name}"，是否想输入 "${suggestion}"？`
                  : `目标表不存在列 "${name}"`,
                "error",
                "unknown-column"
              );
            }
          }
          return;
        }

        // 无 FROM 的语句（如 SELECT 1 + 1）不校验列
        if (!scope.columnsComplete || !scope.columns.length) {
          return;
        }
        // 投影别名在 GROUP BY / HAVING / ORDER BY（以及部分方言的 WHERE）可见
        if (
          ALIAS_VISIBLE_CLAUSES.has(clause.clause) &&
          dialect.aliasVisibility[clause.clause as keyof SqlAliasVisibility] &&
          aliasesOf(clause.part).has(lower)
        ) {
          return;
        }
        if (scope.ambiguousColumns.has(lower)) {
          const key = `ambiguous|${lower}`;
          if (!reported.has(key)) {
            reported.add(key);
            add(
              expr.start,
              expr.end,
              `列 "${name}" 在多表中存在，请加表别名限定`,
              "warning",
              "ambiguous-column"
            );
          }
          return;
        }
        if (scope.columns.some(column => column.name.toLowerCase() === lower)) {
          return;
        }
        const key = `column|${lower}`;
        if (reported.has(key)) {
          return;
        }
        reported.add(key);
        const suggestion = closestName(name, scope.columns.map(column => column.name));
        add(
          expr.start,
          expr.end,
          suggestion ? `列 "${name}" 不存在，是否想输入 "${suggestion}"？` : `列 "${name}" 不存在`,
          "error",
          "unknown-column"
        );
      });
    });

    // 函数名在当前方言不受支持（如 MySQL 的 IF() 用在 PostgreSQL）
    clause.items.forEach(root => {
      walkExpr(root, expr => {
        if (expr.kind !== "function" || !expr.name) {
          return;
        }
        if (!isForeignKeyword(expr.name, dialect)) {
          return;
        }
        const key = `foreign|${expr.name.toLowerCase()}`;
        if (reported.has(key)) {
          return;
        }
        reported.add(key);
        add(
          expr.start,
          expr.end,
          `函数 "${expr.name}" 可能不被当前数据库（${dialect.id}）支持`,
          "warning",
          "foreign-function"
        );
      });
    });
  }

  // 光标正在编辑的 token 不报语义错误：单字符/中间态名称大量误报
  return diagnostics;
};

/**
 * 校验整段脚本，产出全部诊断。
 *
 * @param text 脚本全文
 * @param options 诊断选项
 * @returns 诊断列表
 */
export const provideSqlDiagnostics = async (
  text: string,
  options: SqlDiagnosticsOptions
): Promise<SqlDiagnostic[]> => {
  if (!text.trim()) {
    return [];
  }
  const dialect = getSqlDialect(options.context.dbType);
  const diagnostics: SqlDiagnostic[] = [];
  const unique = new Set<string>();
  const push = (item: SqlDiagnostic) => {
    const key = `${item.code}|${item.startLineNumber}|${item.startColumn}|${item.message}`;
    if (unique.has(key)) {
      return;
    }
    unique.add(key);
    diagnostics.push(item);
  };

  const statements = scanSqlStatements(text);
  for (const range of statements) {
    const parsed = parseSqlStatement(range.text, dialect, range.start);
    const statement = parsed.statement;

    // 语法问题：光标处未完成的部分不报；光标停在语句末尾之后的空白区时同样视为"仍在写"
    const statementEnd = range.end;
    const trailing =
      options.cursorOffset !== undefined && options.cursorOffset >= statementEnd
        ? (text.slice(statementEnd).match(/^\s*/)?.[0].length ?? 0)
        : 0;
    statement.issues.forEach(issue => {
      const start = range.start + issue.start;
      const end = range.start + issue.end;
      const cursorAtIssue =
        options.cursorOffset !== undefined &&
        ((options.cursorOffset >= start && options.cursorOffset <= end) ||
          (issue.code.startsWith("unclosed") &&
            trailing > 0 &&
            options.cursorOffset >= statementEnd &&
            options.cursorOffset <= statementEnd + trailing));
      if (cursorAtIssue) {
        return;
      }
      push(toDiagnostic(text, start, end, issue.message, issue.severity, issue.code));
    });

    // 语义问题
    const semantic = await checkSemantics(
      statement,
      options.context,
      options.catalog,
      dialect,
      text,
      options.cursorOffset
    );
    semantic.forEach(push);
  }
  return diagnostics;
};

/** 执行错误中"对象不存在/不存在列"的消息模式（按方言族优先匹配） */
const ERROR_PATTERNS: { dialect: string; kind: "column" | "table"; pattern: RegExp }[] = [
  { dialect: "MYSQL", kind: "column", pattern: /Unknown column '([^']+)'/i },
  { dialect: "MYSQL", kind: "table", pattern: /Table '([^']+)' doesn't exist/i },
  { dialect: "POSTGRESQL", kind: "column", pattern: /column "([^"]+)" does not exist/i },
  { dialect: "POSTGRESQL", kind: "table", pattern: /relation "([^"]+)" does not exist/i },
  { dialect: "ORACLE", kind: "column", pattern: /ORA-00904[^\n]*?"([^"]+)"/i },
  { dialect: "ORACLE", kind: "table", pattern: /ORA-00942[^\n]*?([\w$#]+\.[\w$#]+)/i },
  { dialect: "SQLSERVER", kind: "column", pattern: /Invalid column name '([^']+)'/i },
  { dialect: "SQLSERVER", kind: "table", pattern: /Invalid object name '([^']+)'/i },
  { dialect: "DB2", kind: "column", pattern: /"([^"]+)" is not valid in the context/i },
  { dialect: "SQLITE", kind: "column", pattern: /no such column: ([\w.]+)/i },
  { dialect: "SQLITE", kind: "table", pattern: /no such table: ([\w.]+)/i }
];

/** 通用兜底：消息中被引号包起来的标识符 */
const GENERIC_PATTERN = /['"`\[]([A-Za-z_][\w$#.]*)['"`\]]/;

/**
 * 从执行错误消息中提取出错的标识符。
 *
 * @param message 错误消息
 * @param dbType 数据库类型
 * @returns 标识符与类型；无法识别返回 null
 */
const pickErrorIdentifier = (message: string, dbType?: string): { name: string; kind: "column" | "table" } | null => {
  const family = getSqlDialect(dbType).id;
  const ordered = [
    ...ERROR_PATTERNS.filter(item => item.dialect === family),
    ...ERROR_PATTERNS.filter(item => item.dialect !== family)
  ];
  for (const item of ordered) {
    const matched = item.pattern.exec(message);
    if (matched?.[1]) {
      return { name: matched[1], kind: item.kind };
    }
  }
  const generic = GENERIC_PATTERN.exec(message);
  return generic?.[1] ? { name: generic[1], kind: "column" } : null;
};

/**
 * 把执行期错误定位到脚本中的具体标识符。
 * <p>执行错误通常只带消息不带位置：这里按错误消息里的对象名回查脚本，
 * 命中后返回该标识符的行列，未命中返回 null（调用方改为整段提示）。</p>
 *
 * @param text 脚本全文
 * @param message 执行错误消息
 * @param dbType 数据库类型
 * @returns 定位结果；无法定位返回 null
 */
export const locateSqlError = (text: string, message: string, dbType?: string): SqlErrorLocation | null => {
  if (!text || !message) {
    return null;
  }
  const picked = pickErrorIdentifier(message, dbType);
  if (!picked) {
    return null;
  }
  // 限定名（schema.table）按最后一段匹配，与脚本里写的引用形态无关
  const segments = picked.name.split(".");
  const target = segments[segments.length - 1].replace(/^["`[\]]+|["`[\]]+$/g, "");
  if (!target) {
    return null;
  }
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const identifier = new RegExp(`(^|[^\\w$])(${escaped})([^\\w$]|$)`, "i");
  const matched = identifier.exec(text);
  if (!matched) {
    return null;
  }
  const start = matched.index + matched[1].length;
  const location = toDiagnostic(text, start, start + target.length, message, "error", "runtime");
  return {
    startLineNumber: location.startLineNumber,
    startColumn: location.startColumn,
    endLineNumber: location.endLineNumber,
    endColumn: location.endColumn
  };
};
