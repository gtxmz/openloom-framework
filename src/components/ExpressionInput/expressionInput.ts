/**
 * 通用表达式输入内核（纯函数，无 UI 依赖）
 * <p>面向"手写表达式"的输入即候选：识别光标所在标识符、按字段/运算符过滤候选、
 * 应用候选并回写光标、轻量结构校验（空值、引号、括号、残缺尾部）。
 * 与打印模板 formulaInput.ts 的差异：本内核不绑定「=函数名(参数)」语法，只按标识符边界切词，
 * 供工作流条件、计算字段、打印页眉页脚等场景共用。</p>
 */

/** 字段候选 */
export interface ExpressionFieldOption {
  /** 写入表达式的文本（字段键，如 amount、$user） */
  value: string;
  /** 中文显示名 */
  label: string;
  /** 分组（如「主表字段」「变量」），候选列表展示 */
  group?: string;
  /** 补充说明（如字段类型、取值口径），候选说明栏展示 */
  description?: string;
}

/** 运算符/关键字候选 */
export interface ExpressionOperatorOption {
  /** 写入表达式的文本（如 >、==、&&、IN、null） */
  value: string;
  /** 显示名（如「大于」） */
  label: string;
  /** 用法说明，候选说明栏展示 */
  description?: string;
}

/** 候选类型 */
export type ExpressionSuggestionKind = "field" | "operator";

/** 候选项（字段与运算符共用同一列表结构，便于键盘统一操作） */
export interface ExpressionSuggestion {
  /** 候选类型 */
  kind: ExpressionSuggestionKind;
  /** 写入表达式的文本 */
  value: string;
  /** 显示名 */
  label: string;
  /** 分组 */
  group?: string;
  /** 说明 */
  description?: string;
}

/** 候选来源 */
export interface ExpressionCandidateSources {
  /** 字段候选（主表字段、变量等） */
  fields?: ExpressionFieldOption[];
  /** 运算符与关键字候选 */
  operators?: ExpressionOperatorOption[];
}

/** 光标当前 token 解析结果 */
export interface ExpressionTokenState {
  /** token=正在输入标识符（需要出候选）；none=光标不在可替换词上（不出候选） */
  segment: "none" | "token";
  /** 当前 token 文本（可能为空，表示刚开始输入新词） */
  token: string;
  /** token 在文本中的起始下标（含前缀符时为其后一位） */
  tokenStart: number;
  /** token 结束下标（即光标位置） */
  tokenEnd: number;
  /** 光标是否位于未闭合的字符串字面量内（此时不提供候选） */
  inQuote: boolean;
}

/** 表达式校验结果 */
export interface ExpressionValidation {
  /** 是否通过结构校验 */
  ok: boolean;
  /** 失败原因（ok=true 时为空串），可直接展示 */
  message: string;
}

/** 标识符字符：字母、数字、下划线、$（系统变量）、点（字段路径）、中文 */
const IDENT_CHAR_PATTERN = /[A-Za-z0-9_$.\u4e00-\u9fa5]/;

/** 字符串引号字符 */
const QUOTE_CHARS = new Set(["'", '"']);

