/**
 * 打印模板公式输入解析单测
 * 覆盖表达式任意位置的光标段识别（函数名段 / 最内层函数参数段 / 非公式 / 引号内）、
 * 候选来源（函数 / 字段 / 单元格地址）与过滤、候选应用（插入与替换、光标落点）与函数反查。
 * 纯函数逻辑，不依赖 DOM。
 */
import { describe, expect, it } from "vitest";
import {
  applyFormulaSuggestion,
  buildFormulaSuggestions,
  parseFormulaInput,
  resolveFormulaDefinition,
  type FormulaFieldOption
} from "../formulaInput";

const fields: FormulaFieldOption[] = [
  { value: "items.amount", label: "金额", group: "明细项" },
  { value: "items.qty", label: "数量", group: "明细项" },
  { value: "title", label: "标题", group: "主表" },
  { value: "A1", label: "A1", group: "单元格" },
  { value: "B1", label: "B1", group: "单元格" }
];

describe("parseFormulaInput", () => {
  it("非公式输入返回 none", () => {
    expect(parseFormulaInput("", 0).segment).toBe("none");
    expect(parseFormulaInput("SUM(", 4).segment).toBe("none");
    expect(parseFormulaInput("合计=SUM(", 8).segment).toBe("none");
    expect(parseFormulaInput("=SUM(", 0).segment).toBe("none");
  });

  it("函数名段：识别标识符前缀与替换范围", () => {
    const empty = parseFormulaInput("=", 1);
    expect(empty.segment).toBe("function");
    expect(empty.functionName).toBe("");
    expect(empty.tokenStart).toBe(1);
    expect(empty.token).toBe("");

    const partial = parseFormulaInput("=su", 3);
    expect(partial.segment).toBe("function");
    expect(partial.functionName).toBe("su");
    expect(partial.tokenStart).toBe(1);
    expect(partial.tokenEnd).toBe(3);

    // 前导空白允许
    expect(parseFormulaInput("  = su", 6).functionName).toBe("su");
  });

  it("表达式任意位置（运算符之后 / 分组括号内）都进入函数名段", () => {
    const afterOperator = parseFormulaInput("=A1+", 4);
    expect(afterOperator.segment).toBe("function");
    expect(afterOperator.token).toBe("");
    expect(afterOperator.tokenStart).toBe(4);

    const inGroup = parseFormulaInput("=(SUM(items.amount)+am", 22);
    expect(inGroup.segment).toBe("function");
    expect(inGroup.token).toBe("am");

    // 完整表达式末尾：无待替换 token，但仍属表达式，可继续追加
    const tail = parseFormulaInput("=SUM(items.amount)+", 19);
    expect(tail.segment).toBe("function");
    expect(tail.token).toBe("");
    expect(tail.tokenStart).toBe(19);
  });

  it("参数段：按未引用逗号计算参数下标", () => {
    const first = parseFormulaInput("=SUM(it", 7);
    expect(first.segment).toBe("argument");
    expect(first.functionName).toBe("SUM");
    expect(first.argIndex).toBe(0);
    expect(first.token).toBe("it");
    expect(first.definition?.name).toBe("SUM");
    expect(first.param?.name).toBe("明细字段");

    const second = parseFormulaInput("=TAX(items.amount, ", 19);
    expect(second.argIndex).toBe(1);
    expect(second.token).toBe(" ");

    // 引号内逗号不拆参数；光标停在字符串之后（引号已闭合）
    const quoted = parseFormulaInput('=PRE("a,b")', 10);
    expect(quoted.argIndex).toBe(0);
    expect(quoted.token).toBe("");
  });

  it("嵌套调用取最内层函数，未注册函数仍返回函数名", () => {
    const nested = parseFormulaInput("=ROUND(SUM(items.amount), 2", 30);
    expect(nested.segment).toBe("argument");
    expect(nested.functionName).toBe("ROUND");
    expect(nested.definition).toBeUndefined();
    expect(nested.argIndex).toBe(1);

    const inner = parseFormulaInput("=SUM(items.amount), 1", 17);
    expect(inner.segment).toBe("argument");
    expect(inner.functionName).toBe("SUM");
    expect(inner.argIndex).toBe(0);
  });

  it("光标停在字符串字面量内不出候选", () => {
    expect(parseFormulaInput('="abc', 5).segment).toBe("none");
    expect(parseFormulaInput("='ab", 3).segment).toBe("none");
  });
});

