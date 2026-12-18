/**
 * 子句流程：把光标所在子句换算成"此处还能继续写哪些子句关键字"。
 * <p>补全只给书写顺序上合法的后继子句：ON 条件之后可以继续 JOIN/WHERE，
 * WHERE 之后不再给 JOIN（语法非法），FROM 之后不再给 SET/ADD/VALUES 这类无关词。</p>
 */

import type { SqlClauseKind } from "./ast";

/** 子句阶段（查询块的书写顺序由 STAGE_NEXT 表达） */
type SqlClauseStage =
  | "select"
  | "from"
  | "join"
  | "on"
  | "where"
  | "groupBy"
  | "having"
  | "window"
  | "orderBy"
  | "limit"
  | "setop"
  | "none";

/** 各阶段可继续出现的后继子句阶段 */
const STAGE_NEXT: Record<SqlClauseStage, SqlClauseStage[]> = {
  select: ["from", "setop"],
  from: ["join", "where", "groupBy", "having", "window", "orderBy", "limit", "setop"],
  join: ["join", "where", "groupBy", "having", "window", "orderBy", "limit", "setop"],
  on: ["join", "where", "groupBy", "having", "window", "orderBy", "limit", "setop"],
  where: ["groupBy", "having", "window", "orderBy", "limit", "setop"],
  groupBy: ["having", "window", "orderBy", "limit", "setop"],
  having: ["window", "orderBy", "limit", "setop"],
  window: ["orderBy", "limit", "setop"],
  orderBy: ["limit", "setop"],
  limit: ["setop"],
  setop: [],
  none: []
};

/** 各阶段对应的子句引入关键字（方言不支持的词由调用方按关键字表过滤掉） */
const STAGE_KEYWORDS: Record<SqlClauseStage, string[]> = {
  select: [],
  from: ["FROM"],
  join: ["JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "NATURAL", "CROSS", "STRAIGHT_JOIN", "LATERAL"],
  on: [],
  where: ["WHERE"],
  groupBy: ["GROUP"],
  having: ["HAVING"],
  window: ["WINDOW"],
  orderBy: ["ORDER"],
  limit: ["LIMIT", "OFFSET", "FETCH", "ROWS", "ONLY", "TOP"],
  setop: ["UNION", "INTERSECT", "EXCEPT", "MINUS", "ALL"],
  none: []
};

/** 子句节点类型到阶段的映射（ON 是 JOIN 的尾巴，其后仍可继续连接下一张表） */
const CLAUSE_STAGE: Partial<Record<SqlClauseKind, SqlClauseStage>> = {
  select: "select",
  from: "from",
  join: "join",
  on: "on",
  where: "where",
  groupBy: "groupBy",
  having: "having",
  orderBy: "orderBy",
  limit: "limit"
};

/** 不在查询块顺序中、但仍可继续写特定子句的类型（写操作） */
const EXTRA_SUCCESSORS: Partial<Record<SqlClauseKind, string[]>> = {
  set: ["FROM", "WHERE", "ORDER", "LIMIT", "RETURNING"],
  values: ["RETURNING"],
  insertColumns: ["VALUES", "SELECT"],
  with: ["SELECT", "INSERT", "UPDATE", "DELETE"]
};

/**
 * 计算子句关键字的后继集合。
 *
 * @param clause 光标所在子句类型
 * @returns 后继关键字文本；null 表示该子句没有可靠的顺序知识，调用方不应据此收窄候选
 */
export const clauseSuccessorKeywords = (clause: SqlClauseKind | null): string[] | null => {
  if (!clause) {
    return null;
  }
  const extra = EXTRA_SUCCESSORS[clause];
  if (extra) {
    return extra;
  }
  const stage = CLAUSE_STAGE[clause];
  if (!stage) {
    return null;
  }
  const keywords = STAGE_NEXT[stage].flatMap(next => STAGE_KEYWORDS[next]);
  // SELECT ... INTO：插入目标表写在选择列表之后、FROM 之前
  if (stage === "select") {
    keywords.push("INTO");
  }
  // JOIN 的表引用已写完、连接条件还没写：ON/USING 是合法的下一步
  if (stage === "join") {
    keywords.push("ON", "USING");
  }
  return keywords;
};

/** 多词子句关键字的后续词（用于 LEFT → JOIN、GROUP → BY 这类续写） */
const KEYWORD_CONTINUATIONS: Record<string, string[]> = {
  left: ["OUTER", "JOIN"],
  right: ["OUTER", "JOIN"],
  full: ["OUTER", "JOIN"],
  inner: ["JOIN"],
  outer: ["JOIN"],
  cross: ["JOIN"],
  natural: ["JOIN", "LEFT", "RIGHT", "INNER", "FULL"],
  group: ["BY"],
  order: ["BY"],
  union: ["ALL", "SELECT"],
  intersect: ["ALL", "SELECT"],
  except: ["ALL", "SELECT"],
  is: ["NOT", "NULL"],
  not: ["LIKE", "IN", "BETWEEN", "NULL", "EXISTS", "REGEXP"]
};

/**
 * 判断光标前一个词是否正在书写多词关键字，返回其后可接的词。
 *
 * @param word 光标前最后一个词（原文）
 * @returns 后续词列表；不是多词关键字的前半部分时返回 null
 */
export const keywordContinuations = (word: string | undefined): string[] | null => {
  if (!word) {
    return null;
  }
  return KEYWORD_CONTINUATIONS[word.toLowerCase()] ?? null;
};
