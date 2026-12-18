/**
 * 轻量代码语法高亮器（WebStorm IntelliJ Light 配色，配合 .hl-* 样式类使用）
 * 逐字符扫描，识别注释、字符串、数字、关键字、函数调用、对象属性等
 */

const JS_KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "new",
  "this",
  "class",
  "extends",
  "implements",
  "interface",
  "package",
  "import",
  "export",
  "default",
  "from",
  "async",
  "await",
  "try",
  "catch",
  "throw",
  "finally",
  "typeof",
  "instanceof",
  "void",
  "delete",
  "in",
  "of",
  "yield"
]);

const JAVA_KEYWORDS = new Set([
  "abstract",
  "assert",
  "boolean",
  "break",
  "byte",
  "case",
  "catch",
  "char",
  "class",
  "const",
  "continue",
  "default",
  "do",
  "double",
  "else",
  "enum",
  "extends",
  "final",
  "finally",
  "float",
  "for",
  "goto",
  "if",
  "implements",
  "import",
  "instanceof",
  "int",
  "interface",
  "long",
  "native",
  "new",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "short",
  "static",
  "strictfp",
  "super",
  "switch",
  "synchronized",
  "this",
  "throw",
  "throws",
  "transient",
  "try",
  "void",
  "volatile",
  "while",
  "var",
  "record"
]);

const JAVA_COMMON_TYPES = new Set(["String", "Long", "Integer", "Boolean", "Double", "Object", "List", "Map", "Set"]);

const JS_LITERALS = new Set(["true", "false", "null", "undefined", "NaN", "Infinity"]);
const JAVA_LITERALS = new Set(["true", "false", "null"]);

const KEYWORDS: Record<HighlightLang, Set<string>> = { js: JS_KEYWORDS, java: JAVA_KEYWORDS };
const LITERALS: Record<HighlightLang, Set<string>> = { js: JS_LITERALS, java: JAVA_LITERALS };

export type HighlightLang = "js" | "java";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * 代码语法高亮，返回 HTML 片段（hl-comment/hl-string/hl-number/hl-keyword/hl-literal/hl-function/hl-property/hl-dot）
 *
 * @param code 源代码文本
 * @param lang 语言：js=JavaScript（页面设计器事件脚本）；java=Java（liquor-eval 业务/流程脚本）
 * @returns 高亮 HTML（v-html 使用）
 */
export function highlightCode(code: string, lang: HighlightLang): string {
  const keywords = KEYWORDS[lang];
  const literals = LITERALS[lang];
  const isIdChar = (c: string) => /[a-zA-Z_$\d]/.test(c);
  const result: string[] = [];
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      result.push(`<span class="hl-comment">${escapeHtml(code.slice(i, end))}</span>`);
      i = end;
      continue;
    }

    // Strings (double, single, template)
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      result.push(`<span class="hl-string">${escapeHtml(code.slice(i, j))}</span>`);
      i = j;
      continue;
    }

    // Numbers
    if (/\d/.test(ch) || (ch === "." && /\d/.test(next || ""))) {
      let j = i;
      while (j < code.length && /[\d.]/.test(code[j])) j++;
      result.push(`<span class="hl-number">${code.slice(i, j)}</span>`);
      i = j;
      continue;
    }

    // Identifiers / keywords
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i;
      while (j < code.length && isIdChar(code[j])) j++;
      const word = code.slice(i, j);
      let k = j;
      while (k < code.length && /\s/.test(code[k])) k++;

      if (keywords.has(word)) {
        result.push(`<span class="hl-keyword">${word}</span>`);
      } else if (literals.has(word)) {
        result.push(`<span class="hl-literal">${word}</span>`);
      } else if (lang === "java" && JAVA_COMMON_TYPES.has(word)) {
        result.push(`<span class="hl-literal">${word}</span>`);
      } else if (code[k] === "(") {
        result.push(`<span class="hl-function">${word}</span>`);
      } else if (i > 0 && code[i - 1] === ".") {
        result.push(`<span class="hl-property">${word}</span>`);
      } else {
        result.push(escapeHtml(word));
      }
      i = j;
      continue;
    }

    // Dot operator
    if (ch === ".") {
      result.push(`<span class="hl-dot">.</span>`);
      i++;
      continue;
    }

    // Default (punctuation, whitespace, etc.)
    result.push(escapeHtml(ch));
    i++;
  }

  return result.join("");
}
