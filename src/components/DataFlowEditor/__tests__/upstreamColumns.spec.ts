/**
 * 上游列解析测试：同一端口多条入边（虚拟节点/可复用锚点）按入边顺序取第一条能解析出列的；
 * 透传类节点（过滤/排序/延时/条件分支/循环完成信号）继续向上穿透；join 合并左右列（重名后缀，元数据保留）。
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/api/modules/system/dataFlow", () => ({
  dataFlow: () => ({
    metaColumns: async ({ table }: { table: string }) => ({
      data:
        table === "orders"
          ? [
              { name: "id", typeName: "BIGINT", remarks: "主键", primaryKey: true },
              { name: "amount", typeName: "DECIMAL", size: 10, scale: 2 }
            ]
          : [
              { name: "id", typeName: "VARCHAR", size: 32 },
              { name: "dept", typeName: "VARCHAR", size: 64, remarks: "部门" }
            ]
    })
  })
}));

import { createUpstreamColumnResolver } from "../utils/upstreamColumns";
import type { DfDefinition } from "../types/meta";

const readNode = (id: string, table: string, extra: Record<string, any> = {}) => ({
  id,
  type: "builtin:dbRead",
  properties: { mode: "TABLE", tableRef: { table }, ...extra }
});

describe("上游列解析", () => {
  it("多入边按顺序跳过无列分支，取第一条能解析的列（带元数据）", async () => {
    const definition: DfDefinition = {
      nodes: [
        { id: "c1", type: "builtin:const", properties: {} },
        readNode("r1", "orders"),
        { id: "v1", type: "builtin:virtual", properties: {} },
        { id: "w1", type: "builtin:dbWrite", properties: {} }
      ],
      edges: [
        { id: "e1", source: "c1", target: "v1", targetPort: 0 },
        { id: "e2", source: "r1", target: "v1", targetPort: 0 },
        { id: "e3", source: "v1", target: "w1", targetPort: 0 }
      ]
    };
    const resolve = createUpstreamColumnResolver(() => definition);

    const columns = await resolve("w1", 0);
    expect(columns.map(column => column.name)).toEqual(["id", "amount"]);
    expect(columns[0]).toMatchObject({ typeName: "BIGINT", remarks: "主键", primaryKey: true });
    expect(columns[1]).toMatchObject({ typeName: "DECIMAL", size: 10, scale: 2 });
  });

  it("延时节点透传上游列元数据", async () => {
    const definition: DfDefinition = {
      nodes: [
        readNode("r1", "orders"),
        { id: "d1", type: "builtin:delay", properties: { durationMs: 100 } },
        { id: "f1", type: "builtin:filter", properties: {} }
      ],
      edges: [
        { id: "e1", source: "r1", target: "d1", targetPort: 0 },
        { id: "e2", source: "d1", target: "f1", targetPort: 0 }
      ]
    };
    const resolve = createUpstreamColumnResolver(() => definition);

    const columns = await resolve("f1", 0);
    expect(columns.map(column => column.name)).toEqual(["id", "amount"]);
    expect(columns[1].typeName).toBe("DECIMAL");
  });

  it("多入边全部无法解析列时返回空", async () => {
    const definition: DfDefinition = {
      nodes: [
        { id: "c1", type: "builtin:const", properties: {} },
        { id: "c2", type: "builtin:const", properties: {} },
        { id: "v1", type: "builtin:virtual", properties: {} }
      ],
      edges: [
        { id: "e1", source: "c1", target: "v1", targetPort: 0 },
        { id: "e2", source: "c2", target: "v1", targetPort: 0 }
      ]
    };
    const resolve = createUpstreamColumnResolver(() => definition);

    await expect(resolve("v1", 0)).resolves.toEqual([]);
  });

  it("选表读取按勾选列过滤并保持勾选顺序，缺失列以空类型占位", async () => {
    const definition: DfDefinition = {
      nodes: [readNode("r1", "orders", { columns: ["amount", "ghost"] }), { id: "w1", type: "builtin:dbWrite", properties: {} }],
      edges: [{ id: "e1", source: "r1", target: "w1", targetPort: 0 }]
    };
    const resolve = createUpstreamColumnResolver(() => definition);

    const columns = await resolve("w1", 0);
    expect(columns.map(column => column.name)).toEqual(["amount", "ghost"]);
    expect(columns[0]).toMatchObject({ typeName: "DECIMAL", size: 10, scale: 2 });
    expect(columns[1]).toEqual({ name: "ghost", typeName: "" });
  });

  it("join 合并左右列：右列重名追加后缀且保留元数据，非重名原样输出", async () => {
    const definition: DfDefinition = {
      nodes: [
        readNode("r1", "orders"),
        readNode("r2", "users"),
        { id: "j1", type: "builtin:join", properties: { rightSuffix: "_r" } },
        { id: "w1", type: "builtin:dbWrite", properties: {} }
      ],
      edges: [
        { id: "e1", source: "r1", target: "j1", targetPort: 0 },
        { id: "e2", source: "r2", target: "j1", targetPort: 1 },
        { id: "e3", source: "j1", target: "w1", targetPort: 0 }
      ]
    };
    const resolve = createUpstreamColumnResolver(() => definition);

    const columns = await resolve("w1", 0);
    expect(columns.map(column => column.name)).toEqual(["id", "amount", "id_r", "dept"]);
    expect(columns[2]).toMatchObject({ name: "id_r", typeName: "VARCHAR", size: 32 });
    expect(columns[3]).toMatchObject({ name: "dept", remarks: "部门" });
  });
});