describe("buildFormulaSuggestions", () => {
  it("函数名段：函数优先并按前缀过滤", () => {
    const all = buildFormulaSuggestions(parseFormulaInput("=", 1), fields);
    expect(all[0].kind).toBe("function");
    expect(all.some(item => item.value === "SUM")).toBe(true);
    expect(all.some(item => item.value === "COUNT")).toBe(true);
    // 任意位置同样给出字段与单元格候选
    expect(all.some(item => item.kind === "field" && item.value === "title")).toBe(true);
    expect(all.some(item => item.value === "A1" && item.description === "单元格")).toBe(true);

    const filtered = buildFormulaSuggestions(parseFormulaInput("=su", 3), fields);
    expect(filtered.map(item => item.value)).toEqual(["SUM"]);
    expect(filtered[0].description).toContain("对明细字段");
  });

  it("参数段：字段优先，函数仍可继续嵌套", () => {
    const all = buildFormulaSuggestions(parseFormulaInput("=SUM(", 5), fields);
    expect(all[0].kind).toBe("field");
    const fieldValues = all.filter(item => item.kind === "field").map(item => item.value);
    expect(fieldValues).toEqual(["items.amount", "items.qty", "title", "A1", "B1"]);
    expect(all.some(item => item.kind === "function" && item.value === "SUM")).toBe(true);
  });

  it("按路径 / 中文名过滤，任意位置可出候选", () => {
    const byPath = buildFormulaSuggestions(parseFormulaInput("=SUM(items.", 10), fields);
    expect(byPath.filter(item => item.kind === "field").map(item => item.value)).toEqual([
      "items.amount",
      "items.qty"
    ]);

    const bySegment = buildFormulaSuggestions(parseFormulaInput("=SUM(am", 7), fields);
    expect(bySegment.map(item => item.value)).toContain("items.amount");

    const byLabel = buildFormulaSuggestions(parseFormulaInput("=SUM(金", 6), fields);
    expect(byLabel.filter(item => item.kind === "field").map(item => item.value)).toEqual(["items.amount"]);

    // 运算符之后同样出候选
    const afterOperator = buildFormulaSuggestions(parseFormulaInput("=A1*", 4), fields);
    expect(afterOperator.some(item => item.value === "amount" || item.value === "items.amount")).toBe(true);
  });

  it("单元格地址候选按输入片段过滤", () => {
    const state = parseFormulaInput("=A", 2);
    expect(state.token).toBe("A");
    const items = buildFormulaSuggestions(state, fields);
    expect(items.some(item => item.kind === "field" && item.value === "A1" && item.description === "单元格")).toBe(true);
    expect(items.some(item => item.value === "B1")).toBe(false);
  });

  it("引号内与非公式输入不出候选", () => {
    expect(buildFormulaSuggestions(parseFormulaInput('="ab', 4), fields)).toEqual([]);
    expect(buildFormulaSuggestions(parseFormulaInput("SUM(", 4), fields)).toEqual([]);
  });
});

describe("applyFormulaSuggestion", () => {
  it("函数候选补全括号并把光标放到括号内", () => {
    const state = parseFormulaInput("=su", 3);
    const result = applyFormulaSuggestion("=su", state, { kind: "function", value: "SUM", label: "求和 SUM" });
    expect(result.text).toBe("=SUM()");
    expect(result.caret).toBe(5);
  });

  it("表达式中间补函数不破坏已有内容", () => {
    const text = "=A1+su";
    const state = parseFormulaInput(text, text.length);
    const result = applyFormulaSuggestion(text, state, { kind: "function", value: "SUM", label: "求和 SUM" });
    expect(result.text).toBe("=A1+SUM()");
    expect(result.caret).toBe(8);
  });

  it("字段候选替换当前 token 并保留前导空白", () => {
    const text = "=SUM(items.amount, am";
    const state = parseFormulaInput(text, text.length);
    const result = applyFormulaSuggestion(text, state, {
      kind: "field",
      value: "amount",
      label: "金额"
    });
    expect(result.text).toBe("=SUM(items.amount, amount");
    expect(result.caret).toBe(result.text.length);

    const spaced = "=SUM(items.amount, ";
    const spacedState = parseFormulaInput(spaced, spaced.length);
    const spacedResult = applyFormulaSuggestion(spaced, spacedState, {
      kind: "field",
      value: "amount",
      label: "金额"
    });
    expect(spacedResult.text).toBe("=SUM(items.amount, amount");
  });

  it("单元格候选替换地址片段", () => {
    const text = "=A";
    const state = parseFormulaInput(text, text.length);
    const result = applyFormulaSuggestion(text, state, { kind: "field", value: "A1", label: "A1" });
    expect(result.text).toBe("=A1");
    expect(result.caret).toBe(3);
  });

  it("空 token 时在光标处插入", () => {
    const text = "=SUM(items.amount)+";
    const state = parseFormulaInput(text, text.length);
    const result = applyFormulaSuggestion(text, state, { kind: "field", value: "items.amount", label: "金额" });
    expect(result.text).toBe("=SUM(items.amount)+items.amount");
    expect(result.caret).toBe(result.text.length);
  });
});

describe("resolveFormulaDefinition", () => {
  it("从完整文本反查首个已注册函数", () => {
    expect(resolveFormulaDefinition("=SUM(items.amount)")?.name).toBe("SUM");
    expect(resolveFormulaDefinition("  = sum(items.amount)")?.name).toBe("SUM");
    expect(resolveFormulaDefinition("=A1*SUM(qty)")?.name).toBe("SUM");
    expect(resolveFormulaDefinition("=NOPE(1)")).toBeUndefined();
    expect(resolveFormulaDefinition("SUM(1)")).toBeUndefined();
  });
});
