/**
 * 响应字段勾选工具的单测。
 *
 * 覆盖 responseFields.ts 的共享契约：isIdField 判定、pickFields 的全选/交集/强制补 id 三种口径、
 * staleFieldNames 差集，以及写入侧固定列判定（isManagedField/isFixedField/dropFixedFields 的
 * id 除外、managed 命中、租户列判定）。这些口径直接决定「保存给后端的启用字段清单」——
 * 空清单会被后端按全列语义解释，故 null 与 [] 必须区分（分别代表全选与空交集）。
 */
import { describe, expect, it } from "vitest";
import { dropFixedFields, isFixedField, isIdField, isManagedField, pickFields, staleFieldNames } from "../responseFields";

/** 构造响应字段（测试只关心字段名） */
function field(name: string): DyApiField {
  return { name } as DyApiField;
}

describe("isIdField", () => {
  it("忽略大小写判定 id 列", () => {
    expect(isIdField(field("id"))).toBe(true);
    expect(isIdField(field("ID"))).toBe(true);
    expect(isIdField(field("qid"))).toBe(false);
    expect(isIdField(field("user_id"))).toBe(false);
  });
});

describe("pickFields", () => {
  const candidates = [field("ID"), field("name"), field("qty")];

  it("names 为 null/undefined 时全选（空清单=全列语义的 UI 呈现）", () => {
    expect(pickFields(candidates, null)).toHaveLength(3);
    expect(pickFields(candidates)).toHaveLength(3);
  });

  it("非 null 时取交集并保持候选列序（忽略大小写）", () => {
    const picked = pickFields(candidates, ["QTY", "name", "id"]);
    expect(picked.map(item => item.name)).toEqual(["ID", "name", "qty"]);
  });

  it("表存在 id 列时强制补入 id（按候选列序）", () => {
    const picked = pickFields(candidates, ["qty"]);
    expect(picked.map(item => item.name)).toEqual(["ID", "qty"]);
  });

  it("表无 id 列时空交集返回空（保存由 guard 拦截）", () => {
    const noId = [field("name"), field("qty")];
    expect(pickFields(noId, [])).toHaveLength(0);
    expect(pickFields(noId, ["ghost"])).toHaveLength(0);
  });

  it("已剔除的表外勾选名被静默忽略", () => {
    const picked = pickFields(candidates, ["name", "ghost"]);
    expect(picked.map(item => item.name)).toEqual(["ID", "name"]);
  });
});

describe("staleFieldNames", () => {
  const candidates = [field("ID"), field("name")];

  it("返回已不在候选中的勾选名（保留原写法）", () => {
    expect(staleFieldNames(candidates, ["NAME", "ghost", "old_col"])).toEqual(["ghost", "old_col"]);
  });

  it("全部命中时为空数组", () => {
    expect(staleFieldNames(candidates, ["id", "name"])).toEqual([]);
    expect(staleFieldNames(candidates, [])).toEqual([]);
  });
});

describe("isManagedField / isFixedField / dropFixedFields", () => {
  /** 构造带系统维护标记的字段 */
  function managed(name: string): DyApiField {
    return { name, managed: true } as DyApiField;
  }

  it("isManagedField 仅认后端 managed=true（未标记与 undefined 均为 false）", () => {
    expect(isManagedField(field("deleted"))).toBe(false);
    expect(isManagedField(managed("deleted"))).toBe(true);
    expect(isManagedField(managed("id"))).toBe(true);
  });

  it("isFixedField：id 除外；managed 非 id 命中；租户列按 tenantColumn 忽略大小写命中", () => {
    expect(isFixedField(managed("id"), "comp_id")).toBe(false);
    expect(isFixedField(managed("deleted"))).toBe(true);
    expect(isFixedField(managed("create_time"))).toBe(true);
    expect(isFixedField(field("comp_id"), "COMP_ID")).toBe(true);
    expect(isFixedField(field("name"), "comp_id")).toBe(false);
    expect(isFixedField(field("comp_id"))).toBe(false);
  });

  it("dropFixedFields 剔除 deleted/审计/租户、保留 id 与普通列（保持原序）", () => {
    const fields = [managed("id"), managed("deleted"), managed("create_time"), field("name"), field("comp_id")];
    expect(dropFixedFields(fields, "comp_id").map(item => item.name)).toEqual(["id", "name"]);
    //未配置租户列时不剔同名普通列
    expect(dropFixedFields(fields).map(item => item.name)).toEqual(["id", "name", "comp_id"]);
  });
});
