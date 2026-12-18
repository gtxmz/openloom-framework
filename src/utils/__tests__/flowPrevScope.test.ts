import { describe, expect, it } from "vitest";
import { PREV_SCOPE_TIP_GENERIC, formatPrevScopeTip, hasPrevScope } from "../flowPrevScope";

describe("人员范围提示（由上一节点指定人员）", () => {
  it("未配置范围：不展示提示", () => {
    expect(hasPrevScope(undefined)).toBe(false);
    expect(hasPrevScope({ roleIds: [], postIds: [], deptIds: [] })).toBe(false);
    expect(formatPrevScopeTip({ scope: { roleIds: [] }, prevScopeTip: true })).toBe("");
  });

  it("开关关闭：仅提示存在人员限定，不列明细", () => {
    const item = {
      scope: { roleIds: ["1"], deptIds: ["2"] },
      prevScopeTip: false,
      scopeRoleNames: ["管理员"],
      scopeDeptNames: ["财务部"],
    };
    expect(formatPrevScopeTip(item)).toBe(PREV_SCOPE_TIP_GENERIC);
    expect(formatPrevScopeTip(item)).not.toContain("管理员");
    expect(formatPrevScopeTip(item)).not.toContain("财务部");
  });

  it("开关开启：列出具体角色、岗位、部门", () => {
    const text = formatPrevScopeTip({
      scope: { roleIds: ["1", "2"], postIds: ["3"], deptIds: ["4"] },
      prevScopeTip: true,
      scopeRoleNames: ["管理员", "财务"],
      scopePostNames: ["部门经理"],
      scopeDeptNames: ["财务部"],
    });
    expect(text).toBe("仅可选择：角色「管理员、财务」；岗位「部门经理」；部门「财务部」（取交集，岗位/部门含下级）");
  });

  it("开关开启但名称缺失：回落通用提示（仍告知有限定）", () => {
    expect(formatPrevScopeTip({ scope: { roleIds: ["1"] }, prevScopeTip: true })).toBe(PREV_SCOPE_TIP_GENERIC);
  });

  it("只配置一个维度：只列该维度", () => {
    const text = formatPrevScopeTip({
      scope: { deptIds: ["4"] },
      prevScopeTip: true,
      scopeDeptNames: ["财务部"],
    });
    expect(text).toBe("仅可选择：部门「财务部」（取交集，岗位/部门含下级）");
  });
});
