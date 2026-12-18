/**
 * 在线组件 SFC 符号索引
 * <p>Monaco 的 TS 语言服务不参与 vue-sfc 模型，Ctrl+点击跳转定义需要自建轻量索引：
 * 按块扫描 script 声明（变量/函数/类/导入/defineProps 键）、style 类选择器与 template 中的
 * class 用法，点击时按所在块把标识符解析到对应位置。</p>
 * <p>索引是纯文本计算结果，不依赖 Monaco，便于单测；调用方应按模型版本缓存。</p>
 */

export type SfcBlockKind = "template" | "script" | "style";

export interface SfcBlock {
  kind: SfcBlockKind;
  /** 块内容开始偏移（开标签之后） */
  start: number;
  /** 块内容结束偏移（闭标签之前） */
  end: number;
}

export interface ClassAttrSpan {
  start: number;
  end: number;
  /** 动态绑定（:class）允许表达式，静态 class 只含类名 */
  dynamic: boolean;
}

export interface SfcSymbolIndex {
  blocks: SfcBlock[];
  /** script 声明名 → 声明处偏移 */
  script: Map<string, number>;
  /** style 类选择器 → 声明处偏移 */
  css: Map<string, number>;
  /** template 中 class 属性里用到的类名 → 首次使用处偏移 */
  classUsages: Map<string, number>;
  classAttrSpans: ClassAttrSpan[];
}

export interface SfcDefinitionTarget {
  offset: number;
  length: number;
}

const SCRIPT_KEYWORDS = new Set([
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "delete",
  "do",
  "else",
  "export",
  "extends",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "return",
  "switch",
  "throw",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
  "await",
  "async",
  "this",
  "super",
  "true",
  "false",
  "null",
  "undefined"
]);

/** 扫描 SFC 顶层块：嵌套 `<template #slot>` 用栈计数，保证内层闭合只关闭内层 */
export function findSfcBlocks(text: string): SfcBlock[] {
  const blocks: SfcBlock[] = [];
  const openStack: Record<SfcBlockKind, number[]> = { template: [], script: [], style: [] };
  const blockRe = /<(\/?)(template|script|style)\b[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(text))) {
    const kind = match[2] as SfcBlockKind;
    if (match[1] === "/") {
      const start = openStack[kind].pop();
      if (start !== undefined) blocks.push({ kind, start, end: match.index });
    } else {
      openStack[kind].push(match.index + match[0].length);
    }
  }
  return blocks;
}

/** 取指定偏移处的标识符；class 名等场景需要允许短横线 */
export function extractWordAt(
  text: string,
  offset: number,
  allowDash = false
): { word: string; start: number } | null {
  const pattern = allowDash ? /[A-Za-z_$][\w$-]*/g : /[A-Za-z_$][\w$]*/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const start = match.index;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) return { word: match[0], start };
    if (start > offset) break;
  }
  return null;
}

/** 登记声明（同名只保留首次，避免后续赋值覆盖真实定义） */
function addSymbol(target: Map<string, number>, name: string, offset: number): void {
  if (!name || !/^[A-Za-z_$][\w$]*$/.test(name) || target.has(name)) return;
  target.set(name, offset);
}

/** 拆解解构左侧：`{ a, b: c, d = 1, ...rest }` / `[x, , y]` */
function destructuredNames(content: string): Array<{ name: string; index: number }> {
  const result: Array<{ name: string; index: number }> = [];
  let depth = 0;
  let partStart = 0;
  const parts: Array<{ text: string; index: number }> = [];
  for (let i = 0; i <= content.length; i++) {
    const ch = content[i];
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") depth--;
    if ((i === content.length || (ch === "," && depth === 0)) && i > partStart) {
      parts.push({ text: content.slice(partStart, i), index: partStart });
      partStart = i + 1;
    }
  }
  for (const part of parts) {
    const withoutDefault = part.text.replace(/=[\s\S]*$/, "").trim();
    const expression = withoutDefault.replace(/^\.\.\./, "").trim();
    const target = expression.includes(":") ? expression.slice(expression.lastIndexOf(":") + 1) : expression;
    const match = /[A-Za-z_$][\w$]*\s*$/.exec(target);
    if (!match || SCRIPT_KEYWORDS.has(match[0])) continue;
    const name = match[0];
    const index = content.indexOf(name, part.index);
    result.push({ name, index: index >= 0 ? index : part.index });
  }
  return result;
}

