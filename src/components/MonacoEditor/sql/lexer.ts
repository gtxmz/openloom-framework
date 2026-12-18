/**
 * SQL 词法分析：产出词法单元、注释/字符串区间与词法级诊断。
 * <p>词法层不区分"关键字"与"标识符"，统一产出 word，由语法层按期望集解释，
 * 这样列名与关键字同名（如 index）时不会误判。</p>
 */

/** 词法单元类型 */
export type SqlTokenKind = "word" | "quoted" | "string" | "number" | "operator" | "punct" | "eof";

/** 词法单元 */
export interface SqlToken {
  /** 类型 */
  kind: SqlTokenKind;
  /** 原文（含定界符） */
  text: string;
  /** 标识符裸值（去掉定界符）；word 与原文一致，number/operator 同原文 */
  value: string;
  /** 起始偏移（含） */
  start: number;
  /** 结束偏移（不含） */
  end: number;
}

/** 词法/语法问题（供诊断使用） */
export interface SqlSyntaxIssue {
  /** 起始偏移（含） */
  start: number;
  /** 结束偏移（不含） */
  end: number;
  /** 展示消息 */
  message: string;
  /** 规则编码 */
  code: string;
  /** 严重级别 */
  severity: "error" | "warning";
}

/** 文本区间 */
export interface SqlRange {
  /** 起始偏移（含） */
  start: number;
  /** 结束偏移（不含） */
  end: number;
}

/** 词法分析结果 */
export interface SqlLexResult {
  /** 有效词法单元（不含空白、注释），末尾必有 eof */
  tokens: SqlToken[];
  /** 词法问题（引号未闭合等） */
  issues: SqlSyntaxIssue[];
  /** 单/双引号字符串区间（含未闭合），补全时需要判断光标是否位于字面量内 */
  stringRanges: SqlRange[];
  /** 注释区间（含未闭合） */
  commentRanges: SqlRange[];
}

/** 标识符起始字符：字母、下划线、中文 */
const IDENT_START_RE = /[A-Za-z_\u4e00-\u9fa5]/;

/** 标识符后续字符：字母、数字、下划线、美元符、中文 */
const IDENT_PART_RE = /[A-Za-z0-9_$\u4e00-\u9fa5]/;

/** 多字符操作符（按长度从长到短匹配） */
const MULTI_OPERATORS = ["->>", "<=>", "::", ":=", "<=", ">=", "<>", "!=", "||", "->", "&&"];

/** 单字符操作符 */
const SINGLE_OPERATORS = "=<>+-*/%!~&|^?";

/** 标点符号 */
const PUNCTUATIONS = "(),.;";

/**
 * 判断偏移是否落在任一区间内（含起点、不含终点）。
 *
 * @param ranges 区间列表
 * @param offset 偏移
 * @returns 是否命中
 */
export const inRanges = (ranges: SqlRange[], offset: number): boolean =>
  ranges.some(range => offset > range.start && offset <= range.end);

/**
 * 判断偏移是否落在任一区间内（不要求严格包含，用于"光标紧贴末尾"的场景）。
 *
 * @param ranges 区间列表
 * @param offset 偏移
 * @returns 是否命中
 */
export const touchesRanges = (ranges: SqlRange[], offset: number): boolean =>
  ranges.some(range => offset >= range.start && offset <= range.end);

/**
 * 对 SQL 文本做词法分析。
 *
 * @param sql 语句文本
 * @param bracketQuote 是否把方括号识别为标识符定界符（SQL Server）
 * @param hashComment 是否把 # 识别为行注释（MySQL）
 * @returns 词法结果
 */
