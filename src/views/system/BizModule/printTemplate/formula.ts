/**
 * 打印模板公式注册表与表达式求值
 * <p>单元格文本以 "=" 开头（其前可空白）即为公式，支持完整表达式：
 * 数字 / 字符串 / 布尔字面量、主表字段、明细字段路径（子表编码.字段）、
 * 单元格引用（A1 / $A$1）与区间（A1:B5）、四则运算与括号、一元负号、
 * 内置聚合函数（SUM/COUNT/AVG/MIN/MAX）与业务注册函数；函数参数本身可以是表达式并支持嵌套。
 * 不支持比较运算符与字符串拼接。</p>
 * <p>内置聚合与业务注册函数共用同一注册表，业务经 createOpenloomApp({ printFormulas }) 扩展，
 * 设计器下拉自动出现。注册项须提供 description（公式说明）与 params（参数说明），
 * 设计器据此生成说明面板、参数占位与参数候选，缺失则启动期报错。</p>
 * <p>本文件不依赖任何 UI/编辑器模块，供 install.ts 启动期静态注册。</p>
 */

/** 公式求值上下文（业务注册函数的 ctx） */
export interface PrintFormulaContext {
  /** 渲染数据（主表字段 + 以子表编码为键的明细数组，与 renderPrintData.data 一致） */
  data: Record<string, any>;
  /** 当前明细行（明细模板行渲染时有值，供字段路径取当前行值） */
  row?: Record<string, any>;
  /** 单元格取值器：A1 坐标 → 该单元格显示文本（设计期模板坐标），无值返回 null */
  readCell?: (ref: string) => string | number | null | undefined;
  /** 取字段列：items.amount → 明细每行的值数组；amount → [主表值] */
  column(path: string): any[];
  /** 解析单个参数：字面量 / 字段路径（行上下文优先）/ 普通表达式 */
  resolve(arg: string): any;
}

/** 公式求值上下文（公开入口 evaluatePrintFormula 的第二参新形态） */
export interface PrintFormulaEvalContext {
  /** 渲染数据（主表字段 + 子表数组） */
  data: Record<string, any>;
  /** 当前明细行（明细行上下文，字段路径取当前行值） */
  row?: Record<string, any>;
  /** 单元格取值器：A1 坐标 → 该单元格显示文本，可返回 string/number 或 null */
  readCell?: (ref: string) => string | number | null | undefined;
}

/** 公式参数说明（设计器参数占位、参数说明列表与公式签名共同的数据源） */
export interface PrintFormulaParam {
  /** 参数名（如「明细字段」「税率」），说明列表展示 */
  name: string;
  /** 参数说明（如「明细表字段路径，格式：子表编码.字段」），编辑器占位与说明列表展示 */
  desc: string;
  /** 是否可选：可选参数可留空，说明列表标注「可选」 */
  optional?: boolean;
  /** 示例值（如 items.amount、0.13），参数占位优先使用 */
  example?: string;
}

/** 打印模板公式定义 */
export interface PrintFormulaDefinition {
  /** 函数名（大小写不敏感，注册后统一大写；正则 ^[A-Za-z][A-Za-z0-9_]{0,31}$） */
  name: string;
  /** 设计器「公式函数」下拉显示名 */
  label: string;
  /** 公式说明（必填）：用途与计算口径，设计器公式说明面板展示 */
  description: string;
  /** 参数说明（必填，无参函数传空数组）：驱动编辑器参数占位、参数说明列表与公式签名 */
  params: PrintFormulaParam[];
  /** 示例公式（可选），如 "=SUM(items.amount)"，说明面板展示 */
  example?: string;
  /** 求值：args 为各参数的原始表达式文本（已去首尾空白），返回显示文本（number 自动转字符串） */
  evaluate(args: string[], ctx: PrintFormulaContext): string | number;
}

/** 函数名合法格式 */
const FORMULA_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

/** 字段路径格式：amount / items.amount / items.extra.amount（标识符段以 . 分隔） */
const FORMULA_FIELD_PATTERN = /^[A-Za-z_\u4e00-\u9fa5][A-Za-z0-9_\u4e00-\u9fa5]*(\.[A-Za-z0-9_\u4e00-\u9fa5]+)*$/;

/** 内置聚合函数（参数可以是字段列、区间或任意表达式） */
const AGGREGATE_FUNCTIONS = new Set(["SUM", "COUNT", "AVG", "MIN", "MAX"]);

/** 单元格地址格式：A1 / $A$1 / a1（字母 1-3 位 + 行号） */
const CELL_REF_PATTERN = /^\$?([A-Za-z]{1,3})\$?(\d+)$/;

/** 公式语法错误（解析阶段抛出，对外统一转中文提示） */
class FormulaSyntaxError extends Error {}

/** 公式求值错误（求值阶段抛出，对外回退 null） */
class FormulaEvalError extends Error {}

