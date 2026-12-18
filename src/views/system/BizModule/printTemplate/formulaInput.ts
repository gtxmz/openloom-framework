/**
 * 打印模板公式输入解析（纯函数，供智能输入器与单测复用）
 * <p>职责：根据完整文本与光标位置判断当前输入段（函数名 / 第 N 个参数 / 非公式），
 * 产出候选列表与"选中候选后如何改写文本与光标"的结果。
 * 表达式模式下光标位于 "=" 之后（引号外）的任意位置都出候选：函数名、字段，
 * 以及调用方以 group="单元格" 传入的地址项；argIndex / definition / param 尽量指向最内层函数，
 * 供说明面板展示当前函数的当前参数。只做文本层解析，不涉 UI；语法判定与求值见 formula.ts。</p>
 */

import { getPrintFormula, getPrintFormulaList, type PrintFormulaDefinition, type PrintFormulaParam } from "./formula";

/** 字段候选（设计器把字段树拍平后传入） */
export interface FormulaFieldOption {
  /** 插入到公式里的路径：明细字段为「子表编码.字段key」，主表字段为「字段key」，单元格地址为 A1 */
  value: string;
  /** 字段中文名（单元格候选为地址本身） */
  label: string;
  /** 归属：明细表名称、「主表」或「单元格」 */
  group: string;
}

/** 候选类型 */
export type FormulaSuggestionKind = "function" | "field";

/** 候选项 */
export interface FormulaSuggestion {
  /** 候选类型 */
  kind: FormulaSuggestionKind;
  /** 插入文本（函数为函数名，字段为字段路径，单元格为 A1 地址） */
  value: string;
  /** 主展示文本 */
  label: string;
  /** 次要说明（函数说明 / 字段归属） */
  description?: string;
}

/** 光标所处输入段 */
export type FormulaInputSegment = "function" | "argument" | "none";

/** 公式输入解析结果 */
export interface FormulaInputState {
  /** 当前段：函数名段（表达式顶层）/ 参数段（未闭合函数调用内）/ 非公式输入 */
  segment: FormulaInputSegment;
  /** 函数名：function 段为已输入的标识符前缀，argument 段为最内层函数名 */
  functionName: string;
  /** argument 段命中的函数定义 */
  definition?: PrintFormulaDefinition;
  /** argument 段当前参数下标（从 0 开始，按未引用逗号计数） */
  argIndex: number;
  /** 当前参数定义（函数已注册且参数已声明时） */
  param?: PrintFormulaParam;
  /** 当前待替换 token 的起始位置（空 token 时为光标位置） */
  tokenStart: number;
  /** 当前待替换 token 的结束位置（即光标位置） */
  tokenEnd: number;
  /** 当前待替换 token 原文（空白输入时保留空白） */
  token: string;
}

/** 空解析结果 */
const EMPTY_STATE: FormulaInputState = {
  segment: "none",
  functionName: "",
  argIndex: 0,
  tokenStart: 0,
  tokenEnd: 0,
  token: ""
};

/** 未闭合括号帧：记录函数名、最近分隔符与当前参数下标 */
interface InputFrame {
  /** 函数名（分组括号为 undefined） */
  name?: string;
  /** 左括号位置 */
  open: number;
  /** 最近一次分隔符位置（左括号 / 逗号 / 运算符），用于确定 token 搜索下界 */
  delimiter: number;
  /** 该层括号内的逗号数（即当前参数下标） */
  commas: number;
}

/**
 * 回溯左括号前的函数名（允许名字与括号之间有空白）
 * @param text 完整文本
 * @param open 左括号下标
 * @param floor 回溯下界（"＝" 之后）
 * @returns 函数名；分组括号 / 字段路径后接括号 / 非标识符时返回 undefined
 */
function findCallName(text: string, open: number, floor: number): string | undefined {
  let index = open - 1;
  while (index >= floor && /\s/.test(text[index])) index--;
  const end = index + 1;
  let start = index;
  while (start >= floor && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(text[start])) start--;
  const word = text.slice(start + 1, end);
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(word)) return undefined;
  if (text[start] === ".") return undefined;
  return word;
}

/**
 * 从当前段的文本中提取末尾 token（标识符 / 字段路径 / 单元格地址片段）
 * @param text 完整文本
 * @param segmentStart 当前段起始位置（左括号 / 逗号 / 运算符之后）
 * @param pos 光标位置
 * @returns token 起始位置与原文；末尾没有标识符时 token 为空且起点为光标
 */
function extractToken(text: string, segmentStart: number, pos: number): { tokenStart: number; token: string } {
  const slice = text.slice(segmentStart, pos);
  const match = /[\$A-Za-z_\u4e00-\u9fa5][A-Za-z0-9_$.\u4e00-\u9fa5]*$/.exec(slice);
  if (match) return { tokenStart: segmentStart + match.index, token: match[0] };
  if (!slice.trim()) return { tokenStart: segmentStart, token: slice };
  return { tokenStart: pos, token: "" };
}

/**
 * 解析光标所在输入段（表达式模式）
 * <p>识别规则：光标前文本以 "=" 开头（其前仅空白）即进入表达式；
 * 光标位于引号内不出候选；位于未闭合函数调用的括号内属参数段（未引用逗号计参数下标，
 * 嵌套调用取最内层），其余位置属函数名段（标识符前缀 + 任意位置的候选）。</p>
 * @param value 输入框全文
 * @param caret 光标位置（字符下标）
 * @returns 解析结果
 * @throws 无
 */
