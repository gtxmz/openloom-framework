/**
 * 开始节点删除策略的前端判定单测。
 *
 * 判定必须与后端 FlowEngineService.canCancelInstance 同源：按钮显隐错位会表现为
 * 「有按钮但提交被拒」或「无按钮但接口可删」，两个方向都钉住。
 */
import { describe, expect, it } from "vitest";
import { canDeleteStartTask, resolveFlowDeletePolicy } from "@/utils/flowState";

describe("flowDelete", () => {
  it("always：草稿与退回态都可删", () => {
    expect(canDeleteStartTask("DRAFT", "always")).toBe(true);
    expect(canDeleteStartTask("REJECTED", "always")).toBe(true);
  });

  it("draftOnly（默认）：草稿可删、退回后不可删", () => {
    expect(canDeleteStartTask("DRAFT", "draftOnly")).toBe(true);
    expect(canDeleteStartTask("REJECTED", "draftOnly")).toBe(false);
  });

  it("never：两态都不可删", () => {
    expect(canDeleteStartTask("DRAFT", "never")).toBe(false);
    expect(canDeleteStartTask("REJECTED", "never")).toBe(false);
  });

  it("其余状态一律不可删（含状态缺失）", () => {
    for (const policy of ["always", "draftOnly", "never"]) {
      for (const state of ["RUNNING", "APPROVED", "VOIDED", "FAILED", "FORCE_FINISHED", null, undefined]) {
        expect(canDeleteStartTask(state, policy)).toBe(false);
      }
    }
  });

  it("缺省与非法值按退回后不可删归一", () => {
    for (const raw of [undefined, null, "", "ALWAYS", "draft-only", "unknown", 1]) {
      expect(resolveFlowDeletePolicy(raw)).toBe("draftOnly");
    }
    expect(resolveFlowDeletePolicy("always")).toBe("always");
    expect(resolveFlowDeletePolicy("never")).toBe("never");
    expect(canDeleteStartTask("DRAFT", undefined)).toBe(true);
    expect(canDeleteStartTask("REJECTED", undefined)).toBe(false);
  });
});
