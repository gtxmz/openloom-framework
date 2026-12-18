/**
 * SQL 补全服务：由语法树定位光标插入点，再按作用域生成候选。
 * <p>候选优先级：列 &lt; 函数 &lt; 表 &lt; 关键字（sortText 分组），并对已输入前缀做前缀优先过滤，
 * 避免大写关键字挤占列表、子词模糊匹配混入无关项。</p>
 */

import type { SqlClause, SqlClauseKind, SqlExpr, SqlStatement } from "./ast";
import type { SqlDialect } from "./dialect";
import { getSqlDialect } from "./dialect";
import { inRanges, lexSql, type SqlToken } from "./lexer";
import { parseSqlStatement, type SqlParseResult } from "./parser";
import { bindStatement, resolveQualifier, type QueryScope } from "./binder";
import { clauseSuccessorKeywords, keywordContinuations } from "./clauseFlow";
import { sqlSnippets, type SqlSnippetScope } from "./snippets";
import { fallbackSqlFunctionSnippet, findSqlFunction, sqlFunctionSignature, sqlFunctionSnippet } from "./functions";
import type { SqlCatalog } from "./catalog";
import { statementAtOffset } from "./statementScanner";
import type {
  SqlColumnMeta,
  SqlCompletionResult,
  SqlServiceContext,
  SqlSuggestion,
  SqlTextModel,
  SqlTextPosition
} from "./types";

/** monaco CompletionItemKind 数值（不依赖 monaco 命名空间） */
const KIND = {
  /** 函数 */
  FUNCTION: 1,
  /** 字段 */
  FIELD: 3,
  /** 变量（表别名） */
  VARIABLE: 4,
  /** 结构（表） */
  STRUCT: 6,
  /** 接口（视图） */
  INTERFACE: 7,
  /** 片段 */
  SNIPPET: 15,
  /** 关键字 */
  KEYWORD: 17
};

/** monaco CompletionItemInsertTextRule.InsertAsSnippet */
const INSERT_AS_SNIPPET = 4;

/** 频次排序的最大加权档位 */
const RANK_BOOST_LIMIT = 5;

/** 排序键的总档位（sortText 中的频次桶按 档位-加权 从 0 到 9 递增） */
const SORT_BUCKETS = 9;

/** 紧邻表位置的关键字（其后应给表/视图） */
const TABLE_POSITION_WORDS = new Set(["from", "join", "update", "into", "table", "describe", "desc", "truncate"]);

/** 表达式终结符：其后的位置属于"表达式中间" */
const EXPRESSION_TERMINATORS = new Set([")"]);

/** 结构对象（列/表）单类候选上限：避免超宽表把列表撑爆，关键字与函数不受影响 */
const MAX_STRUCTURE_ITEMS = 100;

/** 表候选上限（表清单通常远多于列；已按输入片段过滤后再截断） */
const MAX_TABLE_ITEMS = 500;

/** 可以引用 SELECT 投影别名的子句 */
const ALIAS_VISIBLE_CLAUSES = new Set<SqlClauseKind>(["where", "groupBy", "having", "orderBy"]);

/**
 * 归一化表名：取最后一段并去掉引号，用于跨元数据源比对。
 *
 * @param name 表名（可带库/模式与引号）
 * @returns 归一化后的表名（小写）
 */
