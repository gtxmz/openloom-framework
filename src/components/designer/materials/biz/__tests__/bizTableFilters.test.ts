/**
 * 业务列表查询条件合并的单测。
 *
 * 覆盖外部注入契约 upsertInjectedFilters（按 field 合并覆盖）；注入条件与查询字段条件的
 * 合并由后端按同一口径完成（同字段注入优先），不在前端重复实现。纯函数，不依赖组件实例。
 */
import { describe, expect, it } from "vitest";
import { upsertInjectedFilters } from "../bizTableFilters";

function cond(field: string, op: BizDataFilterOp = "eq", value: any = 1, value2?: any): BizDataFilter {
  return value2 === undefined ? { field, op, value } : { field, op, value, value2 };
}

describe("upsertInjectedFilters", () => {
  it("空已注入时全量追加并保持入参顺序", () => {
    const result = upsertInjectedFilters([], [cond("a"), cond("b")]);
    expect(result.map(x => x.field)).toEqual(["a", "b"]);
  });

  it("同名字段覆盖条件，且保持该字段原有位置", () => {
    const result = upsertInjectedFilters([cond("a", "eq", 1), cond("b", "eq", 2)], [cond("a", "ge", 9)]);
    expect(result.map(x => x.field)).toEqual(["a", "b"]);
    expect(result[0]).toEqual(cond("a", "ge", 9));
  });

  it("不同字段累积，本次入参内部同名亦按后者生效", () => {
    const result = upsertInjectedFilters([cond("a")], [cond("b", "eq", 1), cond("b", "eq", 2)]);
    expect(result.map(x => x.field)).toEqual(["a", "b"]);
    expect(result[1].value).toBe(2);
  });

  it("丢弃缺 field 的项，非数组入参视为无有效注入", () => {
    const result = upsertInjectedFilters([cond("a")], [null as any, { op: "eq", value: 1 } as any, cond("b")]);
    expect(result.map(x => x.field)).toEqual(["a", "b"]);
    expect(upsertInjectedFilters([cond("a")], null as any).map(x => x.field)).toEqual(["a"]);
  });

  it("不改动入参", () => {
    const current = [cond("a", "eq", 1)];
    const incoming = [cond("a", "eq", 2)];
    upsertInjectedFilters(current, incoming);
    expect(current[0].value).toBe(1);
    expect(incoming[0].value).toBe(2);
  });
});
