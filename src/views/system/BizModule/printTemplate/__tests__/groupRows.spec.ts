import { describe, expect, it } from "vitest";
import { groupRows, hasGroupBy } from "../groupRows";

/** 构造明细行 */
const row = (city: unknown, amount: number) => ({ city, amount });

describe("明细行分组（父格分组）", () => {
  it("按首次出现顺序稳定分桶，不重排数据", () => {
    const groups = groupRows([row("北京", 1), row("上海", 2), row("北京", 3)], "city");
    expect(groups.map(group => group.key)).toEqual(["北京", "上海"]);
    expect(groups[0].rows.map(item => item.amount)).toEqual([1, 3]);
    expect(groups[1].rows.map(item => item.amount)).toEqual([2]);
  });

  it("空值与缺失字段归入同一组，键为空串", () => {
    const groups = groupRows([row(null, 1), row(undefined, 2), {}, row("北京", 3)], "city");
    expect(groups.map(group => group.key)).toEqual(["", "北京"]);
    expect(groups[0].rows).toHaveLength(3);
  });

  it("沿用展示文本格式化，1 与 1.0 不拆成两组", () => {
    const format = (value: unknown) => (value === null || value === undefined ? "" : Number(value).toFixed(1));
    const groups = groupRows([row(1, 10), row(1.0, 20), row(2, 30)], "city", format);
    expect(groups.map(group => group.key)).toEqual(["1.0", "2.0"]);
    expect(groups[0].rows).toHaveLength(2);
  });

  it("单行组与多组同时保留", () => {
    const groups = groupRows([row("A", 1), row("B", 2), row("B", 3), row("C", 4)], "city");
    expect(groups.map(group => group.rows.length)).toEqual([1, 2, 1]);
    expect(groups[1].label).toBe("B");
  });

  it("空数据返回空数组", () => {
    expect(groupRows([], "city")).toEqual([]);
    expect(groupRows(undefined, "city")).toEqual([]);
    expect(groupRows(null, "city")).toEqual([]);
  });

  it("数组与对象取值转成可展示文本后分组", () => {
    const groups = groupRows(
      [{ tags: ["A", "B"], amount: 1 }, { tags: ["A", "B"], amount: 2 }, { tags: ["C"], amount: 3 }],
      "tags"
    );
    expect(groups.map(group => group.key)).toEqual(["A,B", "C"]);
  });

  it("hasGroupBy 只认非空字符串", () => {
    expect(hasGroupBy("city")).toBe(true);
    expect(hasGroupBy(" city ")).toBe(true);
    expect(hasGroupBy("")).toBe(false);
    expect(hasGroupBy("   ")).toBe(false);
    expect(hasGroupBy(undefined)).toBe(false);
    expect(hasGroupBy(null)).toBe(false);
  });
});
