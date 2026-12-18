/**
 * SQL 容错解析器：子句骨架 + Pratt 表达式 + 错误恢复。
 * <p>解析器对任何输入都返回语法树（不抛异常）：无法归约的片段记为 unknown，
 * 括号/参数未写完记为 incomplete，语法问题写入 issues 供诊断使用。</p>
 */

import type { SqlClause, SqlClauseKind, SqlCte, SqlExpr, SqlRelation, SqlStatement, SqlStatementKind, SqlNodeRange } from "./ast";
import type { SqlDialect } from "./dialect";
import type { SqlSyntaxIssue, SqlToken } from "./lexer";
import { lexSql } from "./lexer";

/** 子句收集器（UNION 各分段共享同一个语句容器） */
interface ClauseSink {
  /** 子句 */
  clauses: SqlClause[];
  /** CTE */
  ctes: SqlCte[];
  /** 分段序号 */
  part: number;
}

/** 子句边界词（出现即结束当前子句） */
const CLAUSE_BOUNDARY_WORDS = new Set([
  "from", "where", "group", "having", "order", "limit", "offset", "union", "intersect", "except", "minus",
  "join", "left", "right", "inner", "outer", "full", "cross", "natural", "on", "using",
  "into", "values", "set", "returning", "fetch", "for", "window", "qualify", "prewhere", "settings",
  "sample", "final", "format", "select"
]);

/** JOIN 起始词 */
const JOIN_STARTERS = new Set(["join", "left", "right", "inner", "outer", "full", "cross", "natural"]);

/**
 * 合法但无需语义校验的语句开头：批处理、控制流、事务与数据库管理语句。
 * <p>这些语句结构差异大且不做表/列校验，识别后整条按 other 处理，
 * 避免把 T-SQL/PLSQL 的正常写法报成"无法识别的语法片段"。</p>
 */
const PROCEDURAL_HEADS = new Set([
  "declare", "begin", "end", "if", "else", "while", "loop", "repeat", "until", "leave", "iterate",
  "try", "catch", "print", "raiserror", "throw", "goto", "go", "waitfor",
  "exec", "execute", "call", "return", "open", "fetch", "close", "deallocate", "prepare",
  "commit", "rollback", "savepoint", "save", "release",
  "delimiter", "lock", "unlock", "grant", "revoke", "load", "do", "merge",
  "analyze", "optimize", "vacuum", "reindex", "flush", "kill", "handler",
  "signal", "resignal"
]);

/** 二元操作符优先级（数值越大结合越紧） */
const BINARY_PRECEDENCE: Record<string, number> = {
  or: 1,
  and: 2,
  "=": 4,
  "<>": 4,
  "!=": 4,
  "<": 4,
  ">": 4,
  "<=": 4,
  ">=": 4,
  "<=>": 4,
  is: 4,
  in: 4,
  like: 4,
  ilike: 4,
  between: 4,
  glob: 4,
  "||": 5,
  "+": 6,
  "-": 6,
  "*": 7,
  "/": 7,
  "%": 7,
  "::": 8
};

/** 解析结果 */
export interface SqlParseResult {
  /** 语句语法树 */
  statement: SqlStatement;
  /** 词法单元（供补全判断光标前 token） */
  tokens: SqlToken[];
}

/** 语法解析器 */
class SqlParser {
  /** 词法单元 */
  private tokens: SqlToken[];
  /** 当前位置 */
  private pos = 0;
  /** 已发现的问题 */
  private issues: SqlSyntaxIssue[];
  /** 方言 */
  private readonly dialect: SqlDialect;
  /** 语句原文 */
  private readonly text: string;
  /** 语句在脚本中的起始偏移 */
  private readonly base: number;
  /** 子句容器（解析子查询时临时替换，保证作用域隔离） */
  private sink: ClauseSink = { clauses: [], ctes: [], part: 0 };

  constructor(text: string, dialect: SqlDialect, base: number) {
    this.text = text;
    this.dialect = dialect;
    this.base = base;
    const lexed = lexSql(text, dialect.quoteStyle === "bracket");
    this.tokens = lexed.tokens;
    this.issues = [...lexed.issues];
  }

  /** 当前词法单元 */
  private current(): SqlToken {
    return this.tokens[Math.min(this.pos, this.tokens.length - 1)];
  }

