import { describe, expect, it } from "vitest";
import { normalizeLengthUnit, normalizeShorthandLengthUnits, parseNumericLength } from "../styleUnits";

describe("样式长度单位归一化", () => {
  it("单值长度：纯数字补 px，带单位或关键字保持原样", () => {
    expect(normalizeLengthUnit("16")).toBe("16px");
    expect(normalizeLengthUnit(" 16 ")).toBe("16px");
    expect(normalizeLengthUnit(16)).toBe("16px");
    expect(normalizeLengthUnit("1.5")).toBe("1.5px");
    expect(normalizeLengthUnit(".5")).toBe(".5px");
    expect(normalizeLengthUnit("-2")).toBe("-2px");
    expect(normalizeLengthUnit("16px")).toBe("16px");
    expect(normalizeLengthUnit("1.2rem")).toBe("1.2rem");
    expect(normalizeLengthUnit("auto")).toBe("auto");
    expect(normalizeLengthUnit("calc(100% - 10px)")).toBe("calc(100% - 10px)");
  });

  it("复合长度值：独立数字 token 补 px，0 与括号内数值保持原样", () => {
    expect(normalizeShorthandLengthUnits("1 solid #ccc")).toBe("1px solid #ccc");
    expect(normalizeShorthandLengthUnits("1px 2 dashed red")).toBe("1px 2px dashed red");
    expect(normalizeShorthandLengthUnits("0 2 4 rgba(0,0,0,0.1)")).toBe("0 2px 4px rgba(0,0,0,0.1)");
    expect(normalizeShorthandLengthUnits("inset 0 1 2 3 rgba(0, 0, 0, 0.5)")).toBe(
      "inset 0 1px 2px 3px rgba(0, 0, 0, 0.5)"
    );
    expect(normalizeShorthandLengthUnits("4 8")).toBe("4px 8px");
    expect(normalizeShorthandLengthUnits("50%")).toBe("50%");
    expect(normalizeShorthandLengthUnits("0")).toBe("0");
    expect(normalizeShorthandLengthUnits("-2 0 6px red")).toBe("-2px 0 6px red");
  });

  it("数字回显：剥掉单位后返回数值，无法解析返回 undefined", () => {
    expect(parseNumericLength("12px")).toBe(12);
    expect(parseNumericLength("1.5rem")).toBe(1.5);
    expect(parseNumericLength("-2px")).toBe(-2);
    expect(parseNumericLength(8)).toBe(8);
    expect(parseNumericLength("auto")).toBeUndefined();
    expect(parseNumericLength("")).toBeUndefined();
    expect(parseNumericLength(undefined)).toBeUndefined();
    expect(parseNumericLength({})).toBeUndefined();
  });
});