export const lexSql = (sql: string, bracketQuote = false, hashComment = true): SqlLexResult => {
  const tokens: SqlToken[] = [];
  const issues: SqlSyntaxIssue[] = [];
  const stringRanges: SqlRange[] = [];
  const commentRanges: SqlRange[] = [];
  const length = sql.length;
  let index = 0;

  const pushToken = (kind: SqlTokenKind, start: number, end: number, value: string) => {
    tokens.push({ kind, text: sql.slice(start, end), value, start, end });
  };

  while (index < length) {
    const char = sql[index];
    const next = sql[index + 1];

    // 空白
    if (/\s/.test(char)) {
      index++;
      continue;
    }

    // 行注释 --
    if (char === "-" && next === "-") {
      const start = index;
      while (index < length && sql[index] !== "\n") {
        index++;
      }
      commentRanges.push({ start, end: index });
      continue;
    }

    // 行注释 #（MySQL）
    if (hashComment && char === "#") {
      const start = index;
      while (index < length && sql[index] !== "\n") {
        index++;
      }
      commentRanges.push({ start, end: index });
      continue;
    }

    // 块注释 /* */
    if (char === "/" && next === "*") {
      const start = index;
      index += 2;
      let closed = false;
      while (index < length) {
        if (sql[index] === "*" && sql[index + 1] === "/") {
          index += 2;
          closed = true;
          break;
        }
        index++;
      }
      if (!closed) {
        issues.push({
          start,
          end: length,
          message: "块注释未闭合：缺少结尾的 */",
          code: "unclosed-comment",
          severity: "error"
        });
      }
      commentRanges.push({ start, end: index });
      continue;
    }

    // 单引号字符串
    if (char === "'") {
      const start = index;
      index++;
      let closed = false;
      while (index < length) {
        if (sql[index] === "\\") {
          index += 2;
          continue;
        }
        if (sql[index] === "'") {
          if (sql[index + 1] === "'") {
            index += 2;
            continue;
          }
          index++;
          closed = true;
          break;
        }
        index++;
      }
      const end = Math.min(index, length);
      stringRanges.push({ start, end });
      if (!closed) {
        issues.push({
          start,
          end,
          message: "字符串字面量未闭合：缺少结尾的单引号",
          code: "unclosed-string",
          severity: "error"
        });
      }
      pushToken("string", start, end, sql.slice(start, end));
      continue;
    }

    // 双引号：按标识符定界符处理（各主流方言均支持双引号标识符）
    if (char === "\"") {
      const start = index;
      index++;
      let closed = false;
      while (index < length) {
        if (sql[index] === "\"") {
          if (sql[index + 1] === "\"") {
            index += 2;
            continue;
          }
          index++;
          closed = true;
          break;
        }
        index++;
      }
      const end = Math.min(index, length);
      stringRanges.push({ start, end });
      if (!closed) {
        issues.push({
          start,
          end,
          message: "标识符引号未闭合：缺少结尾的双引号",
          code: "unclosed-quote",
          severity: "error"
        });
      }
      const inner = sql.slice(start + 1, closed ? end - 1 : end);
      pushToken("quoted", start, end, inner.replace(/""/g, "\""));
      continue;
    }

    // 反引号标识符
    if (char === "`") {
      const start = index;
      index++;
      let closed = false;
      while (index < length) {
        if (sql[index] === "`") {
          if (sql[index + 1] === "`") {
            index += 2;
            continue;
          }
          index++;
          closed = true;
          break;
        }
        index++;
      }
      const end = Math.min(index, length);
      stringRanges.push({ start, end });
      if (!closed) {
        issues.push({
          start,
          end,
          message: "标识符引号未闭合：缺少结尾的反引号",
          code: "unclosed-quote",
          severity: "error"
        });
      }
      const inner = sql.slice(start + 1, closed ? end - 1 : end);
      pushToken("quoted", start, end, inner.replace(/``/g, "`"));
      continue;
    }

    // 方括号标识符（SQL Server）
    if (bracketQuote && char === "[") {
      const start = index;
      index++;
      let closed = false;
      while (index < length) {
        if (sql[index] === "]") {
          if (sql[index + 1] === "]") {
            index += 2;
            continue;
          }
          index++;
          closed = true;
          break;
        }
        index++;
      }
      const end = Math.min(index, length);
      stringRanges.push({ start, end });
      if (!closed) {
        issues.push({
          start,
          end,
          message: "标识符引号未闭合：缺少结尾的 ]",
          code: "unclosed-quote",
          severity: "error"
        });
      }
      const inner = sql.slice(start + 1, closed ? end - 1 : end);
      pushToken("quoted", start, end, inner.replace(/]]/g, "]"));
      continue;
    }

    // 数字
    if (/\d/.test(char) || (char === "." && /\d/.test(next ?? ""))) {
      const start = index;
      while (index < length && /[\d.]/.test(sql[index])) {
        index++;
      }
      pushToken("number", start, index, sql.slice(start, index));
      continue;
    }

    // 变量：SQL Server 的 @name / @@name，整段作为一个词，避免拆出无法识别的 "@"
    if (char === "@") {
      const start = index;
      index++;
      if (sql[index] === "@") {
        index++;
      }
      while (index < length && IDENT_PART_RE.test(sql[index])) {
        index++;
      }
      pushToken("word", start, index, sql.slice(start, index));
      continue;
    }

    // 标识符 / 关键字
    if (IDENT_START_RE.test(char)) {
      const start = index;
      index++;
      while (index < length && IDENT_PART_RE.test(sql[index])) {
        index++;
      }
      const text = sql.slice(start, index);
      pushToken("word", start, index, text);
      continue;
    }

    // 多字符操作符
    const multi = MULTI_OPERATORS.find(operator => sql.startsWith(operator, index));
    if (multi) {
      pushToken("operator", index, index + multi.length, multi);
      index += multi.length;
      continue;
    }

    // 标点
    if (PUNCTUATIONS.includes(char)) {
      pushToken("punct", index, index + 1, char);
      index++;
      continue;
    }

    // 单字符操作符
    if (SINGLE_OPERATORS.includes(char)) {
      pushToken("operator", index, index + 1, char);
      index++;
      continue;
    }

    // 其它未知字符：按操作符容错，避免死循环
    pushToken("operator", index, index + 1, char);
    index++;
  }

  tokens.push({ kind: "eof", text: "", value: "", start: length, end: length });
  return { tokens, issues, stringRanges, commentRanges };
};
