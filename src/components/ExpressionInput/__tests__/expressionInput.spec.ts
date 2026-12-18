/**
 * 通用表达式输入内核单测
 * 覆盖光标 token 解析（普通模式/占位符模式/引号与数字字面量）、候选构建与过滤、
 * 候选应用（运算符补空格、占位符补右括号）与结构校验。
 */
import { describe, expect, it } from "vitest";
import {
  applyExpressionSuggestion,
  buildExpressionSuggestions,
  parseExpressionToken,
  validateExpression,
  type ExpressionFieldOption,
  type ExpressionOperatorOption
} from "../expressionInput";

const fields: ExpressionFieldOption[] = [
  { value: "amount", label: "金额", group: "主表字段" },
  { value: "amountType", label: "金额类型", group: "主表字段" },
  { value: "items.amount", label: "明细金额", group: "明细" }
];

const operators: ExpressionOperatorOption[] = [
  { value: "==", label: "等于" },
  { value: ">", label: "大于" },
  { value: "IN", label: "包含于" }
];

describe("parseExpressionToken", () => {
  it("字段名与字段路径作为一个 token", () => {
    expect(parseExpressionToken("amount", 6)).toMatchObject({ segment: "token", token: "amount", tokenStart: 0 });
    expect(parseExpressionToken("items.amount", 12)).toMatchObject({ segment: "token", token: "items.amount" });
  });

  it("token 为空时仅在前一位是分隔符时出候选", () => {
    expect(parseExpressionToken("amount > ", 9).segment).toBe("token");
    expect(parseExpressionToken("amount ", 7).segment).toBe("none");
    expect(parseExpressionToken("(amount > ", 10).segment).toBe("token");
  });

  it("数字字面量与未闭合字符串不出候选", () => {
    expect(parseExpressionToken("amount > 100", 12).segment).toBe("none");
    expect(parseExpressionToken("amount > 100.", 13).segment).toBe("none");
    const quoted = parseExpressionToken("name == 'A", 11);
    expect(quoted.segment).toBe("none");
    expect(quoted.inQuote).toBe(true);
  });

  it("占位符模式从前缀后开始取 token", () => {
    const state = parseExpressionToken("第{pa", 4, { prefix: "{" });
    expect(state).toMatchObject({ segment: "token", token: "pa", tokenStart: 2, tokenEnd: 4 });
    expect(parseExpressionToken("第{page}页", 7, { prefix: "{" }).segment).toBe("none");
  });
});

describe("buildExpressionSuggestions", () => {
  it("按包含匹配过滤字段与运算符，前缀命中排前", () => {
    const state = parseExpressionToken("amount > am", 11);
    const list = buildExpressionSuggestions(state, { fields, operators });
    expect(list.slice(0, 2).map(item => item.value)).toEqual(["amount", "amountType"]);
    expect(list[0].kind).toBe("field");
    // 路径字段按包含匹配排在后面
    expect(list.map(item => item.value)).toContain("items.amount");
  });

  it("token 为空时列出全部候选，字段在前", () => {
    const list = buildExpressionSuggestions(parseExpressionToken("amount > ", 9), { fields, operators });
    expect(list.map(item => item.kind)).toEqual(["field", "field", "field", "operator", "operator", "operator"]);
  });

  it("非 token 段不返回候选", () => {
    expect(buildExpressionSuggestions(parseExpressionToken("amount ", 7), { fields, operators })).toEqual([]);
  });
});

describe("applyExpressionSuggestion", () => {
  it("字段候选替换当前词且不补空格", () => {
    const text = "amount > amou";
    const state = parseExpressionToken(text, text.length);
    const result = applyExpressionSuggestion(text, state, { kind: "field", value: "amountType", label: "金额类型" });
    expect(result.text).toBe("amount > amountType");
    expect(result.caret).toBe(result.text.length);
  });

  it("运算符候选后自动补空格", () => {
    const text = "amount ";
    const state = parseExpressionToken(text, text.length);
    const result = applyExpressionSuggestion(text, state, { kind: "operator", value: "==", label: "等于" });
    expect(result.text).toBe("amount == ");
    expect(result.caret).toBe(10);
  });

  it("占位符模式自动补右花括号，已有则不重复", () => {
    const text = "第{pa";
    const state = parseExpressionToken(text, text.length, { prefix: "{" });
    const result = applyExpressionSuggestion(text, state, { kind: "field", value: "page", label: "当前页" }, { prefix: "{" });
    expect(result.text).toBe("第{page}");
    expect(result.caret).toBe(7);

    // 已有其它占位符时互不干扰
    const text2 = "第{page}页 {pa";
    const state2 = parseExpressionToken(text2, text2.length, { prefix: "{" });
    const result2 = applyExpressionSuggestion(text2, state2, { kind: "field", value: "pages", label: "总页数" }, { prefix: "{" });
    expect(result2.text).toBe("第{page}页 {pages}");
  });
});

describe("validateExpression", () => {
  it("空值与常见合法表达式", () => {
    expect(validateExpression("  ").ok).toBe(false);
    expect(validateExpression("amount > 1000").ok).toBe(true);
    expect(validateExpression("type == 'A' && count >= 50").ok).toBe(true);
    expect(validateExpression("status == null || status IN ['A', 'B']").ok).toBe(true);
    expect(validateExpression("!done").ok).toBe(true);
    expect(validateExpression("-1").ok).toBe(true);
  });

  it("引号、括号与残缺运算符", () => {
    expect(validateExpression("name == '张").message).toMatch(/引号未闭合/);
    expect(validateExpression("(amount > 100").message).toMatch(/括号未闭合/);
    expect(validateExpression("amount > 100)").message).toMatch(/括号不匹配/);
    expect(validateExpression("amount >").message).toMatch(/结尾缺少操作数/);
    expect(validateExpression("> 100").message).toMatch(/开头缺少操作数/);
  });

  it("占位符模式校验花括号成对", () => {
    expect(validateExpression("第{page}页 / 共{pages}页", { prefix: "{" }).ok).toBe(true);
    expect(validateExpression("第{page页", { prefix: "{" }).message).toMatch(/占位符未闭合/);
  });
});
