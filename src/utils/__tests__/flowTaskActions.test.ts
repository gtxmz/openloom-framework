/**
 * 流程人工节点动作表的单测。
 *
 * 覆盖固定顺序与权限过滤：批准恒在首位、无退回权限时作废前移、仅保存、无额外权限。
 */
import { describe, expect, it } from "vitest";
import { buildFlowTaskActions, FLOW_TASK_ACTION_DEFS } from "@/utils/flowTaskActions";

const keysOf = (perms: string[]) => buildFlowTaskActions(perm => perms.includes(perm)).map(a => a.key);

describe("flowTaskActions", () => {
  it("全集保持固定顺序：批准→退回→作废→保存→转办→加签→抄送", () => {
    expect(FLOW_TASK_ACTION_DEFS.map(a => a.key)).toEqual([
      "approve",
      "reject",
      "void",
      "save",
      "transfer",
      "addSign",
      "cc"
    ]);
  });

  it("全权限时批准恒在首位，其余按顺序全出", () => {
    expect(keysOf(["reject", "void", "save", "transfer", "addSign", "cc"])).toEqual([
      "approve",
      "reject",
      "void",
      "save",
      "transfer",
      "addSign",
      "cc"
    ]);
  });

  it("无退回有作废：作废前移为行内第 2 个", () => {
    expect(keysOf(["void", "save"]).slice(0, 2)).toEqual(["approve", "void"]);
  });

  it("仅保存：行内只有批准与保存，更多为空", () => {
    expect(keysOf(["save"])).toEqual(["approve", "save"]);
  });

  it("无任何额外权限：只有批准，无更多", () => {
    expect(keysOf([])).toEqual(["approve"]);
  });
});
