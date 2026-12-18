/**
 * 读时计算（C3）字段排除与旧配置提示的单测。
 *
 * 覆盖：判定口径（必须 calcEnabled + READ_TIME 同时成立）、候选剔除、
 * 视图 schema 中列配置/查询字段/导出列的旧引用汇总。
 */
import { describe, expect, it } from "vitest";
import {
  collectReadTimeCalcFieldUsages,
  excludeReadTimeCalcFields,
  isReadTimeCalcField
} from "@/utils/bizCalcConfig";

describe("bizCalcConfig / 读时计算字段", () => {
  it("仅开启计算且存储为 READ_TIME 才算读时计算字段", () => {
    expect(isReadTimeCalcField({ calcEnabled: true, calcStorage: "READ_TIME" })).toBe(true);
    expect(isReadTimeCalcField({ calcEnabled: false, calcStorage: "READ_TIME" })).toBe(false);
    expect(isReadTimeCalcField({ calcEnabled: true, calcStorage: "MATERIALIZED" })).toBe(false);
    expect(isReadTimeCalcField({ calcEnabled: true })).toBe(false);
    expect(isReadTimeCalcField(null)).toBe(false);
  });

  it("候选清单剔除读时计算字段，物化与普通字段保留", () => {
    const fields = [
      { fieldKey: "a", calcEnabled: false },
      { fieldKey: "b", calcEnabled: true, calcStorage: "MATERIALIZED" as BizCalcStorage },
      { fieldKey: "c", calcEnabled: true, calcStorage: "READ_TIME" as BizCalcStorage }
    ];
    expect(excludeReadTimeCalcFields(fields).map(f => f.fieldKey)).toEqual(["a", "b"]);
  });

  it("汇总旧视图里仍引用读时计算字段的列/查询/导出配置", () => {
    const readTimeKeys = new Set(["c3", "c3b"]);
    const components = [
      {
        props: {
          columns: [{ field: "c3" }, { field: "ok" }],
          searchFields: [{ field: "c3b" }],
          exportColumns: [{ field: "c3" }]
        }
      },
      { children: [{ props: { columns: [{ field: "c3" }] } }] }
    ];
    const usages = collectReadTimeCalcFieldUsages(components, key => readTimeKeys.has(key));
    expect(usages).toEqual([
      { label: "列配置", fields: ["c3"] },
      { label: "查询字段", fields: ["c3b"] },
      { label: "导出列", fields: ["c3"] }
    ]);
  });

  it("没有 C3 引用时返回空清单", () => {
    expect(
      collectReadTimeCalcFieldUsages([{ props: { columns: [{ field: "ok" }] } }], () => false)
    ).toEqual([]);
  });
});