/** 循环引用错误（求值栈中同一坐标重复出现） */
class CircularFormulaError extends Error {}

/** 单元格坐标（0 基行列，供单元格引用与区间使用） */
interface CellPosition {
  /** 0 基行号 */
  row: number;
  /** 0 基列号 */
  col: number;
}

/**
 * 0 基行列转 A1 坐标
 * @param row 0 基行号
 * @param col 0 基列号
 * @returns A1 形式的坐标（如 0,0 → A1；9,26 → AA10）
 * @throws 无（非法入参按 0 处理）
 */
export function toCellRef(row: number, col: number): string {
  const safeRow = Math.max(0, Math.floor(Number(row) || 0));
  const safeCol = Math.max(0, Math.floor(Number(col) || 0));
  let letters = "";
  let rest = safeCol;
  while (rest >= 0) {
    letters = String.fromCharCode(65 + (rest % 26)) + letters;
    rest = Math.floor(rest / 26) - 1;
  }
  return `${letters}${safeRow + 1}`;
}

/**
 * 解析 A1 坐标（支持 $ 前缀与大小写）
 * @param ref 单元格地址，如 A1、$A$1、aa10
 * @returns 0 基行列；格式不合法返回 null
 * @throws 无
 */
export function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = CELL_REF_PATTERN.exec(String(ref ?? "").trim());
  if (!match) return null;
  let col = 0;
  for (const ch of match[1].toUpperCase()) {
    col = col * 26 + (ch.charCodeAt(0) - 64);
  }
  const row = Number(match[2]) - 1;
  if (!Number.isFinite(row) || row < 0 || col < 1) return null;
  return { row, col: col - 1 };
}

/** 词法记号类型 */
type FormulaTokenType = "number" | "string" | "word" | "operator" | "lparen" | "rparen" | "comma" | "colon" | "eof";

/** 词法记号 */
interface FormulaToken {
  /** 记号类型 */
  type: FormulaTokenType;
  /** 原文 */
  text: string;
  /** 起始偏移 */
  start: number;
  /** 结束偏移（不含） */
  end: number;
  /** 数字字面量值 */
  numberValue?: number;
  /** 字符串字面量值（不含引号） */
  stringValue?: string;
  /** 单元格坐标（word 命中 A1 时） */
  cell?: CellPosition;
}

/** 表达式语法树节点 */
type FormulaNode =
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "field"; path: string }
  | { kind: "cell"; ref: string; row: number; col: number }
  | { kind: "range"; from: CellPosition; to: CellPosition; ref: string }
  | { kind: "unary"; operator: "-"; operand: FormulaNode }
  | { kind: "binary"; operator: "+" | "-" | "*" | "/"; left: FormulaNode; right: FormulaNode }
  | { kind: "call"; name: string; args: FormulaNode[]; rawArgs: string[] };

/** 词法分析：把 "=" 之后的表达式拆成记号 */
function tokenizeFormula(body: string): FormulaToken[] {
  const tokens: FormulaToken[] = [];
  const length = body.length;
  let index = 0;
  while (index < length) {
    const ch = body[index];
    if (/\s/.test(ch)) {
      index++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const start = index;
      index++;
      let value = "";
      let closed = false;
      while (index < length) {
        if (body[index] === ch) {
          index++;
          closed = true;
          break;
        }
        value += body[index++];
      }
      if (!closed) throw new FormulaSyntaxError("字符串缺少右引号");
      tokens.push({ type: "string", text: body.slice(start, index), start, end: index, stringValue: value });
      continue;
    }
    if (/\d/.test(ch) || (ch === "." && /\d/.test(body[index + 1] ?? ""))) {
      const start = index;
      let seenDot = ch === ".";
      index++;
      while (index < length) {
        const next = body[index];
        if (/\d/.test(next)) {
          index++;
          continue;
        }
        if (next === "." && !seenDot) {
          seenDot = true;
          index++;
          continue;
        }
        break;
      }
      const raw = body.slice(start, index);
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new FormulaSyntaxError(`数字「${raw}」格式不正确`);
      tokens.push({ type: "number", text: raw, start, end: index, numberValue: value });
      continue;
    }
    if (/[A-Za-z_$\u4e00-\u9fa5]/.test(ch)) {
      const start = index;
      index++;
      while (index < length && /[A-Za-z0-9_$.\u4e00-\u9fa5]/.test(body[index])) index++;
      const raw = body.slice(start, index);
      const token: FormulaToken = { type: "word", text: raw, start, end: index };
      const cell = parseCellRef(raw);
      if (cell) token.cell = cell;
      tokens.push(token);
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ type: "operator", text: ch, start: index, end: index + 1 });
      index++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen", text: ch, start: index, end: index + 1 });
      index++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", text: ch, start: index, end: index + 1 });
      index++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma", text: ch, start: index, end: index + 1 });
      index++;
      continue;
    }
    if (ch === ":") {
      tokens.push({ type: "colon", text: ch, start: index, end: index + 1 });
      index++;
      continue;
    }
    if (ch === "=" || ch === "<" || ch === ">") {
      throw new FormulaSyntaxError("不支持比较运算符（=、<、>），公式只做数值计算");
    }
    if (ch === "&") {
      throw new FormulaSyntaxError("不支持字符串拼接运算符 &");
    }
    throw new FormulaSyntaxError(`存在非法字符「${ch}」`);
  }
  tokens.push({ type: "eof", text: "", start: length, end: length });
  return tokens;
}