export function parseFormulaInput(value: string, caret: number): FormulaInputState {
  const text = String(value ?? "");
  const pos = Math.max(0, Math.min(Number.isFinite(caret) ? caret : text.length, text.length));
  const head = text.slice(0, pos);
  const eq = head.indexOf("=");
  if (eq < 0) return EMPTY_STATE;
  // "=" 之前只允许空白
  if (head.slice(0, eq).trim()) return EMPTY_STATE;

  const frames: InputFrame[] = [];
  let topDelimiter = eq;
  let quote = "";
  for (let i = eq + 1; i < pos; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "(") {
      frames.push({ name: findCallName(text, i, eq + 1), open: i, delimiter: i, commas: 0 });
      continue;
    }
    if (ch === ")") {
      frames.pop();
      continue;
    }
    if (ch === ",") {
      const frame = frames[frames.length - 1];
      if (frame) {
        frame.commas++;
        frame.delimiter = i;
      } else {
        topDelimiter = i;
      }
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === ":") {
      const frame = frames[frames.length - 1];
      if (frame) frame.delimiter = i;
      else topDelimiter = i;
    }
  }
  // 光标停在字符串字面量内：不提示
  if (quote) return EMPTY_STATE;

  // 最内层未闭合的函数调用决定参数段
  let call: InputFrame | undefined;
  for (let i = frames.length - 1; i >= 0; i--) {
    if (frames[i].name) {
      call = frames[i];
      break;
    }
  }
  if (call) {
    const definition = getPrintFormula(call.name ?? "");
    const { tokenStart, token } = extractToken(text, call.delimiter + 1, pos);
    return {
      segment: "argument",
      functionName: call.name ?? "",
      definition,
      argIndex: call.commas,
      param: definition?.params[call.commas],
      tokenStart,
      tokenEnd: pos,
      token
    };
  }

  const innermost = frames[frames.length - 1];
  const segmentStart = (innermost ? innermost.delimiter : topDelimiter) + 1;
  const { tokenStart, token } = extractToken(text, segmentStart, pos);
  const trimmed = token.trim();
  return {
    segment: "function",
    functionName: /^[A-Za-z][A-Za-z0-9_]*$/.test(trimmed) ? trimmed : "",
    argIndex: 0,
    tokenStart,
    tokenEnd: pos,
    token
  };
}

/**
 * 生成候选列表（表达式任意位置）
 * <p>函数名段函数优先、参数段字段优先；函数按名称/显示名匹配，字段按路径/中文名匹配，
 * 关键字为空时全列（最多 60 条）。</p>
 * @param state 解析结果
 * @param fields 字段候选全集（含 group="单元格" 的地址项）
 * @returns 候选列表
 * @throws 无
 */
export function buildFormulaSuggestions(
  state: FormulaInputState,
  fields: FormulaFieldOption[]
): FormulaSuggestion[] {
  if (state.segment === "none") return [];
  const keyword = state.token.trim().toLowerCase();
  const match = (text?: string) => !keyword || String(text ?? "").toLowerCase().includes(keyword);
  const functionItems: FormulaSuggestion[] = getPrintFormulaList()
    .filter(def => match(def.name) || match(def.label))
    .map(def => ({
      kind: "function" as const,
      value: def.name,
      label: def.label,
      description: def.description
    }));
  const fieldItems: FormulaSuggestion[] = (fields ?? [])
    .filter(field => match(field.value) || match(field.label))
    .map(field => ({
      kind: "field" as const,
      value: field.value,
      label: field.label,
      description: field.group
    }));
  const ordered = state.segment === "function" ? [...functionItems, ...fieldItems] : [...fieldItems, ...functionItems];
  return ordered.slice(0, 60);
}

/**
 * 应用候选：改写文本并计算新光标位置
 * <p>函数候选插入「函数名()」并把光标放到括号内；字段/单元格候选替换当前 token（保留前导空白）。</p>
 * @param text 原文本
 * @param state 解析结果（须来自同一 text 与光标）
 * @param suggestion 选中的候选
 * @returns 新文本与新光标位置
 * @throws 无
 */
export function applyFormulaSuggestion(
  text: string,
  state: FormulaInputState,
  suggestion: FormulaSuggestion
): { text: string; caret: number } {
  const source = String(text ?? "");
  if (suggestion.kind === "function") {
    const leading = state.token.match(/^\s*/)?.[0] ?? "";
    const inserted = `${leading}${suggestion.value}()`;
    const next = source.slice(0, state.tokenStart) + inserted + source.slice(state.tokenEnd);
    // 光标放在 "(" 之后
    return { text: next, caret: state.tokenStart + leading.length + suggestion.value.length + 1 };
  }
  const leading = state.token.match(/^\s*/)?.[0] ?? "";
  const inserted = `${leading}${suggestion.value}`;
  const next = source.slice(0, state.tokenStart) + inserted + source.slice(state.tokenEnd);
  return { text: next, caret: state.tokenStart + inserted.length };
}

/**
 * 从文本中提取已完成的函数定义（光标不在参数段时，说明面板仍展示当前函数）
 * @param text 全文
 * @returns 表达式中首个已注册函数定义；未匹配到时为 undefined
 * @throws 无
 */
export function resolveFormulaDefinition(text: string): PrintFormulaDefinition | undefined {
  const value = String(text ?? "").trim();
  if (!value.startsWith("=")) return undefined;
  const match = /([A-Za-z][A-Za-z0-9_]*)\s*\(/.exec(value.slice(1));
  return match ? getPrintFormula(match[1]) : undefined;
}
