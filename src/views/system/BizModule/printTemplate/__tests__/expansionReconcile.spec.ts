import { describe, expect, it } from "vitest";
import {
  collectPlaceholderBindings,
  parsePlaceholderBinding,
  reconcileExpansions
} from "../expansionReconcile";
import type { PrintExpansion } from "../types";

/** 构造单行扩展区 */
const expansion = (patch: Partial<PrintExpansion> = {}): PrintExpansion => ({
  id: "sheet1!4,0",
  sheetId: "sheet1",
  subCode: "items",
  subLabel: "明细",
  headerRow: 3,
  templateRow: 4,
  startRow: 4,
  endRow: 4,
  columns: { "0": "name", "1": "amount" },
  direction: "vertical",
  ...patch
});

describe("占位符解析", () => {
  it("主表字段与子表字段分别解析", () => {
    expect(parsePlaceholderBinding("[orderNo]")).toEqual({ fieldKey: "orderNo", label: "orderNo" });
    expect(parsePlaceholderBinding("[items.name]")).toEqual({
      fieldKey: "name",
      label: "name",
      subCode: "items"
    });
  });

  it("子表编码含点时按最后一个点拆分", () => {
    expect(parsePlaceholderBinding("[biz.order.item.name]")).toMatchObject({
      subCode: "biz.order.item",
      fieldKey: "name"
    });
  });

  it("展示名由解析器提供，缺省回退字段 key", () => {
    const resolveLabel = (subCode: string | undefined, fieldKey: string) =>
      subCode ? `${subCode}:${fieldKey}` : `主表:${fieldKey}`;
    expect(parsePlaceholderBinding("[items.name]", resolveLabel)?.label).toBe("items:name");
    expect(parsePlaceholderBinding("[orderNo]", resolveLabel)?.label).toBe("主表:orderNo");
  });

  it("前后带内容、多占位符、空串都不算绑定", () => {
    expect(parsePlaceholderBinding("合计[amount]")).toBeNull();
    expect(parsePlaceholderBinding("[a][b]")).toBeNull();
    expect(parsePlaceholderBinding("[]")).toBeNull();
    expect(parsePlaceholderBinding("   ")).toBeNull();
    expect(parsePlaceholderBinding("")).toBeNull();
  });

  it("文本两端空白不影响识别", () => {
    expect(parsePlaceholderBinding("  [items.name]  ")).toMatchObject({ subCode: "items", fieldKey: "name" });
  });

  it("图片占位符剥离 IMG: 前缀后按同一字段解析", () => {
    expect(parsePlaceholderBinding("[IMG:items.photo]")).toMatchObject({ subCode: "items", fieldKey: "photo" });
    expect(parsePlaceholderBinding("[img:cover]")).toMatchObject({ fieldKey: "cover" });
    expect(parsePlaceholderBinding("[IMG:]")).toBeNull();
  });
});

describe("绑定重建", () => {
  it("按工作表前缀生成绑定键", () => {
    const bindings = collectPlaceholderBindings("sheet1", {
      "4,0": "[items.name]",
      "4,1": "[items.amount]",
      "5,0": "不是占位符"
    });
    expect(Object.keys(bindings).sort()).toEqual(["sheet1!4,0", "sheet1!4,1"]);
    expect(bindings["sheet1!4,0"]).toMatchObject({ subCode: "items", fieldKey: "name" });
  });
});

describe("扩展区收缩", () => {
  it("绑定齐全时原样保留", () => {
    const list = [expansion()];
    const next = reconcileExpansions(list, "sheet1", {
      "4,0": { fieldKey: "name", label: "名称", subCode: "items" },
      "4,1": { fieldKey: "amount", label: "金额", subCode: "items" }
    });
    expect(next).toHaveLength(1);
    expect(next[0].columns).toEqual({ "0": "name", "1": "amount" });
    expect(next[0].templateRow).toBe(4);
  });

  it("清空某列单元格后移除该列", () => {
    const next = reconcileExpansions([expansion()], "sheet1", {
      "4,0": { fieldKey: "name", label: "名称", subCode: "items" }
    });
    expect(next[0].columns).toEqual({ "0": "name" });
  });

  it("整行清空后删除整个扩展区", () => {
    const next = reconcileExpansions([expansion()], "sheet1", {});
    expect(next).toHaveLength(0);
  });

  it("主表同名字段不当作明细列", () => {
    const next = reconcileExpansions([expansion()], "sheet1", {
      "4,0": { fieldKey: "name", label: "名称" }
    });
    expect(next).toHaveLength(0);
  });

  it("删除上方行后行号跟随绑定上移，表头行同步平移", () => {
    const next = reconcileExpansions([expansion()], "sheet1", {
      "3,0": { fieldKey: "name", label: "名称", subCode: "items" },
      "3,1": { fieldKey: "amount", label: "金额", subCode: "items" }
    });
    expect(next[0]).toMatchObject({ templateRow: 3, startRow: 3, endRow: 3, headerRow: 2 });
  });

  it("多行行组按绑定实际行恢复范围", () => {
    const next = reconcileExpansions(
      [expansion({ startRow: 4, endRow: 5, templateRow: 4 })],
      "sheet1",
      {
        "3,0": { fieldKey: "name", label: "名称", subCode: "items" },
        "3,1": { fieldKey: "amount", label: "金额", subCode: "items" },
        "4,0": { fieldKey: "name", label: "名称", subCode: "items" },
        "4,1": { fieldKey: "amount", label: "金额", subCode: "items" }
      }
    );
    expect(next[0]).toMatchObject({ startRow: 3, endRow: 4, templateRow: 3 });
  });

  it("行组内只剩一行绑定时收缩为单行", () => {
    const next = reconcileExpansions(
      [expansion({ startRow: 4, endRow: 5, templateRow: 4 })],
      "sheet1",
      {
        "3,0": { fieldKey: "name", label: "名称", subCode: "items" },
        "3,1": { fieldKey: "amount", label: "金额", subCode: "items" }
      }
    );
    expect(next[0]).toMatchObject({ startRow: 3, endRow: 3, templateRow: 3 });
  });

  it("同列存在远处占位符副本时取离原范围最近的一行", () => {
    const next = reconcileExpansions([expansion()], "sheet1", {
      "4,0": { fieldKey: "name", label: "名称", subCode: "items" },
      "4,1": { fieldKey: "amount", label: "金额", subCode: "items" },
      "40,0": { fieldKey: "name", label: "名称", subCode: "items" }
    });
    expect(next[0].templateRow).toBe(4);
  });

  it("其他工作表与未涉及表保持原对象内容", () => {
    const other = expansion({ id: "sheet2!1,0", sheetId: "sheet2" });
    const next = reconcileExpansions([expansion(), other], "sheet1", {});
    expect(next).toHaveLength(1);
    expect(next[0].sheetId).toBe("sheet2");
  });

  it("切为图片显示的明细列不被移除", () => {
    const bindings = collectPlaceholderBindings("sheet1", {
      "4,0": "[IMG:items.name]",
      "4,1": "[IMG:items.amount]"
    });
    expect(bindings["sheet1!4,0"]).toMatchObject({ fieldKey: "name", subCode: "items" });
    expect(bindings["sheet1!4,1"]).toMatchObject({ fieldKey: "amount", subCode: "items" });
    const next = reconcileExpansions([expansion()], "sheet1", {
      "4,0": { fieldKey: "name", label: "名称", subCode: "items" },
      "4,1": { fieldKey: "amount", label: "金额", subCode: "items" }
    });
    expect(next).toHaveLength(1);
    expect(next[0].columns).toEqual({ "0": "name", "1": "amount" });
  });
});
