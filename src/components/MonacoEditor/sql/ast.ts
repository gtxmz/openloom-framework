/**
 * SQL 语法树节点定义：每个节点携带文本偏移区间，供光标定位与诊断定位使用。
 * <p>节点是"尽力而为"的结构：解析不完整时通过 incomplete / unknown 表达，
 * 不抛异常，保证补全在任何半成品 SQL 上都有可用的语法结构。</p>
 */

import type { SqlSyntaxIssue } from "./lexer";

/** 文本区间（偏移基于所属语句文本） */
export interface SqlNodeRange {
  /** 起始偏移（含） */
  start: number;
  /** 结束偏移（不含） */
  end: number;
}

/** 语句类型 */
export type SqlStatementKind = "select" | "insert" | "update" | "delete" | "ddl" | "other";

/** 子句类型 */
export type SqlClauseKind =
  | "with"
  | "select"
  | "from"
  | "join"
  | "on"
  | "where"
  | "groupBy"
  | "having"
  | "orderBy"
  | "limit"
  | "set"
  | "values"
  | "insertColumns"
  | "unknown";

/** 表达式类型 */
export type SqlExprKind =
  | "column"
  | "function"
  | "paren"
  | "star"
  | "literal"
  | "case"
  | "subquery"
  | "binary"
  | "unary"
  | "unknown";

/** 表达式节点 */
export interface SqlExpr extends SqlNodeRange {
  /** 节点类型 */
  kind: SqlExprKind;
  /** 限定符（列引用如 u.name 的 u） */
  qualifier?: string;
  /** 名称（列名/函数名/字面量原文） */
  name?: string;
  /** 投影别名（SELECT a AS x 中的 x） */
  alias?: string;
  /** 投影别名区间 */
  aliasRange?: SqlNodeRange;
  /** 子表达式 */
  children: SqlExpr[];
  /** 结构是否完整（括号未闭合、参数未写完时为 false） */
  incomplete?: boolean;
  /** 括号内容区间（function/paren 使用） */
  body?: SqlNodeRange;
  /** 函数/括号参数是否闭合 */
  closed?: boolean;
}

/** 表引用 */
export interface SqlRelation extends SqlNodeRange {
  /** 目录名 */
  catalog?: string;
  /** 模式名 */
  schema?: string;
  /** 表名（子查询时为空） */
  name?: string;
  /** 别名 */
  alias?: string;
  /** 别名区间 */
  aliasRange?: SqlNodeRange;
  /** 子查询 */
  subquery?: SqlStatement;
  /** 出现位置 */
  usage: "from" | "join";
}

/** 子句节点 */
export interface SqlClause extends SqlNodeRange {
  /** 子句类型 */
  clause: SqlClauseKind;
  /** UNION 分段序号（从 0 开始），用于隔离各分段的表作用域 */
  part: number;
  /** 子句内的表达式（列清单、条件、赋值项等） */
  items: SqlExpr[];
  /** 表引用（仅 from/join） */
  relations: SqlRelation[];
  /** 子句关键字区间（诊断定位用） */
  keywordRange?: SqlNodeRange;
}

/** 公共表表达式（WITH） */
export interface SqlCte extends SqlNodeRange {
  /** 名称 */
  name: string;
  /** 输出列名（可解析时给出） */
  columns: string[];
  /** 定义体 */
  statement?: SqlStatement;
}

/** 语句节点 */
export interface SqlStatement extends SqlNodeRange {
  /** 语句类型 */
  kind: SqlStatementKind;
  /** 子句列表（按出现顺序） */
  clauses: SqlClause[];
  /** WITH 定义的 CTE */
  ctes: SqlCte[];
  /** 语法问题 */
  issues: SqlSyntaxIssue[];
  /** 语句原文 */
  text: string;
  /** 语句在脚本中的起始偏移（节点区间基于语句文本，加上它才是全文偏移） */
  base: number;
}

/**
 * 判断偏移是否落在节点内（含起点、不含终点）。
 *
 * @param range 节点区间
 * @param offset 偏移
 * @returns 是否命中
 */
export const rangeContains = (range: SqlNodeRange, offset: number): boolean =>
  offset >= range.start && offset <= range.end;

/**
 * 计算节点在全文中的绝对起点。
 *
 * @param statement 语句
 * @param offset 语句内偏移
 * @returns 全文偏移
 */
export const absoluteOffset = (statement: SqlStatement, offset: number): number => statement.base + offset;