/** 递归下降语法分析器 */
class FormulaParser {
  private index = 0;

  /**
   * @param tokens 词法记号（末位为 eof）
   * @param source 表达式原文（用于提取业务函数的原始参数文本）
   */
  constructor(
    private readonly tokens: FormulaToken[],
    private readonly source: string
  ) {}

  /** 当前记号 */
  private get current(): FormulaToken {
    return this.tokens[this.index];
  }

  /** 上一个已消费的记号（用于计算参数原文结束位置） */
  private get previous(): FormulaToken {
    return this.tokens[Math.max(0, this.index - 1)];
  }

  /** 是否已到表达式末尾 */
  get atEnd(): boolean {
    return this.current.type === "eof";
  }

  /** 消费当前记号 */
  private advance(): FormulaToken {
    return this.tokens[this.index++];
  }

  /** 断言当前记号类型 */
  private expect(type: FormulaTokenType, message: string): FormulaToken {
    if (this.current.type !== type) throw new FormulaSyntaxError(message);
    return this.advance();
  }

  /** 解析完整表达式（加减） */
  parseExpression(): FormulaNode {
    return this.parseAdditive();
  }

  /** 加减层 */
  private parseAdditive(): FormulaNode {
    let left = this.parseMultiplicative();
    while (this.current.type === "operator" && (this.current.text === "+" || this.current.text === "-")) {
      const operator = this.advance().text as "+" | "-";
      left = { kind: "binary", operator, left, right: this.parseMultiplicative() };
    }
    return left;
  }

  /** 乘除层 */
  private parseMultiplicative(): FormulaNode {
    let left = this.parseUnary();
    while (this.current.type === "operator" && (this.current.text === "*" || this.current.text === "/")) {
      const operator = this.advance().text as "*" | "/";
      left = { kind: "binary", operator, left, right: this.parseUnary() };
    }
    return left;
  }

