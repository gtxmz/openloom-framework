import { describe, expect, it } from "vitest";
import {
  columnSourceList,
  columnSourcePorts,
  columnTypeLabel,
  mappingCandidates,
  mappingTargets,
  parseColumnSource,
  resolveColumnCandidateItems,
  resolveColumnCandidates
} from "../columnSource";
import type { DfPropertyField } from "../../types/meta";

/** 构造列清单字段 */
const field = (columnSource?: string): DfPropertyField => ({
  name: "keyColumns",
  label: "主键列",
  type: "column-list",
  columnSource
});

/** 构造列元数据 */
const col = (name: string, extra: Partial<DataFlowColumnMeta> = {}): DataFlowColumnMeta => ({
  name,
  typeName: "VARCHAR",
  ...extra
});

describe("parseColumnSource", () => {
  it("识别 input/table/mapping 三种形态", () => {
    expect(parseColumnSource("input:1")).toEqual({ kind: "input", port: 1 });
    expect(parseColumnSource("table:tableRef")).toEqual({ kind: "table", attr: "tableRef" });
    expect(parseColumnSource("mapping:columnMappings")).toEqual({ kind: "mapping", attr: "columnMappings" });
  });

  it("无法识别的形态返回 null", () => {
    expect(parseColumnSource("")).toBeNull();
    expect(parseColumnSource("input:x")).toBeNull();
    expect(parseColumnSource("table:1abc")).toBeNull();
    expect(parseColumnSource("other:attr")).toBeNull();
  });
});

describe("columnSourceList / columnSourcePorts", () => {
  it("逗号分隔多来源按顺序解析并丢弃非法项", () => {
    expect(columnSourceList("mapping:columnMappings, input:0,bad")).toEqual([
      { kind: "mapping", attr: "columnMappings" },
      { kind: "input", port: 0 }
    ]);
  });

  it("端口清单去重保序", () => {
    expect(columnSourcePorts("input:0,input:1,input:0")).toEqual([0, 1]);
    expect(columnSourcePorts(undefined)).toEqual([]);
  });
});

describe("columnTypeLabel", () => {
  it("字符类带长度、小数类带精度、其余原样", () => {
    expect(columnTypeLabel({ typeName: "VARCHAR", size: 64 })).toBe("VARCHAR(64)");
    expect(columnTypeLabel({ typeName: "DECIMAL", size: 10, scale: 2 })).toBe("DECIMAL(10,2)");
    expect(columnTypeLabel({ typeName: "DECIMAL", size: 10 })).toBe("DECIMAL(10,0)");
    expect(columnTypeLabel({ typeName: "BIGINT" })).toBe("BIGINT");
    expect(columnTypeLabel({ typeName: "" })).toBe("");
  });

  it("语义类型 STRING/DECIMAL 同口径", () => {
    expect(columnTypeLabel({ typeName: "STRING", size: 64 })).toBe("STRING(64)");
    expect(columnTypeLabel({ typeName: "DECIMAL", size: 18, scale: 4 })).toBe("DECIMAL(18,4)");
  });
});

