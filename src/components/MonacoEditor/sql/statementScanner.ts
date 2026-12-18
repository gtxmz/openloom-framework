/**
 * SQL 脚本语句切分：按分号切分，感知引号、定界符与注释。
 */

/** 单条语句在脚本中的位置与文本 */
export interface SqlStatementRange {
  /** 语句文本（已去掉首尾空白，不含结束分号） */
  text: string;
  /** 语句首字符在脚本中的偏移 */
  start: number;
  /** 语句结束偏移（不含；等于 start + text.length） */
  end: number;
}

/** 单词起始字符 */
const WORD_START_RE = /[A-Za-z_\u4e00-\u9fa5]/;

/** 单词后续字符 */
const WORD_PART_RE = /[A-Za-z0-9_$\u4e00-\u9fa5]/;

/** BEGIN 后跟这些词时是事务开始（BEGIN TRANSACTION/TRAN/...），不是语句块开始 */
const BEGIN_TRANSACTION_WORDS = new Set(["transaction", "tran", "distributed", "dialog", "conversation"]);

/**
 * 扫描脚本并按分号切分语句。
 *
 * @param script 脚本原文（可空）
 * @returns 语句范围列表（不含空语句）
 */
export const scanSqlStatements = (script: string | null | undefined): SqlStatementRange[] => {
  const text = script ?? "";
  const statements: SqlStatementRange[] = [];
  let start = 0;
  let current = "";
  let state: "normal" | "single" | "double" | "backtick" | "bracket" | "lineComment" | "blockComment" = "normal";
  // 块感知：BEGIN...END（IF/WHILE/TRY/存储过程体/匿名块）内的分号不拆句
  let blockDepth = 0;
  // CASE...END 表达式内的分号不拆句
  let caseDepth = 0;
  // 刚读到 BEGIN 但还没看到下一词：用于区分语句块与 BEGIN TRANSACTION / 单独的 BEGIN;
  let pendingBegin = 0;
  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) {
      const leading = current.length - current.trimStart().length;
      const offset = start + leading;
      statements.push({ text: trimmed, start: offset, end: offset + trimmed.length });
    }
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const next = text[index + 1];
    if (state === "lineComment") {
      current += char;
      if (char === "\n") {
        state = "normal";
      }
      continue;
    }
    if (state === "blockComment") {
      current += char;
      if (char === "*" && next === "/") {
        current += next;
        index++;
        state = "normal";
      }
      continue;
    }
    if (state === "single" || state === "double" || state === "backtick" || state === "bracket") {
      current += char;
      const closer = state === "single" ? "'" : state === "double" ? "\"" : state === "backtick" ? "`" : "]";
      if (state === "single" && char === "\\") {
        current += next ?? "";
        index++;
        continue;
      }
      if (char === closer) {
        // 连续两个定界符是转义，不结束
        if (next === closer) {
          current += next;
          index++;
          continue;
        }
        state = "normal";
      }
      continue;
    }
    if (char === "-" && next === "-") {
      current += char + next;
      index++;
      state = "lineComment";
      continue;
    }
    if (char === "/" && next === "*") {
      current += char + next;
      index++;
      state = "blockComment";
      continue;
    }
    if (char === "'") {
      current += char;
      state = "single";
      continue;
    }
    if (char === "\"") {
      current += char;
      state = "double";
      continue;
    }
    if (char === "`") {
      current += char;
      state = "backtick";
      continue;
    }
    if (char === "[") {
      current += char;
      state = "bracket";
      continue;
    }
    // 单词整读，用于跟踪 BEGIN/END/CASE 块深度（逐字符扫描无法判断关键字边界）
    if (WORD_START_RE.test(char)) {
      let end = index + 1;
      while (end < text.length && WORD_PART_RE.test(text[end])) {
        end++;
      }
      const word = text.slice(index, end).toLowerCase();
      current += text.slice(index, end);
      if (pendingBegin > 0) {
        if (BEGIN_TRANSACTION_WORDS.has(word)) {
          pendingBegin = 0;
        } else {
          blockDepth += pendingBegin;
          pendingBegin = 0;
        }
      }
      if (word === "begin") {
        pendingBegin += 1;
      } else if (word === "case") {
        caseDepth += 1;
      } else if (word === "end") {
        if (caseDepth > 0) {
          caseDepth -= 1;
        } else if (blockDepth > 0) {
          blockDepth -= 1;
        }
      }
      index = end - 1;
      continue;
    }
    if (char === ";") {
      // BEGIN 后紧跟分号是事务语句（MySQL/PostgreSQL 的 BEGIN;），不是块开始
      pendingBegin = 0;
      if (blockDepth > 0 || caseDepth > 0) {
        current += char;
        continue;
      }
      flush();
      current = "";
      start = index + 1;
      continue;
    }
    current += char;
  }
  flush();
  return statements;
};

/**
 * 定位光标所在的语句。
 * <p>光标落在语句末尾之后的空白区时，归入上一条语句（输入过程中最常见的"行尾空格"场景）；
 * 落在两条语句之间的空白/注释区时返回空语句并以光标为起点，避免把上一条语句的表引用带入。</p>
 *
 * @param script 脚本原文（可空）
 * @param offset 光标在脚本中的偏移
 * @returns 光标所在语句范围
 */
export const statementAtOffset = (script: string | null | undefined, offset: number): SqlStatementRange => {
  const text = script ?? "";
  const statements = scanSqlStatements(text);
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const hit = statements.find(statement => safeOffset >= statement.start && safeOffset <= statement.end);
  if (hit) {
    return hit;
  }
  // 语句结尾与光标之间只有空白：把这段空白并入语句，保证行尾补全仍有语法上下文
  const previous = [...statements].reverse().find(statement => statement.end <= safeOffset);
  if (previous) {
    const gap = text.slice(previous.end, safeOffset);
    if (gap.length > 0 && !gap.trim()) {
      return { text: text.slice(previous.start, safeOffset), start: previous.start, end: safeOffset };
    }
  }
  return { text: "", start: safeOffset, end: safeOffset };
};