  /** 一元正负号 */
  private parseUnary(): FormulaNode {
    if (this.current.type === "operator" && this.current.text === "-") {
      this.advance();
      return { kind: "unary", operator: "-", operand: this.parseUnary() };
    }
    if (this.current.type === "operator" && this.current.text === "+") {
      this.advance();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  /** 基本项：字面量 / 字段 / 单元格 / 区间 / 函数调用 / 括号 */
  private parsePrimary(): FormulaNode {
    const token = this.current;
    if (token.type === "number") {
      this.advance();
      return { kind: "number", value: token.numberValue ?? 0 };
    }
    if (token.type === "string") {
      this.advance();
      return { kind: "string", value: token.stringValue ?? "" };
    }
    if (token.type === "word") {
      const upper = token.text.toUpperCase();
      if (upper === "TRUE" || upper === "FALSE") {
        this.advance();
        return { kind: "boolean", value: upper === "TRUE" };
      }
      if (token.cell) {
        this.advance();
        if (this.current.type === "colon") {
          this.advance();
          const next = this.current;
          if (next.type !== "word" || !next.cell) {
            throw new FormulaSyntaxError("区间格式错误，应形如 A1:B5");
          }
          this.advance();
          return { kind: "range", from: token.cell, to: next.cell, ref: `${token.text}:${next.text}` };
        }
        return { kind: "cell", ref: token.text, row: token.cell.row, col: token.cell.col };
      }
      const next = this.tokens[this.index + 1];
      if (next?.type === "lparen") {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(token.text)) {
          throw new FormulaSyntaxError(`函数名「${token.text}」不合法`);
        }
        this.advance();
        return this.parseCall(token.text);
      }
      if (!FORMULA_FIELD_PATTERN.test(token.text)) {
        throw new FormulaSyntaxError(`字段路径「${token.text}」格式不正确`);
      }
      this.advance();
      return { kind: "field", path: token.text };
    }
    if (token.type === "lparen") {
      this.advance();
      const node = this.parseExpression();
      this.expect("rparen", "缺少右括号");
      return node;
    }
    if (token.type === "eof") throw new FormulaSyntaxError("表达式不完整");
    if (token.type === "colon") throw new FormulaSyntaxError("区间格式错误，应形如 A1:B5");
    throw new FormulaSyntaxError(`缺少运算符或操作数（附近为「${token.text || ")"}」）`);
  }

  /** 函数调用：参数本身可以是任意表达式 */
  private parseCall(name: string): FormulaNode {
    this.expect("lparen", "缺少左括号");
    const args: FormulaNode[] = [];
    const rawArgs: string[] = [];
    if (this.current.type !== "rparen") {
      while (true) {
        const start = this.current.start;
        const arg = this.parseExpression();
        args.push(arg);
        rawArgs.push(this.source.slice(start, this.previous.end).trim());
        if (this.current.type === "comma") {
          this.advance();
          continue;
        }
        break;
      }
    }
    this.expect("rparen", "缺少右括号");
    return { kind: "call", name, args, rawArgs };
  }
}

/**
 * 解析完整公式文本（含 "="）
 * @param text 单元格文本
 * @returns 解析结果：ok=true 携带语法树，否则携带中文错误信息
 * @throws 无（语法错误以 ok=false 返回）
 */
function parseFormulaText(text: string): { ok: true; node: FormulaNode } | { ok: false; message: string } {
  const value = String(text ?? "").trim();
  if (!value.startsWith("=")) {
    return { ok: false, message: "公式格式应为以 = 开头，如 =SUM(items.amount)" };
  }
  const body = value.slice(1).trim();
  if (!body) return { ok: false, message: "请在 = 后输入表达式，如 =SUM(items.amount)" };
  return parseFormulaBody(body);
}

/**
 * 解析 "=" 之后的表达式文本
 * @param body 表达式原文
 * @returns 解析结果：ok=true 携带语法树，否则携带中文错误信息
 * @throws 无（语法错误以 ok=false 返回）
 */
function parseFormulaBody(body: string): { ok: true; node: FormulaNode } | { ok: false; message: string } {
  try {
    const parser = new FormulaParser(tokenizeFormula(body), body);
    const node = parser.parseExpression();
    if (!parser.atEnd) throw new FormulaSyntaxError("缺少运算符：公式中存在多余内容");
    return { ok: true, node };
  } catch (error) {
    if (error instanceof FormulaSyntaxError) return { ok: false, message: error.message };
    throw error;
  }
}

/** 内置公式：与业务注册公式同表同接口，不设特权（说明与参数说明同样必填，供编辑器提示） */
const BUILTIN_FORMULAS: PrintFormulaDefinition[] = [
  {
    name: "SUM",
    label: "求和 SUM",
    description: "对明细字段或单元格区间求和，忽略空值与无法转为数字的值；无有效数值时输出空。参数也可以是表达式。",
    params: [{ name: "明细字段", desc: "明细表字段路径（子表编码.字段）、单元格区间或数值表达式", example: "items.amount" }],
    example: "=SUM(items.amount)",
    evaluate: (args, ctx) => {
      const numbers = toNumbers(ctx.column(args[0] ?? ""));
      return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) : "";
    }
  },
  {
    name: "COUNT",
    label: "计数 COUNT",
    description: "统计明细该字段非空的行数或区间内非空单元格数（不要求是数值），无数据时输出 0。",
    params: [{ name: "明细字段", desc: "明细表字段路径（子表编码.字段）、单元格区间或数值表达式", example: "items.amount" }],
    example: "=COUNT(items.amount)",
    evaluate: (args, ctx) =>
      ctx.column(args[0] ?? "").filter(value => value !== null && value !== undefined && value !== "").length
  },
  {
    name: "AVG",
    label: "平均值 AVG",
    description: "对明细字段或单元格区间求平均值，忽略空值与非数值项；无有效数值时输出空。",
    params: [{ name: "明细字段", desc: "明细表字段路径（子表编码.字段）、单元格区间或数值表达式", example: "items.amount" }],
    example: "=AVG(items.amount)",
    evaluate: (args, ctx) => {
      const numbers = toNumbers(ctx.column(args[0] ?? ""));
      if (!numbers.length) return "";
      return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
    }
  },
  {
    name: "MIN",
    label: "最小值 MIN",
    description: "取明细字段或单元格区间的最小值，忽略空值与非数值项；无有效数值时输出空。",
    params: [{ name: "明细字段", desc: "明细表字段路径（子表编码.字段）、单元格区间或数值表达式", example: "items.amount" }],
    example: "=MIN(items.amount)",
    evaluate: (args, ctx) => {
      const numbers = toNumbers(ctx.column(args[0] ?? ""));
      return numbers.length ? Math.min(...numbers) : "";
    }
  },
  {
    name: "MAX",
    label: "最大值 MAX",
    description: "取明细字段或单元格区间的最大值，忽略空值与非数值项；无有效数值时输出空。",
    params: [{ name: "明细字段", desc: "明细表字段路径（子表编码.字段）、单元格区间或数值表达式", example: "items.amount" }],
    example: "=MAX(items.amount)",
    evaluate: (args, ctx) => {
      const numbers = toNumbers(ctx.column(args[0] ?? ""));
      return numbers.length ? Math.max(...numbers) : "";
    }
  }
];

