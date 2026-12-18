/**
 * 写互斥键单测：数据库写入按「数据源 + 表限定名」分组，兼容选表值三形态（对象/JSON 文本/纯字符串）
 * 与自动建表模式（targetSchema.targetTable），与后端 writeMutexKey 同口径。
 */
import { describe, expect, it } from "vitest";
import { computeWriteMutexConflicts } from "../writeMutex";
import type { DfDefinition } from "../../types/meta";

const dbWrite = (id: string, properties: Record<string, any>) => ({ id, type: "builtin:dbWrite", properties });

describe("computeWriteMutexConflicts（数据库写入）", () => {
  it("选表对象与纯字符串指向同一张表时同组排队（对象不再塌缩为 [object Object]）", () => {
    const definition: DfDefinition = {
      nodes: [
        dbWrite("a", { dsRef: "ds1", table: { catalog: null, schema: null, table: "T_Order" } }),
        dbWrite("b", { dsRef: "ds1", table: "t_order" })
      ],
      edges: []
    };
    const conflicts = computeWriteMutexConflicts(definition);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].nodeIds.sort()).toEqual(["a", "b"]);
    expect(conflicts[0].message).toContain("t_order");
  });

  it("JSON 文本选表值与对象等价", () => {
    const definition: DfDefinition = {
      nodes: [
        dbWrite("a", { dsRef: "", table: '{"catalog":null,"schema":null,"table":"t_x"}' }),
        dbWrite("b", { dsRef: "", table: { table: "t_x" } })
      ],
      edges: []
    };
    expect(computeWriteMutexConflicts(definition)).toHaveLength(1);
  });

  it("自动建表模式按 targetSchema.targetTable 分组，与已存在表的 schema.table 同组", () => {
    const definition: DfDefinition = {
      nodes: [
        dbWrite("a", { dsRef: "ds1", tableMode: "CREATE", targetSchema: "public", targetTable: "t_new" }),
        dbWrite("b", { dsRef: "ds1", tableMode: "EXISTING", table: { schema: "public", table: "t_new" } })
      ],
      edges: []
    };
    expect(computeWriteMutexConflicts(definition)).toHaveLength(1);
  });

  it("不同数据源或不同表不互斥；未配置目标表不参与推导", () => {
    const definition: DfDefinition = {
      nodes: [
        dbWrite("a", { dsRef: "ds1", table: "t_a" }),
        dbWrite("b", { dsRef: "ds2", table: "t_a" }),
        dbWrite("c", { dsRef: "ds1", table: "t_b" }),
        dbWrite("d", { dsRef: "ds1", tableMode: "CREATE", targetTable: "" })
      ],
      edges: []
    };
    expect(computeWriteMutexConflicts(definition)).toEqual([]);
  });
});