/** 光标前视为"开始新词"的字符（运算符、括号、逗号、冒号、问号、空白） */
const TOKEN_BREAK_PATTERN = /[(\[,:?!&|=<>+\-*/%]/;

/** 二元运算符（用于尾部残缺判断；不含 '-' 与 '!'，避免误报负数与取反） */
const TRAILING_OPERATOR_PATTERN = /(&&|\|\||==|!=|>=|<=|>|<|\*|\/|%|=|\+|IN|LIKE)\s*$/i;

/** 开头二元运算符（用于头部残缺判断；不含 '-' 与 '!'） */
const LEADING_OPERATOR_PATTERN = /^\s*(&&|\|\||==|!=|>=|<=|>|<|\*|\/|%|=)/;

/** 占位符模式的候选说明 */
export interface ExpressionTokenOptions {
  /**
   * 占位符前缀（如 "{"）：设置后在光标前查找未闭合的该前缀，
   * token 从前缀后开始，应用候选时自动补右花括号
   */
  prefix?: string;
  /** 占位符右闭合符（prefix 生效时使用，默认 "}"） */
  suffix?: string;
}

/**
 * 解析光标所在的可替换 token
 * <p>规则：光标位于字符串字面量内不出候选；以数字开头视为字面量不出候选；
 * token 为空时仅当光标前是运算符/括号/逗号等分隔符（即正在开始新词）才出候选。</p>
 * @param text 表达式文本
 * @param caret 光标位置（缺省取末尾）
 * @param options 占位符模式选项（页眉页脚等 `{字段}` 语法使用）
 * @returns 解析结果
 */
export function parseExpressionToken(
  text: string,
  caret?: number,
  options?: ExpressionTokenOptions
): ExpressionTokenState {
  const source = String(text ?? "");
  const pos = Math.max(0, Math.min(Number(caret ?? source.length) || 0, source.length));
  // 占位符模式：从前缀开始算 token，避免把 {amount} 拆成普通标识符
  const prefix = options?.prefix;
  if (prefix) {
    const open = source.lastIndexOf(prefix, pos - 1);
    const close = open >= 0 ? source.indexOf(options?.suffix ?? "}", open + 1) : -1;
    if (open >= 0 && (close < 0 || close >= pos)) {
      return {
        segment: "token",
        token: source.slice(open + prefix.length, pos),
        tokenStart: open + prefix.length,
        tokenEnd: pos,
        inQuote: false
      };
    }
    return { segment: "none", token: "", tokenStart: pos, tokenEnd: pos, inQuote: false };
  }
  // 1. 扫描光标前文本，判断是否处于未闭合的字符串内
  let quote: string | null = null;
  for (let i = 0; i < pos; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (QUOTE_CHARS.has(ch)) quote = ch;
  }
  if (quote) return { segment: "none", token: "", tokenStart: pos, tokenEnd: pos, inQuote: true };
  // 2. 向左取连续标识符字符
  let start = pos;
  while (start > 0 && IDENT_CHAR_PATTERN.test(source[start - 1])) start--;
  const token = source.slice(start, pos);
  // 数字/日期字面量不提供候选
  if (token && /^\d/.test(token)) {
    return { segment: "none", token, tokenStart: start, tokenEnd: pos, inQuote: false };
  }
  // 3. token 为空时，只有前一位是分隔符才视为"开始新词"
  if (!token) {
    const prevChar = source.slice(0, pos).trimEnd().slice(-1);
    const startsNew = !prevChar || TOKEN_BREAK_PATTERN.test(prevChar);
    if (!startsNew) return { segment: "none", token: "", tokenStart: pos, tokenEnd: pos, inQuote: false };
  }
  return { segment: "token", token, tokenStart: start, tokenEnd: pos, inQuote: false };
}

/**
 * 生成候选列表
 * <p>字段在前、运算符在后；前缀命中优先于包含命中；最多 60 条。</p>
 * @param state 解析结果
 * @param sources 候选来源
 * @returns 候选列表
 */
export function buildExpressionSuggestions(
  state: ExpressionTokenState,
  sources: ExpressionCandidateSources
): ExpressionSuggestion[] {
  if (state.segment !== "token") return [];
  const keyword = state.token.trim().toLowerCase();
  const matched = (text: string) => !keyword || text.toLowerCase().includes(keyword);
  const score = (text: string) => (keyword && text.toLowerCase().startsWith(keyword) ? 0 : 1);
  const fields = (sources.fields ?? [])
    .filter(item => matched(item.value) || matched(item.label))
    .sort((a, b) => score(a.value) - score(b.value))
    .slice(0, 20)
    .map(item => ({
      kind: "field" as const,
      value: item.value,
      label: item.label,
      group: item.group,
      description: item.description
    }));
  const operators = (sources.operators ?? [])
    .filter(item => matched(item.value) || matched(item.label))
    .sort((a, b) => score(a.value) - score(b.value))
    .slice(0, 20)
    .map(item => ({
      kind: "operator" as const,
      value: item.value,
      label: item.label,
      description: item.description
    }));
  return [...fields, ...operators].slice(0, 60);
}

/**
 * 应用候选：替换当前 token 并返回新光标位置
 * <p>运算符后自动补一个空格；占位符模式自动补右闭合符（已有则不重复）。</p>
 * @param text 原表达式文本
 * @param state 解析结果（须来自同一文本与光标）
 * @param suggestion 选中的候选
 * @param options 占位符模式选项（须与解析时一致）
 * @returns 新文本与新光标位置
 */
export function applyExpressionSuggestion(
  text: string,
  state: ExpressionTokenState,
  suggestion: ExpressionSuggestion,
  options?: ExpressionTokenOptions
): { text: string; caret: number } {
  const source = String(text ?? "");
  const suffix = options?.prefix ? options.suffix ?? "}" : "";
  let inserted = suggestion.value;
  if (suffix) {
    const alreadyClosed = source.slice(state.tokenEnd).startsWith(suffix);
    inserted = alreadyClosed ? inserted : `${inserted}${suffix}`;
  } else if (suggestion.kind === "operator") {
    inserted = `${inserted} `;
  }
  const next = source.slice(0, state.tokenStart) + inserted + source.slice(state.tokenEnd);
  return { text: next, caret: state.tokenStart + inserted.length };
}

/**
 * 结构校验（前端轻量，不做语义求值）
 * <p>拦截：空表达式、字符串引号未闭合、括号（圆括号/方括号）不匹配、开头或末尾残缺运算符。
 * 字段是否存在等语义问题仍由后端发布校验负责。</p>
 * @param text 表达式文本
 * @param options 占位符模式选项（prefix 设置时校验占位符是否闭合）
 * @returns 校验结果
 */
export function validateExpression(text: string, options?: ExpressionTokenOptions): ExpressionValidation {
  const value = String(text ?? "").trim();
  if (!value) return { ok: false, message: "请输入表达式" };
  if (options?.prefix) {
    const open = value.split(options.prefix).length - 1;
    const close = value.split(options.suffix ?? "}").length - 1;
    if (open !== close) return { ok: false, message: `占位符未闭合：每个 ${options.prefix} 需要对应一个 ${options.suffix ?? "}"}` };
    return { ok: true, message: "" };
  }
  let quote: string | null = null;
  const stack: string[] = [];
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (QUOTE_CHARS.has(ch)) {
      quote = ch;
      continue;
    }
    if (ch === "(" || ch === "[") {
      stack.push(ch);
      continue;
    }
    if (ch === ")" || ch === "]") {
      const expected = ch === ")" ? "(" : "[";
      if (stack.pop() !== expected) return { ok: false, message: "括号不匹配：请检查圆括号与方括号是否成对" };
    }
  }
  if (quote) return { ok: false, message: "字符串引号未闭合" };
  if (stack.length) return { ok: false, message: "括号未闭合：请补齐右侧括号" };
  if (TRAILING_OPERATOR_PATTERN.test(value)) return { ok: false, message: "表达式不完整：结尾缺少操作数" };
  if (LEADING_OPERATOR_PATTERN.test(value)) return { ok: false, message: "表达式不完整：开头缺少操作数" };
  return { ok: true, message: "" };
}