/** 数值化（先排除空值，再过滤非数值项，供内置数值汇总复用） */
function toNumbers(values: unknown[]): number[] {
  return values
    .filter(value => value !== null && value !== undefined && value !== "")
    .map(value => Number(value))
    .filter(value => Number.isFinite(value));
}

/** 注册表（键为函数名大写） */
const formulaRegistry = new Map<string, PrintFormulaDefinition>();

BUILTIN_FORMULAS.forEach(def => formulaRegistry.set(def.name, def));

/**
 * 校验并注册单个公式
 * @param def 业务注册的公式定义
 * @throws 名称非法/撞名/缺 evaluate/缺 label/缺 description/缺 params 或参数说明时抛错（启动期阻断）
 */
function registerOne(def: PrintFormulaDefinition): void {
  const name = String(def?.name ?? "").trim();
  if (!FORMULA_NAME_PATTERN.test(name)) {
    throw new Error(
      `[Openloom] 打印公式名称 "${name || "(空)"}" 不合法：须以字母开头，仅含字母/数字/下划线，长度 1-32`
    );
  }
  const upper = name.toUpperCase();
  if (formulaRegistry.has(upper)) {
    throw new Error(`[Openloom] 打印公式 "${upper}" 已被注册（含框架内置），禁止重复注册/覆盖`);
  }
  if (typeof def.evaluate !== "function") {
    throw new Error(`[Openloom] 打印公式 "${upper}" 缺少 evaluate 实现`);
  }
  if (!String(def.label ?? "").trim()) {
    throw new Error(`[Openloom] 打印公式 "${upper}" 缺少 label（设计器下拉显示名）`);
  }
  // 说明与参数说明是编辑器自动提醒的数据源，缺失则用户看不到用途与参数含义，注册期强制表态
  if (!String(def.description ?? "").trim()) {
    throw new Error(`[Openloom] 打印公式 "${upper}" 缺少 description（公式说明，设计器说明面板与提示展示）`);
  }
  if (!Array.isArray(def.params)) {
    throw new Error(`[Openloom] 打印公式 "${upper}" 缺少 params（参数说明数组，无参函数请传 []）`);
  }
  def.params.forEach((param, index) => {
    if (!String(param?.name ?? "").trim()) {
      throw new Error(`[Openloom] 打印公式 "${upper}" 第 ${index + 1} 个参数缺少 name（参数名）`);
    }
    if (!String(param?.desc ?? "").trim()) {
      throw new Error(`[Openloom] 打印公式 "${upper}" 的参数 "${param.name}" 缺少 desc（参数说明）`);
    }
  });
  formulaRegistry.set(upper, { ...def, name: upper });
}

/**
 * 注册业务自定义打印公式
 * 由 createOpenloomApp 在启动期同步调用，校验失败直接抛错阻断启动
 * @param defs createOpenloomApp({ printFormulas }) 载荷，未传时不做任何事
 * @throws 定义不合法时抛错（名称/撞名/缺实现/缺说明等）
 */
export function registerPrintFormulas(defs?: PrintFormulaDefinition[]): void {
  if (!defs?.length) return;
  defs.forEach(registerOne);
}

/**
 * 已注册公式列表（内置在前，业务注册按注册顺序追加），设计器下拉用
 * @returns 公式定义数组（副本）
 * @throws 无
 */
export function getPrintFormulaList(): PrintFormulaDefinition[] {
  return Array.from(formulaRegistry.values());
}

/**
 * 按名称取公式（大小写不敏感）
 * @param name 函数名
 * @returns 公式定义；未注册时 undefined
 * @throws 无
 */
export function getPrintFormula(name: string): PrintFormulaDefinition | undefined {
  return formulaRegistry.get(String(name ?? "").trim().toUpperCase());
}

/**
 * 生成公式签名（设计器说明面板展示）
 * <p>可选参数用方括号包裹，无参函数输出 "=FN()"。</p>
 * @param def 公式定义（注册表返回的定义，name 已统一大写）
 * @returns 形如 "=SUM(明细字段)" 的签名文本
 * @throws 无
 */
export function getPrintFormulaSignature(def: PrintFormulaDefinition): string {
  const args = def.params.map(param => (param.optional ? `[${param.name}]` : param.name)).join(", ");
  return `=${def.name}(${args})`;
}

/**
 * 生成参数输入框占位文本
 * <p>优先用首个参数的示例值，其次用参数说明；无参函数返回固定提示。</p>
 * @param def 公式定义
 * @returns 占位文本，如 "如：items.amount"
 * @throws 无
 */
export function getPrintFormulaArgHint(def: PrintFormulaDefinition): string {
  const first = def.params[0];
  if (!first) return "无参数，直接插入";
  return first.example ? `如：${first.example}` : first.desc;
}

/**
 * 是否形如公式文本（去空白后以 = 开头且有非空内容），不含语法与函数存在性判断
 * @param text 单元格文本
 * @returns 是否进入公式求值
 * @throws 无
 */
