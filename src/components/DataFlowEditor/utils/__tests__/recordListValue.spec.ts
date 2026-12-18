/**
 * 行内下拉取值兜底单测：未填时显示字段默认值（如映射「类型转换」默认不转换），不写回行数据。
 */
import { describe, expect, it } from "vitest";
import { selectValueOf } from "../recordListValue";
import type { DfPropertyField } from "../../types/meta";

const field = (overrides: Partial<DfPropertyField> = {}): DfPropertyField => ({
  name: "type",
  label: "类型转换",
  type: "select",
  defaultValue: "none",
  ...overrides
});

describe("selectValueOf（行内下拉显示值）", () => {
  it("行内未填时回退字段默认值", () => {
    expect(selectValueOf({}, field())).toBe("none");
    expect(selectValueOf({ type: undefined }, field())).toBe("none");
    expect(selectValueOf({ type: null }, field())).toBe("none");
    expect(selectValueOf({ type: "" }, field())).toBe("none");
  });

  it("行内有值时使用行值", () => {
    expect(selectValueOf({ type: "string" }, field())).toBe("string");
    expect(selectValueOf({ type: "" }, field({ defaultValue: "" }))).toBeUndefined();
  });

  it("字段无默认值时返回 undefined（显示占位文案）", () => {
    expect(selectValueOf({}, field({ defaultValue: undefined }))).toBeUndefined();
  });

  it("默认值 0 / false 等假值不被丢弃", () => {
    expect(selectValueOf({}, field({ defaultValue: 0 }))).toBe(0);
    expect(selectValueOf({}, field({ defaultValue: false }))).toBe(false);
  });
});
