import { describe, expect, it } from "vitest";
import { normalizeCellSchema, resolveCellModelValue, resolveCellSchema } from "../bizColumnRender";
import type { ComponentSchema } from "../../../types";

describe("normalizeCellSchema", () => {
  it("按稳定路径补齐根组件与子组件 ID", () => {
    const schema = normalizeCellSchema(
      { type: "container", children: [{ type: "tag" }, { type: "button" }] } as any,
      "list1",
      "status",
      2
    );
    expect(schema.id).toBe("list1__status__2");
    expect(schema.children?.[0].id).toBe("list1__status__2_0");
    expect(schema.children?.[1].id).toBe("list1__status__2_1");
  });

  it("保留用户配置的 ID", () => {
    const schema = normalizeCellSchema({ id: "custom", type: "tag" } as any, "list1", "status");
    expect(schema.id).toBe("custom");
  });

  it("不修改调用方传入的对象", () => {
    const raw = { type: "tag" } as any;
    const schema = normalizeCellSchema(raw, "list1", "status");
    expect(raw.id).toBeUndefined();
    expect(schema).not.toBe(raw);
  });
});

describe("resolveCellSchema", () => {
  it("cell.field 留空时回退列字段", () => {
    const schema = resolveCellSchema({ type: "tag" }, "status");
    expect(schema?.field).toBe("status");
    expect(schema?.type).toBe("tag");
  });

  it("cell.field 已配置时保留自身字段", () => {
    expect(resolveCellSchema({ type: "tag", field: "amount" }, "status")?.field).toBe("amount");
  });

  it("无 type 时返回 undefined（回退默认列渲染）", () => {
    expect(resolveCellSchema(undefined, "status")).toBeUndefined();
    expect(resolveCellSchema({ type: "" }, "status")).toBeUndefined();
  });

  it("回退列字段后求值取列值而非整行", () => {
    const row = { status: "RUNNING", amount: 12 };
    const schema = resolveCellSchema({ type: "elText", props: {} }, "status")!;
    expect(resolveCellModelValue(schema, row)).toBe("RUNNING");
  });

  it("不修改调用方传入的 cell", () => {
    const cell = { type: "tag" } as any;
    resolveCellSchema(cell, "status");
    expect(cell.field).toBeUndefined();
  });
});

describe("列组件实例 ID 前缀", () => {
  it("不同列下标生成不同根 ID（两列同字段不冲突）", () => {
    const a = normalizeCellSchema(resolveCellSchema({ type: "tag" }, "status")!, "list1__col0", "status", 0);
    const b = normalizeCellSchema(resolveCellSchema({ type: "tag" }, "status")!, "list1__col2", "status", 0);
    expect(a.id).toBe("list1__col0__status__0");
    expect(b.id).toBe("list1__col2__status__0");
    expect(a.id).not.toBe(b.id);
  });
});

describe("resolveCellModelValue", () => {
  const row = { status: "RUNNING", amount: 12 };

  it("有 field 时注入当前行字段值", () => {
    expect(resolveCellModelValue({ type: "input", field: "status" } as unknown as ComponentSchema, row)).toBe("RUNNING");
  });

  it("字段值缺失时返回 null（避免回落表单数据或默认值）", () => {
    expect(resolveCellModelValue({ type: "input", field: "missing" } as unknown as ComponentSchema, row)).toBeNull();
  });

  it("无 field 时注入整行", () => {
    expect(resolveCellModelValue({ type: "tag" } as unknown as ComponentSchema, row)).toBe(row);
  });

  it("显式 modelValue 覆盖默认注入", () => {
    expect(
      resolveCellModelValue({ type: "input", field: "status" } as unknown as ComponentSchema, row, { modelValue: "CUSTOM" })
    ).toBe("CUSTOM");
  });
});