export function isPrintFormula(text: string): boolean {
  const value = String(text ?? "").trim();
  return value.startsWith("=") && value.slice(1).trim().length > 0;
}

/** 归一化求值上下文：兼容旧形态「直接传 data 对象」 */
function normalizeEvalContext(input?: Record<string, any> | PrintFormulaEvalContext): PrintFormulaEvalContext {
  if (!input) return { data: {} };
  const keys = Object.keys(input);
  const record = input as Record<string, any>;
  const wrapped =
    (typeof record.readCell === "function" || Object.prototype.hasOwnProperty.call(record, "row")) &&
    Object.prototype.hasOwnProperty.call(record, "data");
  const onlyWrapperKeys = keys.length > 0 && keys.every(key => key === "data" || key === "row" || key === "readCell");
  if (wrapped || (onlyWrapperKeys && typeof record.data === "object" && record.data !== null)) {
    return {
      data: (record.data ?? {}) as Record<string, any>,
      row: record.row as Record<string, any> | undefined,
      readCell: typeof record.readCell === "function" ? record.readCell : undefined
    };
  }
  return { data: record };
}

/** 求值环境（共享单元格栈、缓存与循环告警状态） */
interface FormulaEvalEnv extends PrintFormulaEvalContext {
  /** 正在求值的单元格坐标栈（检测循环引用） */
  cellStack: string[];
  /** 单元格结果缓存（同一坐标只求值一次） */
  cellCache: Map<string, unknown>;
  /** 循环引用是否已告警（每次顶层求值只告警一次） */
  circularWarned: boolean;
}

/** 按路径段读取对象属性（空值安全） */
function getPath(value: unknown, segments: string[]): unknown {
  let current: unknown = value;
  for (const segment of segments) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/** 对象（含嵌套路径）是否拥有该属性 */
function hasPath(value: unknown, segments: string[]): boolean {
  let current: unknown = value;
  for (const segment of segments) {
    if (current === null || typeof current !== "object") return false;
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return false;
    current = (current as Record<string, unknown>)[segment];
  }
  return true;
}

/**
 * 解析字段路径
 * <p>单段为主表字段（data.amount）；带点路径在明细行上下文（row 有值且含该字段）取当前行值，
 * 否则视为整列（子表数组 → 值数组），整列只允许作为聚合函数参数。</p>
 * @param path 字段路径，如 amount、items.amount
 * @param env 求值环境
 * @returns 字段值（可能是数组）；不存在时 undefined
 */
function resolveFieldValue(path: string, env: FormulaEvalEnv): unknown {
  const segments = String(path ?? "")
    .split(".")
    .filter(Boolean);
  if (!segments.length) return undefined;
  if (segments.length === 1) return env.data?.[segments[0]];
  const rest = segments.slice(1);
  if (env.row && hasPath(env.row, rest)) return getPath(env.row, rest);
  const sub = env.data?.[segments[0]];
  if (Array.isArray(sub)) return sub.map(item => getPath(item, rest));
  return getPath(sub, rest);
}

/** 取字段列（业务函数 ctx.column，保持旧语义：明细字段 → 整列值数组） */
function resolveColumn(path: string, data: Record<string, any>): any[] {
  const text = String(path ?? "").trim();
  if (!text) return [undefined];
  const dot = text.indexOf(".");
  if (dot > 0) {
    const sub = data?.[text.slice(0, dot)];
    const key = text.slice(dot + 1).split(".").filter(Boolean);
    if (Array.isArray(sub)) return sub.map(row => getPath(row, key));
    return [getPath(sub, key)];
  }
  return [data?.[text]];
}

/** 读取单元格值（带循环引用检测与缓存） */
function readCellValue(ref: string, env: FormulaEvalEnv): unknown {
  const position = parseCellRef(ref);
  if (!position) throw new FormulaEvalError(`单元格地址「${ref}」格式不正确`);
  const key = toCellRef(position.row, position.col);
  if (env.cellStack.includes(key)) throw new CircularFormulaError(key);
  if (env.cellCache.has(key)) return env.cellCache.get(key);
  if (typeof env.readCell !== "function") {
    throw new FormulaEvalError("缺少单元格取值器 readCell，无法解析单元格引用");
  }
  env.cellStack.push(key);
  try {
    const raw = env.readCell(key);
    let value: unknown = raw === null || raw === undefined ? "" : raw;
    // 取值器直接给出公式原文时继续求值（共享同一单元格栈，循环可被捕获）
    if (typeof value === "string" && isPrintFormula(value)) {
      const nested = parseFormulaText(value);
      if (nested.ok) value = evalNode(nested.node, env);
    }
    env.cellCache.set(key, value);
    return value;
  } finally {
    env.cellStack.pop();
  }
}

/** 读取区间值数组（按行优先展开） */
function readCellRange(node: Extract<FormulaNode, { kind: "range" }>, env: FormulaEvalEnv): unknown[] {
  const startRow = Math.min(node.from.row, node.to.row);
  const endRow = Math.max(node.from.row, node.to.row);
  const startCol = Math.min(node.from.col, node.to.col);
  const endCol = Math.max(node.from.col, node.to.col);
  const count = (endRow - startRow + 1) * (endCol - startCol + 1);
  if (count > 10000) throw new FormulaEvalError("区间过大，最多支持 10000 个单元格");
  const values: unknown[] = [];
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      values.push(readCellValue(toCellRef(row, col), env));
    }
  }
  return values;
}

