import { describe, expect, it } from "vitest";
import type { PrintCellBinding, PrintExpansion } from "../types";
import { buildImpliedExpansions, collectDetailColumns, isRowCovered } from "../impliedExpansions";

/** 构造明细字段绑定 */
const detail = (fieldKey: string, subCode?: string): PrintCellBinding => ({ fieldKey, label: fieldKey, subCode });

/** 构造手工扩展区 */
const expansion = (overrides: Partial<PrintExpansion> = {}): PrintExpansion => ({
  id: "manual",
  sheetId: "sheet1",
  subCode: "items",
  subLabel: "明细",
  headerRow: 0,
  templateRow: 1,
  columns: { "0": "name" },
  direction: "vertical",
  startRow: 1,
  endRow: 1,
  columnsPerRow: 1,
  ...overrides
});

describe("明细扩展区推导", () => {
  it("同一子表同一行的多个字段聚合成一个扩展区", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!3,0": detail("name", "items"),
      "sheet1!3,1": detail("amount", "items")
    };
    const result = buildImpliedExpansions("sheet1", bindings, []);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "auto:sheet1!3",
      sheetId: "sheet1",
      subCode: "items",
      headerRow: -1,
      templateRow: 3,
      direction: "vertical",
      startRow: 3,
      endRow: 3,
      columnsPerRow: 1
    });
    expect(result[0].columns).toEqual({ "0": "name", "1": "amount" });
  });

  it("不同行、不同子表分别生成独立扩展区", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!2,0": detail("name", "items"),
      "sheet1!5,0": detail("name", "items"),
      "sheet1!6,0": detail("goods", "orders")
    };
    const result = buildImpliedExpansions("sheet1", bindings, []);
    expect(result.map(item => item.id)).toEqual(["auto:sheet1!2", "auto:sheet1!5", "auto:sheet1!6"]);
    expect(result.map(item => item.templateRow)).toEqual([2, 5, 6]);
  });

  it("忽略没有子表编码的普通字段绑定", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!1,0": detail("title"),
      "sheet1!1,1": detail("name", "items")
    };
    const result = buildImpliedExpansions("sheet1", bindings, []);
    expect(result).toHaveLength(1);
    expect(result[0].columns).toEqual({ "1": "name" });
  });

  it("忽略其它工作表的绑定", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet2!1,0": detail("name", "items")
    };
    expect(buildImpliedExpansions("sheet1", bindings, [])).toEqual([]);
  });

  it("已被手工扩展区覆盖的行不再推导", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!1,0": detail("name", "items"),
      "sheet1!2,0": detail("name", "items")
    };
    const manual = [expansion({ startRow: 1, endRow: 1 })];
    const result = buildImpliedExpansions("sheet1", bindings, manual);
    expect(result).toHaveLength(1);
    expect(result[0].templateRow).toBe(2);
  });

  it("只写 templateRow 的存量扩展区按单行覆盖判定", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!1,0": detail("name", "items")
    };
    const legacy = { ...expansion(), startRow: undefined, endRow: undefined } as PrintExpansion;
    expect(buildImpliedExpansions("sheet1", bindings, [legacy])).toEqual([]);
  });

  it("同子表不同 subCode 的覆盖不互相影响", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!1,0": detail("goods", "orders")
    };
    const manual = [expansion({ subCode: "items", startRow: 1, endRow: 1 })];
    expect(buildImpliedExpansions("sheet1", bindings, manual)).toHaveLength(1);
  });

  it("非法绑定键被跳过", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "bad-key": detail("name", "items"),
      "sheet1!x,0": detail("name", "items")
    };
    expect(buildImpliedExpansions("sheet1", bindings, [])).toEqual([]);
  });

  it("isRowCovered 命中行组范围", () => {
    const manual = [expansion({ startRow: 2, endRow: 4 })];
    expect(isRowCovered(manual, "sheet1", "items", 3)).toBe(true);
    expect(isRowCovered(manual, "sheet1", "items", 5)).toBe(false);
    expect(isRowCovered(manual, "sheet2", "items", 3)).toBe(false);
  });

  it("collectDetailColumns 只收当前行当前子表的绑定", () => {
    const bindings: Record<string, PrintCellBinding> = {
      "sheet1!3,0": detail("name", "items"),
      "sheet1!3,2": detail("amount", "items"),
      "sheet1!3,3": detail("goods", "orders"),
      "sheet1!4,0": detail("memo", "items"),
      "sheet1!3,4": detail("title")
    };
    expect(collectDetailColumns("sheet1", 3, "items", bindings)).toEqual({ "0": "name", "2": "amount" });
  });
});