  /** 向后预读 */
  private peek(offset = 1): SqlToken {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  /** 是否到达末尾 */
  private atEnd(): boolean {
    return this.current().kind === "eof";
  }

  /** 消费当前单元 */
  private advance(): SqlToken {
    const token = this.current();
    if (!this.atEnd()) {
      this.pos++;
    }
    return token;
  }

  /** 当前是否指定单词 */
  private isWord(token: SqlToken, ...words: string[]): boolean {
    if (token.kind !== "word") {
      return false;
    }
    const upper = token.value.toUpperCase();
    return words.some(word => word === upper);
  }

  /** 当前是否指定标点 */
  private isPunct(token: SqlToken, value: string): boolean {
    return token.kind === "punct" && token.value === value;
  }

  /** 命中则消费 */
  private matchWord(...words: string[]): boolean {
    if (this.isWord(this.current(), ...words)) {
      this.advance();
      return true;
    }
    return false;
  }

  /** 记录问题 */
  private report(token: SqlToken, message: string, code: string, severity: "error" | "warning" = "error"): void {
    if (this.issues.some(issue => issue.start === token.start && issue.code === code)) {
      return;
    }
    this.issues.push({ start: token.start, end: Math.max(token.end, token.start + 1), message, code, severity });
  }

  /** 记录"无法识别" */
  private reportUnexpected(token: SqlToken): void {
    if (token.kind === "eof") {
      return;
    }
    this.report(token, `无法识别的语法片段 "${token.text}"`, "unexpected-token", "warning");
  }

  /** 当前词是否子句边界 */
  private isBoundary(token: SqlToken): boolean {
    return token.kind === "word" && CLAUSE_BOUNDARY_WORDS.has(token.value.toLowerCase());
  }

  /** 当前词是否 JOIN 起始 */
  private isJoinStarter(token: SqlToken): boolean {
    return token.kind === "word" && JOIN_STARTERS.has(token.value.toLowerCase());
  }

  /** 取二元操作符及其优先级 */
  private binaryOperator(token: SqlToken): { op: string; precedence: number } | null {
    if (token.kind === "operator") {
      const precedence = BINARY_PRECEDENCE[token.value];
      return precedence ? { op: token.value, precedence } : null;
    }
    if (token.kind === "word") {
      const lower = token.value.toLowerCase();
      const precedence = BINARY_PRECEDENCE[lower];
      return precedence ? { op: lower, precedence } : null;
    }
    return null;
  }

  /** 解析整条语句 */
  parse(): SqlParseResult {
    const first = this.current();
    const start = first.start;
    if (this.isWord(first, "WITH")) {
      this.parseWith();
    }
    const head = this.current();
    let kind: SqlStatementKind = "other";
    if (this.isWord(head, "SELECT")) {
      kind = "select";
      this.parseSelect();
    } else if (this.isWord(head, "INSERT", "REPLACE")) {
      kind = "insert";
      this.parseInsert();
    } else if (this.isWord(head, "UPDATE")) {
      kind = "update";
      this.parseUpdate();
    } else if (this.isWord(head, "DELETE")) {
      kind = "delete";
      this.parseDelete();
    } else if (this.isWord(head, "CREATE", "ALTER", "DROP", "TRUNCATE", "RENAME", "COMMENT")) {
      kind = "ddl";
      this.parseDdl();
    } else if (this.isWord(head, "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "PRAGMA", "ATTACH", "USE", "SET")) {
      kind = "other";
      this.parseMetadataStatement();
    } else if (head.kind === "word" && PROCEDURAL_HEADS.has(head.value.toLowerCase())) {
      kind = "other";
    } else if (!this.atEnd()) {
      this.reportUnexpected(head);
    }
    // 未消费的尾部片段按告警记录，避免死循环
    let guard = 0;
    while (!this.atEnd() && guard++ < 20000) {
      this.advance();
    }
    const tail = this.tokens[this.tokens.length - 1];
    return {
      statement: {
        kind,
        clauses: this.sink.clauses,
        ctes: this.sink.ctes,
        issues: this.issues,
        text: this.text,
        base: this.base,
        start,
        end: tail.start
      },
      tokens: this.tokens
    };
  }

  /** 解析 WITH 子句 */
  private parseWith(): void {
    const keyword = this.advance();
    this.matchWord("RECURSIVE");
    const start = keyword.start;
    let end = keyword.end;
    let guard = 0;
    while (!this.atEnd() && guard++ < 500) {
      const nameToken = this.current();
      if (nameToken.kind !== "word" && nameToken.kind !== "quoted") {
        break;
      }
      this.advance();
      const columns: string[] = [];
      // 列清单 (a, b)
      if (this.isPunct(this.current(), "(")) {
        this.advance();
        while (!this.atEnd() && !this.isPunct(this.current(), ")")) {
          const token = this.advance();
          if (token.kind === "word" || token.kind === "quoted") {
            columns.push(token.value);
          }
        }
        if (this.isPunct(this.current(), ")")) {
          end = this.advance().end;
        }
      }
      let subquery: SqlStatement | undefined;
      if (this.matchWord("AS")) {
        if (this.isPunct(this.current(), "(")) {
          const sub = this.parseSubqueryStatement();
          subquery = sub.statement;
          end = sub.end;
        }
      }
      const cte: SqlCte = {
        name: nameToken.value,
        columns: columns.length ? columns : this.selectOutputColumns(subquery),
        statement: subquery,
        start: nameToken.start,
        end
      };
      this.sink.ctes.push(cte);
      if (this.isPunct(this.current(), ",")) {
        this.advance();
        continue;
      }
      break;
    }
    this.sink.clauses.push({
      clause: "with",
      part: this.sink.part,
      start,
      end,
      items: [],
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });
  }

  /** 从子查询推导输出列名 */
  private selectOutputColumns(statement?: SqlStatement): string[] {
    if (!statement) {
      return [];
    }
    const selectClause = statement.clauses.find(item => item.clause === "select");
    if (!selectClause) {
      return [];
    }
    return selectClause.items
      .map(item => item.name)
      .filter((name): name is string => Boolean(name));
  }

  /** 解析 SELECT（含 UNION 分段） */
  private parseSelect(): void {
    const keyword = this.advance();
    // DISTINCT / ALL / TOP n
    if (this.isWord(this.current(), "DISTINCT", "ALL")) {
      this.advance();
    }
    if (this.isWord(this.current(), "TOP")) {
      this.advance();
      if (this.current().kind === "number") {
        this.advance();
      }
    }

    // 选择列表
    const items: SqlExpr[] = [];
    this.parseExprList(items, { allowComma: true, stopAtBoundary: true, allowAlias: true });
    const listEnd = items.length ? items[items.length - 1].end : this.current().start;
    this.sink.clauses.push({
      clause: "select",
      part: this.sink.part,
      start: keyword.start,
      end: listEnd,
      items,
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });

    let guard = 0;
    while (!this.atEnd() && guard++ < 5000) {
      const token = this.current();
      if (this.isPunct(token, ")")) {
        // 子查询结束：右括号由上层消费
        break;
      }
      if (this.isWord(token, "FROM")) {
        this.parseFromClause();
        continue;
      }
      if (this.isWord(token, "WHERE")) {
        this.parseConditionClause("where");
        continue;
      }
      if (this.isWord(token, "GROUP")) {
        this.parseGroupBy();
        continue;
      }
      if (this.isWord(token, "HAVING")) {
        this.parseConditionClause("having");
        continue;
      }
      if (this.isWord(token, "ORDER")) {
        this.parseOrderBy();
        continue;
      }
      if (this.isWord(token, "LIMIT", "OFFSET", "FETCH", "QUALIFY", "PREWHERE", "SETTINGS", "SAMPLE", "FINAL", "FORMAT")) {
        this.parseTailClause();
        continue;
      }
      if (this.isWord(token, "UNION", "INTERSECT", "EXCEPT", "MINUS")) {
        this.advance();
        this.matchWord("ALL");
        this.matchWord("DISTINCT");
        this.sink.part += 1;
        if (this.isWord(this.current(), "SELECT")) {
          this.parseSelect();
          return;
        }
        continue;
      }
      if (this.isWord(token, "SELECT")) {
        this.sink.part += 1;
        this.parseSelect();
        return;
      }
      // 其余 token：容错跳过
      this.advance();
      this.reportUnexpected(token);
    }
  }

  /** 解析 FROM 与 JOIN 链 */
  private parseFromClause(): void {
    const keyword = this.advance();
    const relations: SqlRelation[] = [];
    const relation = this.parseRelation("from");
    relations.push(relation);
    let end = relation.end;
    while (this.isPunct(this.current(), ",")) {
      this.advance();
      const next = this.parseRelation("from");
      relations.push(next);
      end = next.end;
    }
    this.sink.clauses.push({
      clause: "from",
      part: this.sink.part,
      start: keyword.start,
      end,
      items: [],
      relations,
      keywordRange: { start: keyword.start, end: keyword.end }
    });

    // JOIN 链
    let guard = 0;
    while (!this.atEnd() && guard++ < 200) {
      const token = this.current();
      if (!this.isJoinStarter(token)) {
        break;
      }
      // 消费连接修饰词直到 JOIN
      while (!this.atEnd() && !this.isWord(this.current(), "JOIN")) {
        this.advance();
      }
      if (!this.isWord(this.current(), "JOIN")) {
        break;
      }
      this.advance();
      const joined = this.parseRelation("join");
      relations.push(joined);
      const fromClause = this.sink.clauses[this.sink.clauses.length - 1];
      fromClause.end = joined.end;
      if (this.isWord(this.current(), "ON")) {
        const onKeyword = this.advance();
        const onItems: SqlExpr[] = [];
        this.parseExprList(onItems, { allowComma: false, stopAtBoundary: true });
        const onEnd = onItems.length ? onItems[onItems.length - 1].end : this.current().start;
        this.sink.clauses.push({
          clause: "on",
          part: this.sink.part,
          start: onKeyword.start,
          end: onEnd,
          items: onItems,
          relations: [],
          keywordRange: { start: onKeyword.start, end: onKeyword.end }
        });
        fromClause.end = Math.max(fromClause.end, onEnd);
      } else if (this.isWord(this.current(), "USING")) {
        this.advance();
        if (this.isPunct(this.current(), "(")) {
          this.skipBalancedParens();
        }
      }
    }
  }

  /** 解析表引用 */
  private parseRelation(usage: "from" | "join"): SqlRelation {
    const startToken = this.current();
    // 子查询
    if (this.isPunct(startToken, "(")) {
      const sub = this.parseSubqueryStatement();
      const aliasInfo = this.parseAlias();
      return {
        usage,
        subquery: sub.statement,
        alias: aliasInfo.alias,
        aliasRange: aliasInfo.range,
        start: startToken.start,
        end: aliasInfo.range?.end ?? sub.end
      };
    }
    const segments: string[] = [];
    if (startToken.kind === "word" || startToken.kind === "quoted") {
      segments.push(this.advance().value);
      while (this.isPunct(this.current(), ".")) {
        const next = this.peek(1);
        if (next.kind !== "word" && next.kind !== "quoted") {
          break;
        }
        this.advance();
        segments.push(this.advance().value);
      }
    } else {
      this.reportUnexpected(startToken);
    }
    const aliasInfo = this.parseAlias();
    const name = segments.length ? segments[segments.length - 1] : "";
    const schema = segments.length >= 2 ? segments[segments.length - 2] : undefined;
    const catalog = segments.length >= 3 ? segments[segments.length - 3] : undefined;
    return {
      usage,
      name,
      schema,
      catalog,
      alias: aliasInfo.alias,
      aliasRange: aliasInfo.range,
      start: startToken.start,
      end: aliasInfo.range?.end ?? this.previousEnd(startToken)
    };
  }

  /** 取已消费的最后一个非 eof 单元的 end */
  private previousEnd(fallback: SqlToken): number {
    for (let index = this.pos - 1; index >= 0; index--) {
      if (this.tokens[index].kind !== "eof") {
        return this.tokens[index].end;
      }
    }
    return fallback.end;
  }

  /** 解析别名 */
  private parseAlias(): { alias?: string; range?: SqlNodeRange } {
    if (this.isWord(this.current(), "AS")) {
      // AS 后紧跟子句关键字（如 CREATE VIEW v AS SELECT）时不是别名
      const afterAs = this.peek(1);
      if (afterAs.kind === "word" && CLAUSE_BOUNDARY_WORDS.has(afterAs.value.toLowerCase())) {
        return {};
      }
      this.advance();
      const token = this.current();
      if (token.kind === "word" || token.kind === "quoted") {
        this.advance();
        return { alias: token.value, range: { start: token.start, end: token.end } };
      }
      return {};
    }
    const token = this.current();
    if (token.kind === "quoted") {
      this.advance();
      return { alias: token.value, range: { start: token.start, end: token.end } };
    }
    if (token.kind === "word") {
      const upper = token.value.toUpperCase();
      const reserved =
        CLAUSE_BOUNDARY_WORDS.has(token.value.toLowerCase()) ||
        this.dialect.byScope.clause.includes(upper) ||
        this.dialect.byScope.statement.includes(upper) ||
        this.dialect.byScope.exprTail.includes(upper);
      if (!reserved) {
        this.advance();
        return { alias: token.value, range: { start: token.start, end: token.end } };
      }
    }
    return {};
  }

  /** 解析 WHERE / HAVING 等条件子句 */
  private parseConditionClause(kind: SqlClauseKind): void {
    const keyword = this.advance();
    const items: SqlExpr[] = [];
    this.parseExprList(items, { allowComma: false, stopAtBoundary: true });
    const end = items.length ? items[items.length - 1].end : this.current().start;
    this.sink.clauses.push({
      clause: kind,
      part: this.sink.part,
      start: keyword.start,
      end,
      items,
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });
  }

  /** 解析 GROUP BY */
  private parseGroupBy(): void {
    const keyword = this.advance();
    this.matchWord("BY");
    const items: SqlExpr[] = [];
    this.parseExprList(items, { allowComma: true, stopAtBoundary: true });
    const end = items.length ? items[items.length - 1].end : this.current().start;
    this.sink.clauses.push({
      clause: "groupBy",
      part: this.sink.part,
      start: keyword.start,
      end,
      items,
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });
  }

  /** 解析 ORDER BY */
  private parseOrderBy(): void {
    const keyword = this.advance();
    this.matchWord("BY");
    const items: SqlExpr[] = [];
    this.parseExprList(items, { allowComma: true, stopAtBoundary: true, allowOrderModifier: true });
    const end = items.length ? items[items.length - 1].end : this.current().start;
    this.sink.clauses.push({
      clause: "orderBy",
      part: this.sink.part,
      start: keyword.start,
      end,
      items,
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });
  }

  /** 解析 LIMIT 等尾句子句（不参与补全语义） */
  private parseTailClause(): void {
    const keyword = this.advance();
    const start = keyword.start;
    let end = keyword.end;
    let guard = 0;
    while (!this.atEnd() && guard++ < 200) {
      const token = this.current();
      if (this.isPunct(token, ")")) {
        break;
      }
      if (token.kind === "word" && !this.isWord(token, "AND", "OR", "BY", "NULL", "TRUE", "FALSE") &&
        (CLAUSE_BOUNDARY_WORDS.has(token.value.toLowerCase()) || this.isJoinStarter(token))) {
        break;
      }
      end = this.advance().end;
      if (this.isPunct(this.current(), "(")) {
        this.skipBalancedParens();
        end = this.previousEnd(token);
      }
    }
    this.sink.clauses.push({
      clause: "limit",
      part: this.sink.part,
      start,
      end,
      items: [],
      relations: [],
      keywordRange: { start: keyword.start, end: keyword.end }
    });
  }

  /** 解析 INSERT */
  private parseInsert(): void {
    this.advance();
    this.matchWord("INTO");
    const relation = this.parseRelation("from");
    this.sink.clauses.push({
      clause: "from",
      part: this.sink.part,
      start: relation.start,
      end: relation.end,
      items: [],
      relations: [relation],
      keywordRange: { start: relation.start, end: relation.start }
    });
    // 列清单
    if (this.isPunct(this.current(), "(")) {
      const open = this.advance();
      const columns: SqlExpr[] = [];
      let end = open.end;
      while (!this.atEnd()) {
        const token = this.current();
        if (this.isPunct(token, ")")) {
          end = this.advance().end;
          break;
        }
        if (token.kind === "word" || token.kind === "quoted") {
          this.advance();
          columns.push({ kind: "column", name: token.value, start: token.start, end: token.end, children: [] });
          if (this.isPunct(this.current(), ",")) {
            this.advance();
          }
          continue;
        }
        end = this.advance().end;
      }
      this.sink.clauses.push({
        clause: "insertColumns",
        part: this.sink.part,
        start: open.start,
        end,
        items: columns,
        relations: [],
        keywordRange: { start: open.start, end: open.end }
      });
    }
    if (this.isWord(this.current(), "VALUES", "VALUE")) {
      const keyword = this.advance();
      const start = keyword.start;
      let end = keyword.end;
      while (!this.atEnd() && !this.isBoundary(this.current()) && !this.isWord(this.current(), "SELECT", "WITH")) {
        if (this.isPunct(this.current(), "(")) {
          this.skipBalancedParens();
          end = this.previousEnd(keyword);
          if (this.isPunct(this.current(), ",")) {
            end = this.advance().end;
            continue;
          }
          break;
        }
        end = this.advance().end;
      }
      this.sink.clauses.push({
        clause: "values",
        part: this.sink.part,
        start,
        end,
        items: [],
        relations: [],
        keywordRange: { start: keyword.start, end: keyword.end }
      });
    }
    if (this.isWord(this.current(), "SELECT", "WITH")) {
      if (this.isWord(this.current(), "WITH")) {
        this.parseWith();
      }
      this.parseSelect();
    }
  }

  /** 解析 UPDATE */
  private parseUpdate(): void {
    this.advance();
    const relation = this.parseRelation("from");
    this.sink.clauses.push({
      clause: "from",
      part: this.sink.part,
      start: relation.start,
      end: relation.end,
      items: [],
      relations: [relation],
      keywordRange: { start: relation.start, end: relation.start }
    });
    if (this.isWord(this.current(), "SET")) {
      const keyword = this.advance();
      const items: SqlExpr[] = [];
      let guard = 0;
      while (!this.atEnd() && guard++ < 500) {
        if (this.isBoundary(this.current()) && !this.isWord(this.current(), "SET")) {
          break;
        }
        items.push(this.parseExpr());
        if (this.isPunct(this.current(), ",")) {
          this.advance();
          continue;
        }
        break;
      }
      const end = items.length ? items[items.length - 1].end : this.current().start;
      this.sink.clauses.push({
        clause: "set",
        part: this.sink.part,
        start: keyword.start,
        end,
        items,
        relations: [],
        keywordRange: { start: keyword.start, end: keyword.end }
      });
    }
    if (this.isWord(this.current(), "WHERE")) {
      this.parseConditionClause("where");
    }
  }

  /** 解析 DELETE */
  private parseDelete(): void {
    this.advance();
    this.matchWord("FROM");
    const relation = this.parseRelation("from");
    this.sink.clauses.push({
      clause: "from",
      part: this.sink.part,
      start: relation.start,
      end: relation.end,
      items: [],
      relations: [relation],
      keywordRange: { start: relation.start, end: relation.start }
    });
    if (this.isWord(this.current(), "WHERE")) {
      this.parseConditionClause("where");
    }
  }

  /** 解析 DDL（只识别对象名与视图定义，其余跳过） */
  private parseDdl(): void {
    this.advance();
    this.matchWord("OR");
    this.matchWord("REPLACE");
    this.matchWord("TEMPORARY");
    if (this.isWord(this.current(), "TABLE", "VIEW")) {
      this.advance();
      this.matchWord("IF");
      this.matchWord("NOT");
      this.matchWord("EXISTS");
      const relation = this.parseRelation("from");
      this.sink.clauses.push({
        clause: "from",
        part: this.sink.part,
        start: relation.start,
        end: relation.end,
        items: [],
        relations: [relation],
        keywordRange: { start: relation.start, end: relation.start }
      });
      if (this.matchWord("AS")) {
        if (this.isWord(this.current(), "SELECT")) {
          this.parseSelect();
        } else if (this.isWord(this.current(), "WITH")) {
          this.parseWith();
          this.parseSelect();
        }
      }
    }
  }

  /** 解析元数据类语句（SHOW / DESCRIBE / EXPLAIN 等） */
  private parseMetadataStatement(): void {
    this.advance();
    this.matchWord("FULL");
    this.matchWord("EXTENDED");
    this.matchWord("COLUMNS");
    this.matchWord("FIELDS");
    this.matchWord("TABLES");
    this.matchWord("FROM", "IN");
    if (this.current().kind === "word" || this.current().kind === "quoted") {
      const relation = this.parseRelation("from");
      this.sink.clauses.push({
        clause: "from",
        part: this.sink.part,
        start: relation.start,
        end: relation.end,
        items: [],
        relations: [relation],
        keywordRange: { start: relation.start, end: relation.start }
      });
    }
  }

  /** 跳过一对括号（含未闭合） */
  private skipBalancedParens(): void {
    let depth = 0;
    let guard = 0;
    while (!this.atEnd() && guard++ < 5000) {
      const token = this.advance();
      if (this.isPunct(token, "(")) {
        depth++;
      } else if (this.isPunct(token, ")")) {
        depth--;
        if (depth <= 0) {
          return;
        }
      }
    }
  }

  /**
   * 解析子查询语句（当前 token 必须是左括号）。
   * <p>子查询在同一 token 流内解析，节点区间沿用父语句坐标，避免偏移换算；
   * 子句写入独立的收集器，保证子查询内的表引用不会混入外层作用域。</p>
   *
   * @returns 子查询语句与其在父语句中的区间
   */
  private parseSubqueryStatement(): { statement: SqlStatement; start: number; end: number } {
    const open = this.advance();
    const outerSink = this.sink;
    const innerSink: ClauseSink = { clauses: [], ctes: [], part: 0 };
    this.sink = innerSink;
    if (this.isWord(this.current(), "WITH")) {
      this.parseWith();
    }
    if (this.isWord(this.current(), "SELECT")) {
      this.parseSelect();
    } else if (!this.atEnd() && !this.isPunct(this.current(), ")")) {
      // 非 SELECT 的子查询（如 VALUES）按表达式列表容错解析
      const items: SqlExpr[] = [];
      this.parseExprList(items, { allowComma: true, stopAtBoundary: false });
    }
    this.sink = outerSink;
    const close = this.current();
    let closed = false;
    let end = close.start;
    if (this.isPunct(close, ")")) {
      end = this.advance().end;
      closed = true;
    } else {
      this.report(open, "括号未闭合：缺少配对的 )", "unclosed-paren", "error");
    }
    const statement: SqlStatement = {
      kind: "select",
      clauses: innerSink.clauses,
      ctes: innerSink.ctes,
      issues: [],
      text: this.text,
      base: this.base,
      start: open.start,
      end
    };
    void closed;
    return { statement, start: open.start, end };
  }

  /** 解析表达式列表 */
  private parseExprList(
    sink: SqlExpr[],
    options: { allowComma: boolean; stopAtBoundary: boolean; allowOrderModifier?: boolean; allowAlias?: boolean }
  ): void {
    let guard = 0;
    while (!this.atEnd() && guard++ < 5000) {
      const token = this.current();
      if (options.stopAtBoundary && this.isBoundary(token)) {
        return;
      }
      if (this.isPunct(token, ")")) {
        return;
      }
      if (this.isPunct(token, ";")) {
        return;
      }
      const expr = this.parseExpr();
      // 投影别名（SELECT a AS x / SELECT a x）：只挂在表达式上，不改变表达式自身的名称
      if (options.allowAlias) {
        const aliasInfo = this.parseAlias();
        if (aliasInfo.alias) {
          expr.alias = aliasInfo.alias;
          expr.aliasRange = aliasInfo.range;
          expr.end = aliasInfo.range?.end ?? expr.end;
        }
      }
      sink.push(expr);
      if (options.allowOrderModifier) {
        this.matchWord("ASC", "DESC");
        // NULLS FIRST / LAST
        if (this.isWord(this.current(), "NULLS")) {
          this.advance();
          this.matchWord("FIRST", "LAST");
        }
      }
      if (options.allowComma && this.isPunct(this.current(), ",")) {
        this.advance();
        continue;
      }
      return;
    }
  }

  /** 解析表达式（Pratt） */
  private parseExpr(minPrecedence = 0): SqlExpr {
    let left = this.parsePrimary();
    let guard = 0;
    while (!this.atEnd() && guard++ < 2000) {
      const token = this.current();
      const operator = this.binaryOperator(token);
      if (!operator || operator.precedence < minPrecedence) {
        break;
      }
      const op = operator.op;
      this.advance();
      if (op === "between") {
        const low = this.parseExpr(operator.precedence + 1);
        const andToken = this.current();
        if (this.isWord(andToken, "AND")) {
          this.advance();
        }
        const high = this.parseExpr(operator.precedence + 1);
        left = {
          kind: "binary",
          name: "BETWEEN",
          start: left.start,
          end: high.end,
          children: [left, low, high]
        };
        continue;
      }
      if (op === "is") {
        let name = "IS";
        if (this.isWord(this.current(), "NOT")) {
          this.advance();
          name = "IS NOT";
        }
        const right = this.parseExpr(operator.precedence + 1);
        left = { kind: "binary", name, start: left.start, end: right.end, children: [left, right] };
        continue;
      }
      if (op === "in") {
        const right = this.parsePrimary();
        left = { kind: "binary", name: "IN", start: left.start, end: right.end, children: [left, right] };
        continue;
      }
      if (op === "::") {
        const right = this.parsePrimary();
        left = { kind: "binary", name: "::", start: left.start, end: right.end, children: [left, right] };
        continue;
      }
      const right = this.parseExpr(operator.precedence + 1);
      left = { kind: "binary", name: op.toUpperCase(), start: left.start, end: right.end, children: [left, right] };
    }
    return left;
  }

  /** 解析基础表达式 */
  private parsePrimary(): SqlExpr {
    const token = this.current();
    if (this.atEnd()) {
      return { kind: "unknown", start: token.start, end: token.start, children: [], incomplete: true };
    }
    if (token.kind === "word" && this.isWord(token, "NOT", "EXISTS")) {
      this.advance();
      const child = this.parseExpr(3);
      return {
        kind: "unary",
        name: token.value.toUpperCase(),
        start: token.start,
        end: child.end,
        children: [child]
      };
    }
    if (token.kind === "word" && this.isWord(token, "CASE")) {
      return this.parseCase();
    }
    if (token.kind === "number" || token.kind === "string") {
      this.advance();
      return { kind: "literal", name: token.text, start: token.start, end: token.end, children: [] };
    }
    if (token.kind === "word" && this.isWord(token, "NULL", "TRUE", "FALSE")) {
      this.advance();
      return { kind: "literal", name: token.value.toUpperCase(), start: token.start, end: token.end, children: [] };
    }
    if (this.isPunct(token, "(")) {
      return this.parseParenOrSubquery();
    }
    if (token.kind === "operator" && token.value === "*") {
      this.advance();
      return { kind: "star", name: "*", start: token.start, end: token.end, children: [] };
    }
    if (token.kind === "word" || token.kind === "quoted") {
      return this.parseNameExpr();
    }
    this.advance();
    this.reportUnexpected(token);
    return { kind: "unknown", start: token.start, end: token.end, children: [] };
  }

  /** 解析名称表达式：列引用 / 函数调用 */
  private parseNameExpr(): SqlExpr {
    const startToken = this.current();
    let nameToken = this.advance();
    let qualifier: string | undefined;
    while (this.isPunct(this.current(), ".")) {
      const next = this.peek(1);
      // 点后紧跟子句边界词（如 "SELECT u. FROM t" 的输入中间态）时结束名称解析，
      // 否则会把 FROM 当作列名吞掉，连带丢失整个 FROM 子句
      if (next.kind === "word" && CLAUSE_BOUNDARY_WORDS.has(next.value.toLowerCase())) {
        const dot = this.advance();
        return {
          kind: "column",
          qualifier: qualifier ? `${qualifier}.${nameToken.value}` : nameToken.value,
          name: "",
          start: startToken.start,
          end: dot.end,
          children: [],
          incomplete: true
        };
      }
      if (next.kind === "operator" && next.value === "*") {
        this.advance();
        this.advance();
        return {
          kind: "star",
          qualifier: qualifier ?? nameToken.value,
          name: "*",
          start: startToken.start,
          end: this.previousEnd(next),
          children: []
        };
      }
      if (next.kind !== "word" && next.kind !== "quoted") {
        break;
      }
      this.advance();
      qualifier = qualifier ? `${qualifier}.${nameToken.value}` : nameToken.value;
      nameToken = this.advance();
    }
    // 函数调用
    if (!qualifier && this.isPunct(this.current(), "(")) {
      return this.parseFunction(startToken, nameToken);
    }
    return {
      kind: "column",
      qualifier,
      name: nameToken.value,
      start: startToken.start,
      end: nameToken.end,
      children: []
    };
  }

  /** 解析函数调用 */
  private parseFunction(startToken: SqlToken, nameToken: SqlToken): SqlExpr {
    const open = this.advance();
    const args: SqlExpr[] = [];
    this.matchWord("DISTINCT", "ALL");
    let closed = false;
    let bodyEnd = open.end;
    let guard = 0;
    while (!this.atEnd() && guard++ < 2000) {
      const token = this.current();
      if (this.isPunct(token, ")")) {
        bodyEnd = token.start;
        closed = true;
        this.advance();
        break;
      }
      if (this.isPunct(token, ",")) {
        this.advance();
        continue;
      }
      const before = this.pos;
      args.push(this.parseExpr());
      if (this.pos === before) {
        this.advance();
      }
    }
    const end = closed ? this.previousEnd(nameToken) : this.current().start;
    return {
      kind: "function",
      name: nameToken.value,
      start: startToken.start,
      end,
      children: args,
      body: { start: open.end, end: bodyEnd },
      closed,
      incomplete: !closed
    };
  }

  /** 解析括号：子查询或表达式分组 */
  private parseParenOrSubquery(): SqlExpr {
    const open = this.current();
    // 预读首词判断子查询
    const next = this.peek(1);
    if (next.kind === "word" && this.isWord(next, "SELECT", "WITH")) {
      const sub = this.parseSubqueryStatement();
      return {
        kind: "subquery",
        start: open.start,
        end: sub.end,
        children: [],
        closed: true
      };
    }
    this.advance();
    const items: SqlExpr[] = [];
    let closed = false;
    let bodyEnd = this.current().start;
    let guard = 0;
    while (!this.atEnd() && guard++ < 2000) {
      const token = this.current();
      if (this.isPunct(token, ")")) {
        bodyEnd = token.start;
        closed = true;
        this.advance();
        break;
      }
      if (this.isPunct(token, ",")) {
        this.advance();
        continue;
      }
      const before = this.pos;
      items.push(this.parseExpr());
      if (this.pos === before) {
        this.advance();
      }
    }
    const end = closed ? this.previousEnd(open) : this.current().start;
    if (!closed) {
      this.issues.push({
        start: open.start,
        end: Math.max(end, open.end),
        message: "括号未闭合：缺少配对的 )",
        code: "unclosed-paren",
        severity: "error"
      });
    }
    return {
      kind: "paren",
      start: open.start,
      end,
      children: items,
      body: { start: open.end, end: Math.max(bodyEnd, open.end) },
      closed,
      incomplete: !closed
    };
  }

  /** 解析 CASE 表达式 */
  private parseCase(): SqlExpr {
    const startToken = this.advance();
    const children: SqlExpr[] = [];
    let end = startToken.end;
    let guard = 0;
    while (!this.atEnd() && guard++ < 2000) {
      const token = this.current();
      if (this.isWord(token, "END")) {
        end = this.advance().end;
        break;
      }
      if (this.isWord(token, "WHEN", "THEN", "ELSE")) {
        this.advance();
        const before = this.pos;
        children.push(this.parseExpr());
        if (this.pos === before) {
          this.advance();
        }
        continue;
      }
      if (this.isBoundary(token)) {
        break;
      }
      const before = this.pos;
      children.push(this.parseExpr());
      if (this.pos === before) {
        this.advance();
      }
    }
    return {
      kind: "case",
      start: startToken.start,
      end,
      children,
      incomplete: !this.isWord(this.tokens[this.pos - 1] ?? startToken, "END")
    };
  }
}

/**
 * 解析单条 SQL 语句。
 *
 * @param text 语句文本
 * @param dialect 方言配置
 * @param base 语句在脚本中的起始偏移（节点区间为语句内偏移）
 * @returns 解析结果
 */
export const parseSqlStatement = (text: string, dialect: SqlDialect, base = 0): SqlParseResult => {
  const parser = new SqlParser(text, dialect, base);
  return parser.parse();
};