/** 标量化：数组/区间只允许参与聚合，其余情况报错 */
function toScalarNumber(value: unknown): number {
  if (Array.isArray(value)) throw new FormulaEvalError("字段列或区间只能作为聚合函数的参数");
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "string") {
    const num = Number(value.trim());
    if (Number.isFinite(num)) return num;
    throw new FormulaEvalError(`「${value}」无法参与算术运算`);
  }
  throw new FormulaEvalError("该值无法参与算术运算");
}

/** 收集聚合函数单个参数的待汇总值（字段列/区间展开为数组） */
function collectAggregateValues(node: FormulaNode, env: FormulaEvalEnv): unknown[] {
  if (node.kind === "range") return readCellRange(node, env);
  const value = evalNode(node, env);
  return Array.isArray(value) ? value : [value];
}

/** 计算内置聚合函数结果 */
function computeAggregate(name: string, values: unknown[]): number | string {
  const filled = values.filter(value => value !== null && value !== undefined && value !== "");
  if (name === "COUNT") return filled.length;
  const numbers = filled.map(value => Number(value)).filter(value => Number.isFinite(value));
  if (!numbers.length) return "";
  if (name === "SUM") return numbers.reduce((sum, value) => sum + value, 0);
  if (name === "AVG") return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  if (name === "MIN") return Math.min(...numbers);
  if (name === "MAX") return Math.max(...numbers);
  return "";
}

/** 解析业务函数参数的原始文本（字面量 / 字段路径 / 普通表达式） */
function resolveBusinessArg(arg: string, env: FormulaEvalEnv): unknown {
  const text = String(arg ?? "").trim();
  if (!text) return undefined;
  if (/^-?\d+(\.\d+)?$/.test(text) || /^-?\.\d+$/.test(text)) return Number(text);
  const quoted = /^"(.*)"$|^'(.*)'$/.exec(text);
  if (quoted) return quoted[1] ?? quoted[2];
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === "true";
  if (FORMULA_FIELD_PATTERN.test(text)) {
    const value = resolveFieldValue(text, env);
    return Array.isArray(value) ? value[0] : value;
  }
  const parsed = parseFormulaBody(text);
  if (!parsed.ok) return undefined;
  const value = evalNode(parsed.node, env);
  return Array.isArray(value) ? value[0] : value;
}

/** 构造业务函数的上下文（保留 data/column/resolve，新增 row/readCell） */
function createBusinessContext(env: FormulaEvalEnv): PrintFormulaContext {
  return {
    data: env.data ?? {},
    row: env.row,
    readCell: env.readCell,
    column: path => resolveColumn(path, env.data ?? {}),
    resolve: arg => resolveBusinessArg(arg, env)
  };
}

/** 求值语法树 */
function evalNode(node: FormulaNode, env: FormulaEvalEnv): unknown {
  switch (node.kind) {
    case "number":
      return node.value;
    case "string":
      return node.value;
    case "boolean":
      return node.value;
    case "field":
      return resolveFieldValue(node.path, env);
    case "cell":
      return readCellValue(node.ref, env);
    case "range":
      throw new FormulaEvalError(`区间 ${node.ref} 只能作为聚合函数的参数`);
    case "unary":
      return -toScalarNumber(evalNode(node.operand, env));
    case "binary": {
      const left = toScalarNumber(evalNode(node.left, env));
      const right = toScalarNumber(evalNode(node.right, env));
      if (node.operator === "+") return left + right;
      if (node.operator === "-") return left - right;
      if (node.operator === "*") return left * right;
      if (right === 0) throw new FormulaEvalError("除数不能为 0");
      return left / right;
    }
    case "call": {
      const upper = node.name.toUpperCase();
      if (AGGREGATE_FUNCTIONS.has(upper)) {
        const values = node.args.flatMap(arg => collectAggregateValues(arg, env));
        return computeAggregate(upper, values);
      }
      const def = getPrintFormula(upper);
      if (!def) throw new FormulaEvalError(`未注册的函数 ${upper}`);
      return def.evaluate(node.rawArgs, createBusinessContext(env));
    }
    default:
      throw new FormulaEvalError("未知的表达式节点");
  }
}

