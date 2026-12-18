/**
 * 默认连线冲突筛选单测：同源节点只允许一条默认线，切换时需找到旧默认线以便确认替换。
 */
import { describe, expect, it } from "vitest";
import { findConflictingDefaultEdge } from "../edgeDefault";

const edge = (id: string, sourceNodeId: string, targetNodeId: string, isDefault: boolean) => ({
  id,
  sourceNodeId,
  targetNodeId,
  properties: { default: isDefault }
});

describe("findConflictingDefaultEdge（同源默认线冲突）", () => {
  it("命中同源节点的旧默认线", () => {
    const edges = [edge("e1", "c1", "n1", true), edge("e2", "c1", "n2", false), edge("e3", "c2", "n3", true)];
    expect(findConflictingDefaultEdge(edges, "e2", "c1")?.id).toBe("e1");
  });

  it("排除当前边自身", () => {
    const edges = [edge("e1", "c1", "n1", false), edge("e2", "c1", "n2", true)];
    expect(findConflictingDefaultEdge(edges, "e2", "c1")).toBeUndefined();
  });

  it("不同源节点的默认线不算冲突", () => {
    const edges = [edge("e1", "c2", "n1", true)];
    expect(findConflictingDefaultEdge(edges, "e2", "c1")).toBeUndefined();
  });

  it("default 非布尔 true 不视为默认线", () => {
    const edges = [{ id: "e1", sourceNodeId: "c1", properties: { default: "true" } }];
    expect(findConflictingDefaultEdge(edges, "e2", "c1")).toBeUndefined();
  });
});