describe("mappingCandidates / mappingTargets", () => {
  const createColumns = [
    { name: "id", kind: "ID", length: 20, notNull: true, primaryKey: true, comment: "主键" },
    { name: "name", kind: "STRING", length: 64, notNull: true, comment: "姓名" }
  ];

  it("按 target 取列并合继承快照的类型/长度/注释/主键", () => {
    const rows = [
      { source: "userId", target: "id" },
      { source: "userName", target: "name" }
    ];
    const candidates = mappingCandidates(rows, createColumns);
    expect(candidates.map(item => item.name)).toEqual(["id", "name"]);
    expect(candidates[0].typeName).toBe("ID");
    expect(candidates[0].primaryKey).toBe(true);
    expect(candidates[0].nullable).toBe(false);
    expect(candidates[0].remarks).toBe("主键");
    expect(candidates[1].typeName).toBe("STRING");
    expect(candidates[1].size).toBe(64);
    expect(candidates[1].remarks).toBe("姓名");
  });

  it("映射行的注释/主键/非空覆盖快照值，空注释可清空", () => {
    const rows = [
      { source: "userId", target: "id", comment: "用户ID", primaryKey: false, notNull: false },
      { source: "userName", target: "name", comment: "" }
    ];
    const candidates = mappingCandidates(rows, createColumns);
    expect(candidates[0].remarks).toBe("用户ID");
    expect(candidates[0].primaryKey).toBe(false);
    expect(candidates[0].nullable).toBe(true);
    expect(candidates[1].remarks).toBeNull();
  });

  it("JSON 文本与数组等价，空 target 与重复 target 跳过", () => {
    const rows = [
      { source: "a", target: "order_no" },
      { source: "b", target: "order_no" },
      { source: "c", target: "" }
    ];
    expect(mappingTargets(rows)).toEqual(["order_no"]);
    expect(mappingTargets(JSON.stringify(rows))).toEqual(["order_no"]);
  });

  it("无快照时只有列名与行内信息", () => {
    const candidates = mappingCandidates([{ source: "a", target: "t1", notNull: true }]);
    expect(candidates[0]).toMatchObject({ name: "t1", typeName: "", nullable: false });
  });

  it("空值与非法 JSON 返回空", () => {
    expect(mappingTargets(undefined)).toEqual([]);
    expect(mappingTargets("")).toEqual([]);
    expect(mappingTargets("不是JSON")).toEqual([]);
    expect(mappingTargets({ target: "x" })).toEqual([]);
  });
});

describe("resolveColumnCandidateItems", () => {
  const mappings = [{ source: "orderNo", target: "order_no" }];

  it("映射目标列优先于上游列", () => {
    const items = resolveColumnCandidateItems(field("mapping:columnMappings,input:0"), {
      inputColumns: { 0: [col("orderNo", { typeName: "VARCHAR", size: 32 })] },
      properties: { columnMappings: mappings },
      sampleColumns: ["sample"]
    });
    expect(items.map(item => item.name)).toEqual(["order_no"]);
  });

  it("未配置映射时回退上游列（保留元数据），上游列也空时回退样例（仅列名）", () => {
    const items = resolveColumnCandidateItems(field("mapping:columnMappings,input:0"), {
      inputColumns: { 0: [col("orderNo", { typeName: "VARCHAR", size: 32, remarks: "订单号" })] },
      properties: { columnMappings: [] },
      sampleColumns: ["sample"]
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "orderNo", typeName: "VARCHAR", size: 32, remarks: "订单号" });

    const fallback = resolveColumnCandidateItems(field("mapping:columnMappings,input:0"), {
      inputColumns: {},
      properties: { columnMappings: "[]" },
      sampleColumns: ["sample"]
    });
    expect(fallback).toEqual([{ name: "sample", typeName: "" }]);
  });

  it("table 来源未加载时为空且不回退样例（保持既有单来源行为）", () => {
    expect(
      resolveColumnCandidateItems(field("table:tableRef"), {
        tableColumns: () => [],
        sampleColumns: ["sample"]
      })
    ).toEqual([]);
  });

  it("table 来源有元数据列时按属性名取值", () => {
    const items = resolveColumnCandidateItems(field("table:tableRef"), {
      tableColumns: attr => (attr === "tableRef" ? [col("id", { typeName: "BIGINT" }), col("name")] : []),
      properties: { tableRef: { table: "t_user" } }
    });
    expect(items.map(item => item.name)).toEqual(["id", "name"]);
    expect(items[0].typeName).toBe("BIGINT");
  });

  it("单来源 input 无上游列时回退样例列", () => {
    expect(
      resolveColumnCandidates(field("input:0"), { inputColumns: {}, sampleColumns: ["a"] })
    ).toEqual(["a"]);
    expect(
      resolveColumnCandidates(field("input:0"), { inputColumns: { 0: [col("x")] }, sampleColumns: ["a"] })
    ).toEqual(["x"]);
  });

  it("无声明时直接使用样例列", () => {
    expect(resolveColumnCandidates(field(), { sampleColumns: ["a", "b"] })).toEqual(["a", "b"]);
    expect(resolveColumnCandidates(field(), {})).toEqual([]);
  });
});
