import { describe, expect, it, vi } from "vitest";
import type { DataModel } from "@/components/WorkflowEditor/types";

// 字典模块会连带加载接口层，模拟数据测试不关心字典标签，直接置空
vi.mock("@/components/ConditionGroupEditor/dictOptions", () => ({
  dictItems: () => []
}));

import { buildMockPrintData } from "../previewData";

/** 构造字段节点 */
const field = (fieldKey: string, type: DataModel["type"]): DataModel => ({
  id: `id-${fieldKey}`,
  fieldKey,
  label: fieldKey,
  type
});

/** 构造子表节点 */
const detail = (fieldKey: string, children: DataModel[]): DataModel => ({
  id: `id-${fieldKey}`,
  fieldKey,
  label: fieldKey,
  type: "ARRAY_MAX",
  subTable: true,
  relation: "ONE_TO_MANY",
  children
});

describe("打印预览模拟数据", () => {
  it("子表节点生成 3 行明细，行键为子表字段 key", () => {
    const data = buildMockPrintData([
      field("title", "TEXT"),
      detail("items", [field("name", "TEXT"), field("amount", "DECIMAL")])
    ]);
    expect(data.title).toBe("示例文本");
    expect(Array.isArray(data.items)).toBe(true);
    expect(data.items).toHaveLength(3);
    expect(data.items[0].name).toBe("示例文本1");
    expect(data.items[2].amount).toBeCloseTo(301.5);
  });

  it("明细区 subCode 命中字段树节点时保持 3 行", () => {
    const data = buildMockPrintData([detail("items", [field("name", "TEXT")])], undefined, [
      { subCode: "items", columnKeys: ["name"] }
    ]);
    expect(data.items).toHaveLength(3);
    expect(data.items[2].name).toBe("示例文本3");
  });

  it("字段树取不到子表节点时按扩展区列 key 兜底 3 行", () => {
    const data = buildMockPrintData([field("title", "TEXT")], undefined, [
      { subCode: "orders", columnKeys: ["goods", "qty"] }
    ]);
    expect(data.orders).toHaveLength(3);
    expect(data.orders[0]).toEqual({ goods: "示例1", qty: "示例1" });
    expect(data.orders[2]).toEqual({ goods: "示例3", qty: "示例3" });
  });

  it("子表节点嵌套在 children 下也能按 subCode 找到并生成 3 行", () => {
    const group: DataModel = { ...field("group", "TEXT"), children: [detail("items", [field("name", "TEXT")])] };
    const data = buildMockPrintData([group], undefined, [{ subCode: "items", columnKeys: ["name"] }]);
    expect(data.items).toHaveLength(3);
    expect(data.items[1].name).toBe("示例文本2");
  });

  it("多个明细区各自独立生成 3 行", () => {
    const data = buildMockPrintData([field("title", "TEXT")], undefined, [
      { subCode: "a", columnKeys: ["x"] },
      { subCode: "b", columnKeys: ["y"] }
    ]);
    expect(data.a).toHaveLength(3);
    expect(data.b).toHaveLength(3);
    expect(data.a[0]).toEqual({ x: "示例1" });
    expect(data.b[0]).toEqual({ y: "示例1" });
  });

  it("明细区配置父格分组时按 3 组 × 2 行生成，组内同值、组间不同", () => {
    const data = buildMockPrintData([detail("items", [field("city", "TEXT"), field("amount", "DECIMAL")])], undefined, [
      { subCode: "items", columnKeys: ["city", "amount"], groupBy: "city" }
    ]);
    expect(data.items).toHaveLength(6);
    expect(data.items.map(item => item.city)).toEqual(["分组一", "分组一", "分组二", "分组二", "分组三", "分组三"]);
    // 非分组列仍按行号递增，便于核对明细复制
    expect(data.items[0].amount).toBeCloseTo(100.5);
    expect(data.items[5].amount).toBeCloseTo(603);
  });

  it("分组字段不在字段树里时，兜底明细同样按组生成", () => {
    const data = buildMockPrintData([field("title", "TEXT")], undefined, [
      { subCode: "orders", columnKeys: ["city", "goods"], groupBy: "city" }
    ]);
    expect(data.orders).toHaveLength(6);
    expect(data.orders.map(item => item.city)).toEqual(["分组一", "分组一", "分组二", "分组二", "分组三", "分组三"]);
    expect(data.orders[1].goods).toBe("示例2");
  });

  it("分组字段未绑定在明细列中时退回普通 3 行", () => {
    const data = buildMockPrintData([field("title", "TEXT")], undefined, [
      { subCode: "orders", columnKeys: ["goods"], groupBy: "city" }
    ]);
    expect(data.orders).toHaveLength(3);
    expect(data.orders[0]).toEqual({ goods: "示例1" });
  });
});