/**
 * 结果格式化：数字消除浮点尾差（整数不带 .0），布尔输出 true/false，空值输出空串
 * @param value 求值结果
 * @returns 显示文本；非有限数字返回 null（按求值失败处理）
 * @throws 结果仍为数组时抛错（数组只能用于聚合）
 */
function formatFormulaValue(value: unknown): string | null {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return String(Math.round(value * 1e10) / 1e10);
  }
  if (Array.isArray(value)) throw new FormulaEvalError("数组只能用于聚合函数");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * 求值单元格公式
 * <p>第二参兼容旧形态（直接传 data 对象）与新形态 { data, row?, readCell? }；
 * readCell 返回单元格显示文本（设计期 A1 坐标），可返回 string/number 或 null。
 * 语法/求值异常返回 null（调用方回退原文）；循环引用返回 "#CIRCULAR" 并告警一次。</p>
 * @param text 单元格文本（须以 "=" 开头）
 * @param context 渲染数据或求值上下文
 * @returns 命中并成功时的显示文本；失败返回 null
 * @throws 无（异常内部消化为 null）
 */
export function evaluatePrintFormula(
  text: string,
  context?: Record<string, any> | PrintFormulaEvalContext
): string | null {
  const source = String(text ?? "");
  if (!isPrintFormula(source)) return null;
  const parsed = parseFormulaText(source);
  if (!parsed.ok) return null;
  const env: FormulaEvalEnv = {
    ...normalizeEvalContext(context),
    cellStack: [],
    cellCache: new Map<string, unknown>(),
    circularWarned: false
  };
  try {
    return formatFormulaValue(evalNode(parsed.node, env));
  } catch (error) {
    if (error instanceof CircularFormulaError) {
      if (!env.circularWarned) {
        env.circularWarned = true;
        console.warn(`[print-template] 检测到循环引用（${error.message}），该单元格输出 #CIRCULAR`);
      }
      return "#CIRCULAR";
    }
    if (error instanceof FormulaEvalError || error instanceof FormulaSyntaxError) {
      console.warn(`[print-template] 公式求值失败，按原文输出：${error.message}`);
      return null;
    }
    console.warn("[print-template] 公式求值异常，按原文输出", error);
    return null;
  }
}

/** 公式校验结果（编辑器写入前的准入检查） */
export interface PrintFormulaValidation {
  /** 是否可写入：语法正确、函数已注册、必填参数齐全 */
  ok: boolean;
  /** 失败原因（ok=true 时为空串），可直接展示给用户 */
  message: string;
}

/**
 * 静态检查语法树：未注册函数、必填参数、区间使用位置、聚合参数类型
 * @param node 语法树节点
 * @param rangeAllowed 当前节点是否允许为区间（仅聚合函数直接参数允许）
 * @returns 首个问题描述；无问题返回 null
 */
function checkFormulaNode(node: FormulaNode, rangeAllowed = false): string | null {
  switch (node.kind) {
    case "range":
      return rangeAllowed ? null : `区间 ${node.ref} 只能作为聚合函数（SUM/COUNT/AVG/MIN/MAX）的参数`;
    case "binary": {
      const left = checkFormulaNode(node.left);
      return left ?? checkFormulaNode(node.right);
    }
    case "unary":
      return checkFormulaNode(node.operand);
    case "call": {
      const upper = node.name.toUpperCase();
      const def = getPrintFormula(upper);
      if (!def) return `未注册的函数 ${upper}，请从候选列表选择`;
      const aggregate = AGGREGATE_FUNCTIONS.has(upper);
      for (const arg of node.args) {
        if (aggregate && arg.kind === "string") return `聚合函数 ${upper} 的参数不能是字符串常量`;
        const issue = checkFormulaNode(arg, aggregate);
        if (issue) return issue;
      }
      const missing = def.params.slice(node.args.length).find(param => !param.optional);
      if (missing) return `缺少参数「${missing.name}」：${missing.desc}`;
      return null;
    }
    default:
      return null;
  }
}

/**
 * 校验公式文本
 * <p>完整语法与注册校验：须以 = 开头、括号配对、函数已注册、必填参数齐全、
 * 区间只作为聚合函数参数；失败信息为中文，可直接展示给用户。</p>
 * @param text 公式文本
 * @returns 校验结果；失败时 message 为中文提示
 * @throws 无
 */
export function validatePrintFormula(text: string): PrintFormulaValidation {
  const value = String(text ?? "").trim();
  if (!value) return { ok: false, message: "请输入公式，以 = 开头" };
  if (!value.startsWith("=")) {
    return { ok: false, message: "公式格式应为以 = 开头，如 =SUM(items.amount)" };
  }
  const body = value.slice(1).trim();
  if (!body) return { ok: false, message: "请在 = 后输入表达式，如 =SUM(items.amount)" };
  const parsed = parseFormulaBody(body);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const issue = checkFormulaNode(parsed.node);
  if (issue) return { ok: false, message: issue };
  return { ok: true, message: "" };
}