/** 定位与 `{` 配对的 `}`（跳过字符串与嵌套） */
function findMatchingBrace(source: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** 对象字面量/对象类型体内按顶层分隔符切分，保留每段在体内的起点 */
function splitTopLevelEntries(body: string): Array<{ text: string; index: number }> {
  const entries: Array<{ text: string; index: number }> = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  const isSeparator = (ch: string) => ch === "," || ch === ";" || ch === "\n";
  for (let i = 0; i <= body.length; i++) {
    const ch = body[i];
    if (i === body.length || (isSeparator(ch) && depth === 0)) {
      if (i > start) entries.push({ text: body.slice(start, i), index: start });
      start = i + 1;
      continue;
    }
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") depth--;
  }
  return entries;
}

/** 去掉条目开头的空白与注释，返回剩余文本及其偏移 */
function stripLeadingNoise(entry: string): { text: string; offset: number } {
  const matched = /^(?:\s+|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*/.exec(entry);
  const offset = matched ? matched[0].length : 0;
  return { text: entry.slice(offset), offset };
}

const KEY_WITH_TYPE_RE = /^\s*["']?([A-Za-z_$][\w$]*)["']?\??\s*:/;
const SHORTHAND_KEY_RE = /^([A-Za-z_$][\w$]*)\s*(?:[,=]|$)/;

/** 定位与 `<` 配对的 `>`，跳过字符串与箭头函数的 `=>` */
function findMatchingAngle(source: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "<") depth++;
    else if (ch === ">" && source[i - 1] !== "=") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** 从对象字面量/对象类型的 [open, close] 区间提取键 */
function collectObjectKeys(
  text: string,
  open: number,
  close: number,
  base: number,
  add: (name: string, offset: number) => void
): void {
  for (const entry of splitTopLevelEntries(text.slice(open + 1, close))) {
    const { text: entryText, offset } = stripLeadingNoise(entry.text);
    // 展开运算符与计算/索引签名的键名不是静态文本，跳过
    if (!entryText || entryText.startsWith("...") || entryText.startsWith("[")) continue;
    const key = KEY_WITH_TYPE_RE.exec(entryText)?.[1] ?? SHORTHAND_KEY_RE.exec(entryText)?.[1];
    if (!key || SCRIPT_KEYWORDS.has(key)) continue;
    add(key, base + open + 1 + entry.index + offset + entryText.indexOf(key));
  }
}

/**
 * defineProps 的键在 template 中可直接使用，登记为脚本符号
 * <p>支持三种写法：运行时对象（含 `{ hint }` 简写）、内联泛型对象
 * `defineProps<{ hint: string }>()`、数组形态；展开运算符、计算键、索引签名
 * 与命名类型（`defineProps<Props>()`）静态取不到键名，跳过。</p>
 */
function collectDefinePropsKeys(source: string, base: number, add: (name: string, offset: number) => void): void {
  const callRe = /\bdefineProps\s*/g;
  let match: RegExpExecArray | null;
  while ((match = callRe.exec(source))) {
    let i = match.index + match[0].length;
    while (/\s/.test(source[i] ?? "")) i++;

    if (source[i] === "<") {
      const close = findMatchingAngle(source, i);
      if (close < 0) continue;
      const generic = source.slice(i + 1, close);
      const braceStart = generic.indexOf("{");
      if (braceStart >= 0) {
        const braceEnd = findMatchingBrace(generic, braceStart);
        if (braceEnd > 0) collectObjectKeys(generic, braceStart, braceEnd, base + i + 1, add);
      }
      // 泛型后若还有运行时默认值对象（withDefaults 或普通调用），一并收录
      let j = close + 1;
      while (/\s/.test(source[j] ?? "")) j++;
      if (source[j] === "(") {
        let k = j + 1;
        while (/\s/.test(source[k] ?? "")) k++;
        if (source[k] === "{") {
          const end = findMatchingBrace(source, k);
          if (end > 0) collectObjectKeys(source, k, end, base, add);
        }
      }
      continue;
    }

    if (source[i] === "(") {
      let j = i + 1;
      while (/\s/.test(source[j] ?? "")) j++;
      if (source[j] === "{") {
        const end = findMatchingBrace(source, j);
        if (end > 0) collectObjectKeys(source, j, end, base, add);
      } else if (source[j] === "[") {
        const end = source.indexOf("]", j);
        if (end < 0) continue;
        const body = source.slice(j + 1, end);
        const stringRe = /["']([^"']+)["']/g;
        let item: RegExpExecArray | null;
        while ((item = stringRe.exec(body))) add(item[1], base + j + 1 + item.index + 1);
      }
    }
  }
}

/** 收集 script 块内的声明 */
function collectScriptSymbols(text: string, block: SfcBlock, out: Map<string, number>): void {
  const source = text.slice(block.start, block.end);
  const base = block.start;
  const add = (name: string, offset: number) => addSymbol(out, name, offset);

  const declarationRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g;
  let match: RegExpExecArray | null;
  while ((match = declarationRe.exec(source))) {
    const nameIndex = match[0].indexOf(match[1]);
    add(match[1], base + match.index + (nameIndex >= 0 ? nameIndex : 0));
  }

  const destructureRe = /\b(?:const|let|var)\s*([{[])([\s\S]*?)([}\]])\s*=/g;
  while ((match = destructureRe.exec(source))) {
    const contentStart = match.index + match[0].indexOf(match[2]);
    for (const item of destructuredNames(match[2])) add(item.name, base + contentStart + item.index);
  }

  const functionRe = /\bfunction\s+([A-Za-z_$][\w$]*)/g;
  while ((match = functionRe.exec(source))) {
    const nameIndex = match[0].indexOf(match[1]);
    add(match[1], base + match.index + (nameIndex >= 0 ? nameIndex : 0));
  }

  const classRe = /\bclass\s+([A-Za-z_$][\w$]*)/g;
  while ((match = classRe.exec(source))) {
    const nameIndex = match[0].indexOf(match[1]);
    add(match[1], base + match.index + (nameIndex >= 0 ? nameIndex : 0));
  }

  const namedImportRe = /\bimport\s*\{([^}]*)\}\s*from\s*["'][^"']+["']/g;
  while ((match = namedImportRe.exec(source))) {
    const contentStart = match.index + match[0].indexOf(match[1]);
    let searchFrom = 0;
    for (const part of match[1].split(",")) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const alias = /\bas\s+([A-Za-z_$][\w$]*)\s*$/.exec(cleaned);
      const name = alias ? alias[1] : (/^[A-Za-z_$][\w$]*/.exec(cleaned)?.[0] ?? "");
      const index = match[1].indexOf(name, searchFrom);
      if (index >= 0) searchFrom = index + name.length;
      add(name, base + contentStart + (index >= 0 ? index : 0));
    }
  }

  const defaultImportRe = /\bimport\s+([A-Za-z_$][\w$]*)\s*(?:,|from\s*["'])/g;
  while ((match = defaultImportRe.exec(source))) {
    const nameIndex = match[0].indexOf(match[1]);
    add(match[1], base + match.index + (nameIndex >= 0 ? nameIndex : 0));
  }

  const namespaceImportRe = /\bimport\s+\*\s+as\s+([A-Za-z_$][\w$]*)/g;
  while ((match = namespaceImportRe.exec(source))) {
    const nameIndex = match[0].indexOf(match[1]);
    add(match[1], base + match.index + (nameIndex >= 0 ? nameIndex : 0));
  }

  collectDefinePropsKeys(source, base, add);
}

/** 收集 style 块内的类选择器（只看选择器区，避免把声明值里的 `.png` 等误判成类名） */
function collectCssSymbols(text: string, block: SfcBlock, out: Map<string, number>): void {
  const source = text.slice(block.start, block.end);
  const selectorRe = /([^{};]+)\{/g;
  let match: RegExpExecArray | null;
  while ((match = selectorRe.exec(source))) {
    const selector = match[1];
    const classRe = /\.(-?[A-Za-z_][\w-]*)/g;
    let cls: RegExpExecArray | null;
    while ((cls = classRe.exec(selector))) {
      if (!out.has(cls[1])) out.set(cls[1], block.start + match.index + cls.index + 1);
    }
  }
}

/** 收集 template 中 class / :class 的值范围与类名用法 */
function collectTemplateSymbols(text: string, block: SfcBlock, index: SfcSymbolIndex): void {
  const source = text.slice(block.start, block.end);
  const base = block.start;
  const attrRe = /(^|\s)(:?class)\s*=\s*(["'])([\s\S]*?)\3/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(source))) {
    const attrName = match[2];
    const value = match[4];
    if (!value) continue;
    const valueStart = base + match.index + match[0].indexOf(match[3]) + 1;
    index.classAttrSpans.push({ start: valueStart, end: valueStart + value.length, dynamic: attrName === ":class" });

    const tokenRe = attrName === ":class" ? /["']([A-Za-z_][\w-]*)["']/g : /[A-Za-z_][\w-]*/g;
    let token: RegExpExecArray | null;
    while ((token = tokenRe.exec(value))) {
      const name = attrName === ":class" ? token[1] : token[0];
      const nameOffset = attrName === ":class" ? valueStart + token.index + 1 : valueStart + token.index;
      if (!index.classUsages.has(name)) index.classUsages.set(name, nameOffset);
    }
  }
}

/** 构建符号索引 */
export function buildSfcSymbolIndex(text: string): SfcSymbolIndex {
  const index: SfcSymbolIndex = {
    blocks: findSfcBlocks(text),
    script: new Map(),
    css: new Map(),
    classUsages: new Map(),
    classAttrSpans: []
  };
  for (const block of index.blocks) {
    if (block.kind === "script") collectScriptSymbols(text, block, index.script);
    else if (block.kind === "style") collectCssSymbols(text, block, index.css);
    else collectTemplateSymbols(text, block, index);
  }
  return index;
}

/** 解析指定偏移处的定义位置：template/script 查 script 声明，class 名查 style 选择器 */
export function resolveSfcDefinition(
  index: SfcSymbolIndex,
  text: string,
  offset: number
): SfcDefinitionTarget | null {
  const block = index.blocks.find(item => offset >= item.start && offset <= item.end);
  if (!block) return null;

  if (block.kind === "template") {
    const word = extractWordAt(text, offset, true);
    if (!word) return null;
    const inClassAttr = index.classAttrSpans.some(span => offset >= span.start && offset <= span.end);
    if (inClassAttr) {
      const cssOffset = index.css.get(word.word);
      if (cssOffset !== undefined) return { offset: cssOffset, length: word.word.length };
    }
    const scriptOffset = index.script.get(word.word);
    return scriptOffset !== undefined ? { offset: scriptOffset, length: word.word.length } : null;
  }

  if (block.kind === "style") {
    const word = extractWordAt(text, offset, true);
    if (!word) return null;
    const usageOffset = index.classUsages.get(word.word);
    return usageOffset !== undefined ? { offset: usageOffset, length: word.word.length } : null;
  }

  const word = extractWordAt(text, offset, false);
  if (!word || SCRIPT_KEYWORDS.has(word.word)) return null;
  const definitionOffset = index.script.get(word.word);
  return definitionOffset !== undefined ? { offset: definitionOffset, length: word.word.length } : null;
}