const normalizeTableName = (name: string): string =>
  (name.split(".").pop() ?? name).replace(/^["`[\]]+|["`[\]]+$/g, "").toLowerCase();

/** 站点类型 */
type SiteKind = "statementStart" | "tableRef" | "exprStart" | "exprTail" | "clauseKeyword" | "keywordContinuation" | "alias";

/** 补全插入点 */
interface CompletionSite {
  /** 站点类型 */
  kind: SiteKind;
  /** 光标所在子句类型 */
  clause: SqlClauseKind | null;
  /** UNION 分段序号 */
  part: number;
  /** 已输入的限定符链（如 u. / schema.table.） */
  qualifierChain: string[];
  /** 已输入前缀（不含限定符） */
  prefix: string;
  /** 前缀是否为标识符引号内文本 */
  quotedPrefix: boolean;
  /** 光标处的括号深度（大于 0 表示位于括号内，不能接子句关键字） */
  parenDepth: number;
  /** 光标是否位于最后一个 JOIN 表引用之后（此时下一步才该写 ON/USING 或连接条件） */
  joinConditionSite: boolean;
  /** 正在书写多词关键字时可接的后续词（如 LEFT 之后的 OUTER/JOIN） */
  continuation?: string[];
}

/** 补全选项 */
export interface SqlCompletionOptions {
  /** 服务上下文 */
  context: SqlServiceContext;
  /** 元数据目录 */
  catalog: SqlCatalog;
  /** 标识符引用函数 */
  quote: (name: string) => string;
  /** 表限定名函数（表位置插入时使用） */
  qualify?: (name: string) => string;
  /**
   * 使用频次排序：返回值越大越靠前（0 表示无记录）。
   * <p>调用方按连接维度统计历史使用次数，内核只消费分值不做存储。</p>
   */
  rank?: (kind: "table" | "column", label: string) => number;
  /**
   * 关键字插入大小写（默认 upper）。
   * <p>只影响关键字与函数名候选的插入文本；标识符始终按元数据原样插入，
   * 改动标识符大小写会改变对象引用语义。</p>
   */
  keywordCase?: "upper" | "lower";
}

/** 解析缓存（键：方言 + 语句文本） */
const parseCache = new Map<string, SqlParseResult>();
/** 解析缓存上限 */
const PARSE_CACHE_LIMIT = 30;

/**
 * 带缓存的语句解析。
 *
 * @param text 语句文本
 * @param dialect 方言
 * @param base 语句在脚本中的起始偏移
 * @returns 解析结果
 */
const parseCached = (text: string, dialect: SqlDialect, base: number): SqlParseResult => {
  const key = `${dialect.id}\u0000${base}\u0000${text}`;
  const cached = parseCache.get(key);
  if (cached) {
    return cached;
  }
  const parsed = parseSqlStatement(text, dialect, base);
  if (parseCache.size >= PARSE_CACHE_LIMIT) {
    const firstKey = parseCache.keys().next().value;
    if (firstKey !== undefined) {
      parseCache.delete(firstKey);
    }
  }
  parseCache.set(key, parsed);
  return parsed;
};

/**
 * 清空解析缓存（切换连接或需要强制刷新时调用）。
 */
export const clearSqlParseCache = (): void => {
  parseCache.clear();
};

/**
 * 取光标前的有效词法单元（不含 eof）。
 *
 * @param tokens 词法单元
 * @param offset 光标偏移（语句内）
 * @returns 光标前的单元列表
 */
const tokensBefore = (tokens: SqlToken[], offset: number): SqlToken[] =>
  tokens.filter(token => token.kind !== "eof" && token.end <= offset);

/**
 * 判断词法单元是否位于光标处且可视为"正在输入"：word/quoted 且结束位置紧邻光标。
 *
 * @param token 词法单元
 * @param offset 光标偏移
 * @returns 是否为输入中的词
 */
const isEditingToken = (token: SqlToken | undefined, offset: number): boolean =>
  !!token && (token.kind === "word" || token.kind === "quoted") && token.end >= offset;

/**
 * 计算光标处的括号深度（只看光标前的单元）。
 *
 * @param before 光标前的单元
 * @returns 深度（不小于 0）
 */
const parenDepth = (before: SqlToken[]): number => {
  let depth = 0;
  before.forEach(token => {
    if (token.kind === "punct" && token.value === "(") {
      depth++;
    } else if (token.kind === "punct" && token.value === ")") {
      depth = Math.max(0, depth - 1);
    }
  });
  return depth;
};

/**
 * 收集限定符链：光标前形如 a. / a.b. 的段。
 *
 * @param before 光标前的单元
 * @returns 限定符段列表与"是否以点结尾"
 */
const collectQualifierChain = (before: SqlToken[]): { segments: string[]; endsWithDot: boolean } => {
  const endsWithDot = before.length > 0 && before[before.length - 1].kind === "punct" && before[before.length - 1].value === ".";
  if (!endsWithDot) {
    return { segments: [], endsWithDot: false };
  }
  const segments: string[] = [];
  let index = before.length - 2;
  while (index >= 0) {
    const token = before[index];
    if (token.kind !== "word" && token.kind !== "quoted") {
      break;
    }
    segments.unshift(token.value);
    const dot = before[index - 1];
    if (dot && dot.kind === "punct" && dot.value === ".") {
      index -= 2;
      continue;
    }
    break;
  }
  return { segments, endsWithDot: true };
};

/**
 * 找到光标所在子句（同分段内取覆盖光标的最后一个）。
 *
 * @param statement 语句
 * @param offset 光标偏移（语句内）
 * @returns 命中的子句
 */
const findClauseAt = (statement: SqlStatement, offset: number): SqlClause | null => {
  let hit: SqlClause | null = null;
  statement.clauses.forEach(clause => {
    if (offset >= clause.start && offset <= clause.end) {
      hit = clause;
    }
  });
  if (hit) {
    return hit;
  }
  // 光标位于子句之间的空白：取光标前最近的一个子句
  statement.clauses.forEach(clause => {
    if (clause.end <= offset) {
      hit = clause;
    }
  });
  return hit;
};

/**
 * 判断光标是否位于表引用位置（紧跟 FROM/JOIN/UPDATE/INTO/TABLE 等关键字或命名空间限定之后）。
 *
 * @param before 光标前的单元
 * @returns 是否表位置
 */
const isTablePosition = (before: SqlToken[]): boolean => {
  if (!before.length) {
    return false;
  }
  const last = before[before.length - 1];
  if (last.kind === "word" && TABLE_POSITION_WORDS.has(last.value.toLowerCase())) {
    // DESC/DESCRIBE/TRUNCATE 只在语句开头才是"其后的表"；
    // ORDER BY id DESC 里的 DESC 是排序方向，若在这里给表会把整列候选挤掉
    const lower = last.value.toLowerCase();
    if (lower === "desc" || lower === "describe" || lower === "truncate") {
      return before.filter(token => token.kind === "word").length <= 1;
    }
    return true;
  }
  // 命名空间限定：FROM db.| / JOIN db.|
  if (last.kind === "punct" && last.value === ".") {
    const previous = before[before.length - 2];
    const beforePrevious = before[before.length - 3];
    if (previous && (previous.kind === "word" || previous.kind === "quoted")) {
      if (beforePrevious && beforePrevious.kind === "word" && TABLE_POSITION_WORDS.has(beforePrevious.value.toLowerCase())) {
        return true;
      }
    }
  }
  return false;
};

/**
 * 定位补全插入点。
 *
 * @param parsed 解析结果
 * @param offset 光标偏移（语句内）
 * @param prefix 已输入前缀
 * @param quotedPrefix 前缀是否引号内文本
 * @param dialect 方言（用于判断表达式终结）
 * @returns 插入点
 */
const locateSite = (
  parsed: SqlParseResult,
  offset: number,
  prefix: string,
  quotedPrefix: boolean,
  dialect: SqlDialect
): CompletionSite => {
  const { statement, tokens } = parsed;
  const before = tokensBefore(tokens, offset);
  const chain = collectQualifierChain(before);
  const rawLast = before[before.length - 1];
  // 光标处正在输入的词不参与上下文判断，回退到它之前的单元
  const contextBefore = isEditingToken(rawLast, offset) ? before.slice(0, -1) : before;
  const last = contextBefore[contextBefore.length - 1];
  const clause = findClauseAt(statement, offset);
  const part = clause?.part ?? 0;
  const depth = parenDepth(contextBefore);
  const base = {
    clause: clause?.clause ?? null,
    part,
    qualifierChain: chain.segments,
    prefix,
    quotedPrefix,
    parenDepth: depth,
    // 解析基于整条语句：光标在 JOIN 之前时，后面的 JOIN 表引用不算"当前位置之后"
    joinConditionSite: (clause?.relations ?? []).some(
      relation => relation.usage === "join" && offset > relation.end
    )
  };

  // 多词关键字续写优先：LEFT 之后只可能接 OUTER/JOIN，GROUP 之后只可能接 BY
  const continuation = last?.kind === "word" ? keywordContinuations(last.value) : null;
  if (continuation) {
    return { ...base, kind: "keywordContinuation", continuation };
  }
  if (isTablePosition(contextBefore)) {
    return { ...base, kind: "tableRef" };
  }
  // 光标停在首个语句关键字上（含语句最开头、分号后的新语句）：这是在写语句类型，
  // 不能因为落在 SELECT 子句区间里就当表达式位给列
  const firstClause = statement.clauses[0];
  const headKeyword = firstClause?.keywordRange;
  if (headKeyword && offset >= headKeyword.start && offset <= headKeyword.end) {
    return { ...base, kind: "statementStart" };
  }
  if (depth > 0) {
    return { ...base, kind: isExpressionComplete(clause, last, offset, dialect) ? "exprTail" : "exprStart" };
  }
  if (clause) {
    if (clause.clause === "from" || clause.clause === "join") {
      // 表名已输入完成：光标位于表引用区间内视为改写表名；
      // 但别名区间除外——换行后继续输入的词会被解析成别名（FROM t\nw），
      // 此时用户是在写下一个子句，给子句关键字才不会把 WHERE 挤成表名候选
      const inRelation = clause.relations.some(relation => {
        if (offset < relation.start || offset > relation.end) {
          return false;
        }
        const alias = relation.aliasRange;
        return !(alias && offset >= alias.start && offset <= alias.end);
      });
      return { ...base, kind: inRelation ? "tableRef" : "clauseKeyword" };
    }
    if (clause.clause === "select" || clause.clause === "where" || clause.clause === "on" ||
      clause.clause === "having" || clause.clause === "groupBy" || clause.clause === "orderBy" ||
      clause.clause === "set" || clause.clause === "insertColumns" || clause.clause === "values") {
      return { ...base, kind: isExpressionComplete(clause, last, offset, dialect) ? "exprTail" : "exprStart" };
    }
    if (clause.clause === "with") {
      return { ...base, kind: "clauseKeyword" };
    }
    return { ...base, kind: "clauseKeyword" };
  }
  if (!last || (last.kind === "punct" && last.value === "(")) {
    return { ...base, kind: "statementStart" };
  }
  return { ...base, kind: "statementStart" };
};

/**
 * 判断光标前的表达式是否已写完（其后的位置可以接子句关键字）。
 * <p>除字面量、标识符与右括号外，SELECT 的星号投影（* 或 t.*）也属于完整表达式：
 * 星号作为独立投影项时与左右操作数无关，写完即可接 FROM；
 * 而 a * f 中的星号会与左右操作数组成二元表达式，不会形成独立的 star 项，仍按表达式中间处理。</p>
 *
 * @param clause 光标所在子句
 * @param last 光标前参与上下文判定的单元
 * @param offset 光标偏移
 * @param dialect 方言（用于识别语句/子句关键字）
 * @returns 是否已完成
 */
const isExpressionComplete = (
  clause: SqlClause | null,
  last: SqlToken | undefined,
  offset: number,
  dialect: SqlDialect
): boolean => {
  if (isExpressionTail(last, dialect)) {
    return true;
  }
  if (!clause) {
    return false;
  }
  const finished = clause.items.filter(item => item.end <= offset);
  return finished.length > 0 && finished[finished.length - 1].kind === "star";
};

/**
 * 判断光标前单元是否表达式终结（其后的位置属于表达式中间）。
 *
 * @param token 光标前单元
 * @param dialect 方言（用于识别语句/子句关键字）
 * @returns 是否终结
 */
const isExpressionTail = (token: SqlToken | undefined, dialect: SqlDialect): boolean => {
  if (!token) {
    return false;
  }
  if (token.kind === "word") {
    const lower = token.value.toLowerCase();
    // AND/OR/IS/IN/LIKE/BETWEEN/NOT 等连接词之后仍属表达式起点
    if (["and", "or", "is", "not", "in", "like", "ilike", "between", "when", "then", "else", "by"].includes(lower)) {
      return false;
    }
    // 语句/子句/表达式起始关键字之后是新表达式的起点（如 SELECT、WHERE、DISTINCT）
    const upper = token.value.toUpperCase();
    if (
      dialect.byScope.statement.includes(upper) ||
      dialect.byScope.clause.includes(upper) ||
      dialect.byScope.exprStart.includes(upper)
    ) {
      return false;
    }
    return true;
  }
  if (token.kind === "quoted" || token.kind === "number" || token.kind === "string") {
    return true;
  }
  if (token.kind === "punct" && EXPRESSION_TERMINATORS.has(token.value)) {
    return true;
  }
  return false;
};

/**
 * 创建候选收集器：按 label 去重，并把使用频次与上下文命中折算进 sortText。
 *
 * @param rank 使用频次读取器（可选）
 * @param statementText 当前语句文本（用于"已出现"上浮）
 * @returns 收集器
 */
const createCollector = (
  rank?: (kind: "table" | "column", label: string) => number,
  statementText = ""
) => {
  const suggestions: SqlSuggestion[] = [];
  const seen = new Set<string>();
  const lowerText = statementText.toLowerCase();
  /**
   * 计算排序加权：语句中已出现 +2，历史使用次数最多 +4。
   *
   * @param kind 使用类别
   * @param name 名称
   * @returns 加权（0 到 RANK_BOOST_LIMIT）
   */
  const boostOf = (kind: "table" | "column", name: string): number => {
    let value = 0;
    // 过短名称（如 id）在任意语句里都会命中，不参与上浮
    if (name.length >= 3 && lowerText.includes(name.toLowerCase())) {
      value += 2;
    }
    const count = rank ? rank(kind, name) : 0;
    value += Math.min(4, Math.max(0, count));
    return Math.min(RANK_BOOST_LIMIT, value);
  };
  const base = {
    add: (item: SqlSuggestion, group: number, usage?: { kind: "table" | "column"; name: string }) => {
      const key = `${item.kind}|${item.label.toLowerCase()}`;
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      const boost = usage ? boostOf(usage.kind, usage.name) : 0;
      const bucket = SORT_BUCKETS - boost;
      suggestions.push({ ...item, sortText: `${group}_${bucket}_${item.label.toLowerCase()}` });
    },
    list: () => suggestions
  };
  return base;
};

/**
 * 生成 SQL 补全候选。
 *
 * @param model 编辑器模型
 * @param position 光标位置
 * @param options 补全选项
 * @returns 补全结果
 */
export const provideSqlCompletions = async (
  model: SqlTextModel,
  position: SqlTextPosition,
  options: SqlCompletionOptions
): Promise<SqlCompletionResult> => {
  const value = model.getValue();
  const offset = model.getOffsetAt(position);
  const word = model.getWordUntilPosition(position);
  const range = {
    startLineNumber: position.lineNumber,
    startColumn: word.startColumn,
    endLineNumber: position.lineNumber,
    endColumn: word.endColumn
  };

  const statementRange = statementAtOffset(value, offset);
  const dialect = getSqlDialect(options.context.dbType);
  const lexed = lexSql(statementRange.text, dialect.quoteStyle === "bracket");
  const localOffset = offset - statementRange.start;

  // 注释内不提示
  if (inRanges(lexed.commentRanges, localOffset)) {
    return { suggestions: [] };
  }

  // 字符串/标识符引号内：已闭合则不给候选；未闭合按标识符输入处理
  let prefix = word.word ?? "";
  let quotedPrefix = false;
  const quoteRange = lexed.stringRanges.find(item => localOffset > item.start && localOffset <= item.end);
  if (quoteRange) {
    const raw = statementRange.text.slice(quoteRange.start, quoteRange.end);
    const opener = raw[0] ?? "";
    const closer = opener === "[" ? "]" : opener;
    const closed = raw.length > 1 && raw.endsWith(closer);
    if (closed) {
      return { suggestions: [] };
    }
    quotedPrefix = true;
    prefix = raw.slice(1);
    range.startColumn = Math.max(1, position.column - prefix.length - 1);
    range.endColumn = position.column;
  }

  // 光标处正在输入的词不参与解析：否则 * in 会被并成二元表达式、(id) value 会被并成新子句，
  // 站点判定随之落到错误上下文。只摘掉该词本身，保留其后文本（FROM 可能写在光标之后）。
  const editingToken = lexed.tokens.find(
    token =>
      (token.kind === "word" || token.kind === "quoted") && token.start <= localOffset && token.end >= localOffset
  );
  const parseText = editingToken
    ? statementRange.text.slice(0, editingToken.start) + statementRange.text.slice(editingToken.end)
    : statementRange.text;
  const parseOffset = editingToken ? editingToken.start : localOffset;
  const parsed = parseCached(parseText, dialect, statementRange.start);
  const site = locateSite(parsed, parseOffset, prefix.trim(), quotedPrefix, dialect);
  const collector = createCollector(options.rank, parsed.statement.text);
  // 任一候选来源被数量上限截断即置位：告知 Monaco 结果不完整、每次键入都重新请求内核，
  // 否则后续键入只在截断后的清单上本地模糊过滤，清单外的表/列永远无法命中
  let truncated = false;
  const quote = options.quote;
  const keywordText = (word: string) =>
    options.keywordCase === "lower" ? word.toLowerCase() : word;

  // 作用域：只在需要列/表的站点绑定，避免无谓的元数据请求
  let scope: QueryScope | null = null;
  const needScope = site.kind === "exprStart" || site.kind === "exprTail" || site.kind === "clauseKeyword";
  if (needScope) {
    scope = await bindStatement(parsed.statement, site.part, options.context, options.catalog);
  }

  const pushColumns = (columns: SqlColumnMeta[], source: string, filterColumns?: (column: SqlColumnMeta) => boolean) => {
    const input = prefix.trim().toLowerCase();
    const matched = columns.filter(
      column => (!filterColumns || filterColumns(column)) && (!input || column.name.toLowerCase().includes(input))
    );
    if (matched.length > MAX_STRUCTURE_ITEMS) {
      truncated = true;
    }
    matched
      .slice(0, MAX_STRUCTURE_ITEMS)
      .forEach(column => {
        collector.add(
          {
            label: column.name,
            kind: KIND.FIELD,
            insertText: quote(column.name),
            filterText: quotedPrefix ? prefix : undefined,
            detail: [source, column.typeName, column.remarks].filter(Boolean).join(" · "),
            range
          },
          0,
          { kind: "column", name: column.name }
        );
      });
  };

  const pushScopeColumns = (qualifier?: string) => {
    if (!scope) {
      return;
    }
    if (qualifier) {
      const relation = resolveQualifier(scope, qualifier);
      if (relation?.columns) {
        pushColumns(relation.columns, relation.alias || relation.name || "");
        return;
      }
      return;
    }
    const scoped = scope;
    const input = prefix.trim().toLowerCase();
    const matched = scoped.columns.filter(column => !input || column.name.toLowerCase().includes(input));
    if (matched.length > MAX_STRUCTURE_ITEMS) {
      truncated = true;
    }
    matched
      .slice(0, MAX_STRUCTURE_ITEMS)
      .forEach(column => {
        // 多表同名列必须带限定：直接插列名会写出有歧义、执行期报错的语句
        const source = column.source;
        const ambiguous = Boolean(source) && scoped.ambiguousColumns.has(column.name.toLowerCase());
        collector.add(
          {
            label: column.name,
            kind: KIND.FIELD,
            insertText: ambiguous ? `${quote(source)}.${quote(column.name)}` : quote(column.name),
            filterText: quotedPrefix ? prefix : undefined,
            detail: [ambiguous ? `${source} · 多表同名列` : source, column.typeName, column.remarks]
              .filter(Boolean)
              .join(" · "),
            range
          },
          0,
          { kind: "column", name: column.name }
        );
      });
  };

  /**
   * 推送作用域内的表别名：输入 t 时能直接看到 t1/t2，选中后补成 t1. 继续选列。
   * <p>已写限定符（t1.）时不再给，避免与列候选混在一起。</p>
   */
  const pushAliases = () => {
    if (!scope || site.qualifierChain.length) {
      return;
    }
    const seen = new Set<string>();
    scope.relations.forEach(relation => {
      const alias = relation.alias;
      if (!alias || seen.has(alias.toLowerCase())) {
        return;
      }
      // 未写别名的表（alias 与表名相同）在表达式位置给出来会诱导非法写法，跳过
      if (relation.name && alias.toLowerCase() === relation.name.toLowerCase()) {
        return;
      }
      seen.add(alias.toLowerCase());
      collector.add(
        {
          label: alias,
          kind: KIND.VARIABLE,
          insertText: /^[A-Za-z_][\w$]*$/.test(alias) ? `${alias}.` : `${quote(alias)}.`,
          filterText: quotedPrefix ? prefix : undefined,
          detail: relation.name ? `别名 · ${relation.name}` : "别名",
          range
        },
        0
      );
    });
  };

  const pushTables = (
    tables: { name: string; comment?: string; tableType?: string }[],
    group: number,
    qualified: boolean,
    related?: Map<string, string>
  ) => {
    // 先按已输入片段过滤再截断：表清单可能远超上限，直接截断会让字母序靠后的表永远无法补全
    const input = prefix.trim().toLowerCase();
    const visible = input ? tables.filter(table => table.name.toLowerCase().includes(input)) : tables;
    if (visible.length > MAX_TABLE_ITEMS) {
      truncated = true;
    }
    visible.slice(0, MAX_TABLE_ITEMS).forEach(table => {
      const isView = (table.tableType ?? "").toUpperCase() === "VIEW";
      const relation = related?.get(table.name.toLowerCase());
      collector.add(
        {
          label: table.name,
          kind: isView ? KIND.INTERFACE : KIND.STRUCT,
          insertText: qualified && options.qualify ? options.qualify(table.name) : quote(table.name),
          filterText: quotedPrefix ? prefix : undefined,
          detail: [table.comment || (isView ? "视图" : "表"), relation].filter(Boolean).join(" · "),
          range
        },
        // 能通过外键连上的表直接排到最前
        relation ? -1 : group,
        { kind: "table", name: table.name }
      );
    });
  };

  const pushKeywords = (scopeName: "statement" | "clause" | "exprStart" | "exprTail", group = 3) => {
    dialect.byScope[scopeName].forEach(keyword => {
      const text = keywordText(keyword);
      collector.add(
        {
          label: text,
          kind: KIND.KEYWORD,
          insertText: text,
          filterText: quotedPrefix ? prefix : undefined,
          range
        },
        group
      );
    });
  };

  const pushFunctions = () => {
    dialect.byScope.function.forEach(name => {
      const def = findSqlFunction(name);
      collector.add(
        {
          label: name,
          kind: KIND.FUNCTION,
          insertText: def ? sqlFunctionSnippet(def) : fallbackSqlFunctionSnippet(name),
          insertTextRules: INSERT_AS_SNIPPET,
          filterText: quotedPrefix ? prefix : undefined,
          detail: def ? `函数 · ${sqlFunctionSignature(def)}` : "函数",
          range
        },
        1
      );
    });
  };

  /**
   * 推送 SELECT 投影别名：GROUP BY / HAVING / ORDER BY（以及方言允许时的 WHERE）可直接引用。
   * <p>只取光标所在 UNION 分段的投影项；别名带引号时按方言引用。</p>
   */
  const pushProjectionAliases = () => {
    const clauseKind = site.clause;
    if (!clauseKind || !ALIAS_VISIBLE_CLAUSES.has(clauseKind)) {
      return;
    }
    if (!dialect.aliasVisibility[clauseKind as "where" | "groupBy" | "having" | "orderBy"]) {
      return;
    }
    const selectClause = parsed.statement.clauses.find(
      item => item.clause === "select" && item.part === site.part
    );
    if (!selectClause) {
      return;
    }
    selectClause.items.forEach(item => {
      const alias = item.alias;
      if (!alias) {
        return;
      }
      const raw = parsed.statement.text.slice(item.start, item.end).trim();
      collector.add(
        {
          label: alias,
          kind: KIND.VARIABLE,
          insertText: /^[A-Za-z_][\w$]*$/.test(alias) ? alias : quote(alias),
          filterText: quotedPrefix ? prefix : undefined,
          detail: `投影别名 · ${raw.length > 48 ? `${raw.slice(0, 48)}…` : raw}`,
          range
        },
        -1
      );
    });
  };

  const pushKeywordWords = (words: string[], group: number) => {
    // 续写词跨作用域取（JOIN 属子句、ALL/NULL 分属表达式），只保留当前方言存在的词
    const available = new Set([...dialect.byScope.clause, ...dialect.byScope.statement]);
    words.forEach(word => {
      if (!available.has(word)) {
        return;
      }
      const text = keywordText(word);
      collector.add(
        {
          label: text,
          kind: KIND.KEYWORD,
          insertText: text,
          filterText: quotedPrefix ? prefix : undefined,
          range
        },
        group
      );
    });
  };

  const pushSuccessors = (clauseKind: SqlClauseKind | null, group: number): boolean => {
    const successors = clauseSuccessorKeywords(clauseKind);
    if (!successors?.length) {
      return false;
    }
    pushKeywordWords(successors, group);
    return true;
  };

  const pushSnippets = (scope: SqlSnippetScope) => {
    sqlSnippets(scope).forEach(snippet => {
      collector.add(
        {
          label: snippet.label,
          kind: KIND.SNIPPET,
          insertText: snippet.insertText,
          detail: snippet.detail,
          insertTextRules: INSERT_AS_SNIPPET,
          filterText: quotedPrefix ? prefix : undefined,
          range
        },
        2
      );
    });
  };

  /**
   * 按作用域内两表的外键生成关联条件候选（a.dept_id = b.id）。
   * <p>仅在还没写限定符时给出：用户已经输入 t2. 时是要选列，不该被整条条件挤占。</p>
   */
  const pushJoinConditions = async () => {
    if (!scope || site.qualifierChain.length) {
      return;
    }
    const relations = scope.relations.filter(relation => relation.name);
    if (relations.length < 2) {
      return;
    }
    const entries = await Promise.all(
      relations.map(async relation => ({
        relation,
        foreignKeys: await options.catalog.loadRelations({
          name: relation.name as string,
          catalog: relation.catalog ?? null,
          schema: relation.schema ?? null
        })
      }))
    );
    entries.forEach(({ relation, foreignKeys }) => {
      (foreignKeys ?? []).forEach(foreignKey => {
        if (!foreignKey.column || !foreignKey.refColumn || !foreignKey.refTable) {
          return;
        }
        const target = relations.find(
          other =>
            other !== relation &&
            other.name !== undefined &&
            normalizeTableName(other.name) === normalizeTableName(foreignKey.refTable)
        );
        if (!target) {
          return;
        }
        const leftAlias = relation.alias || relation.name || "";
        const rightAlias = target.alias || target.name || "";
        collector.add(
          {
            label: `${leftAlias}.${foreignKey.column} = ${rightAlias}.${foreignKey.refColumn}`,
            kind: KIND.FIELD,
            insertText: `${quote(leftAlias)}.${quote(foreignKey.column)} = ${quote(rightAlias)}.${quote(foreignKey.refColumn)}`,
            detail: `外键关联${foreignKey.name ? ` · ${foreignKey.name}` : ""} → ${foreignKey.refTable}`,
            filterText: quotedPrefix ? prefix : undefined,
            range
          },
          -1
        );
      });
    });
  };

  /**
   * 收集当前语句已引用表的外键目标表（表名小写 → 展示说明）。
   * <p>直接读 AST 里的表引用，不绑定作用域：表位置补全不该为了外键去加载列元数据。</p>
   */
  const collectRelatedTables = async (): Promise<Map<string, string>> => {
    const related = new Map<string, string>();
    if (site.qualifierChain.length) {
      return related;
    }
    const relations = parsed.statement.clauses
      .filter(clause => clause.clause === "from")
      .flatMap(clause => clause.relations)
      .filter(relation => relation.name && !relation.subquery);
    if (!relations.length) {
      return related;
    }
    const entries = await Promise.all(
      relations.map(async relation => ({
        relation,
        foreignKeys: await options.catalog.loadRelations({
          name: relation.name as string,
          catalog: relation.catalog ?? options.context.catalog ?? null,
          schema: relation.schema ?? options.context.schema ?? null
        })
      }))
    );
    entries.forEach(({ relation, foreignKeys }) => {
      (foreignKeys ?? []).forEach(foreignKey => {
        if (!foreignKey.refTable) {
          return;
        }
        const key = normalizeTableName(foreignKey.refTable);
        if (key && !related.has(key)) {
          related.set(key, `外键 → ${relation.alias || relation.name}`);
        }
      });
    });
    return related;
  };

  switch (site.kind) {
    case "tableRef": {
      const namespaceName = site.qualifierChain.length >= 1 ? site.qualifierChain[site.qualifierChain.length - 1] : undefined;
      if (namespaceName) {
        const namespaces = await options.catalog.loadNamespaces();
        const hit = namespaces?.find(item => item.name.toLowerCase() === namespaceName.toLowerCase());
        const tables = await options.catalog.loadTables(hit ?? null);
        pushTables(tables ?? [], 0, false);
      } else {
        const tables = await options.catalog.loadTables();
        const related = await collectRelatedTables();
        pushTables(tables ?? [], 0, Boolean(options.qualify), related);
      }
      break;
    }
    case "exprStart": {
      const qualifier = site.qualifierChain.length ? site.qualifierChain[site.qualifierChain.length - 1] : undefined;
      // ON 条件里最想写的是两张表的连接关系：外键推导出的整条条件排在最前
      if (site.clause === "on") {
        await pushJoinConditions();
      }
      pushAliases();
      pushProjectionAliases();
      pushScopeColumns(qualifier);
      pushFunctions();
      pushKeywords("exprStart", 3);
      pushSnippets("expression");
      break;
    }
    case "exprTail": {
      pushAliases();
      pushKeywords("exprTail", 3);
      // 括号内的表达式后面不能接子句关键字；括号外的条件写完可以继续 JOIN/WHERE/GROUP 等
      if (site.parenDepth === 0) {
        pushSuccessors(site.clause, 4);
        pushSnippets("statement");
      }
      pushSnippets("expression");
      break;
    }
    case "keywordContinuation": {
      pushKeywordWords(site.continuation ?? [], 0);
      break;
    }
    case "statementStart": {
      pushKeywords("statement", 0);
      pushSnippets("statement");
      break;
    }
    case "clauseKeyword":
    default: {
      // 子句之间只能接书写顺序上的后继子句（ON 后可 JOIN/WHERE，WHERE 后不能再 JOIN）；
      // 仅 FROM/JOIN 内的逗号之后可以再接表，别的位置给列或表都会诱导语法错误
      const lastToken = parsed.tokens.filter(token => token.kind !== "eof" && token.end <= parseOffset).pop();
      if (lastToken?.kind === "punct" && lastToken.value === ",") {
        pushTables((await options.catalog.loadTables()) ?? [], 1, false);
      }
      // 表引用由 JOIN 引入、连接条件还没写：下一步是 ON/USING，并给出外键推导出的条件
      if (site.joinConditionSite) {
        pushKeywordWords(["ON", "USING"], 2);
        await pushJoinConditions();
      }
      if (!pushSuccessors(site.clause, 2)) {
        pushKeywords("clause", 2);
      }
      // UPDATE 的表引用在 AST 里复用 from 子句：SET 是它的合法后继，且整条语句只能写一次
      if (parsed.statement.kind === "update" && !parsed.statement.clauses.some(clause => clause.clause === "set")) {
        pushKeywordWords(["SET"], 2);
      }
      pushSnippets("statement");
      break;
    }
  }

  // 严格前缀过滤：输入了前缀就只给该前缀开头的候选。
  // 不做"无命中回落全量"——那会把无关词塞进列表（输入 i 冒出 LAST_INSERT_ID 这类子词命中就是这么来的）
  let result = collector.list();
  if (site.prefix) {
    const lower = site.prefix.toLowerCase();
    result = result.filter(item => item.label.toLowerCase().startsWith(lower));
  }
  return { suggestions: result, incomplete: truncated };
};
