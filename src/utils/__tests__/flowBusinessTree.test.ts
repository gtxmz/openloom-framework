/**
 * 业务筛选树组装的单测。
 *
 * 锁定口径：空模块不出现在树里、跨模块业务各自挂到所属模块、无模块的孤儿业务丢弃，
 * 以及勾模块时带出的模块节点值在提交前被剔除。
 */
import { describe, expect, it } from "vitest";
import { buildFlowBusinessTree, pickBusinessIds } from "@/utils/flowBusinessTree";

const MODULES = [
  { id: "m1", name: "销售" },
  { id: "m2", name: "采购" },
  { id: "m3", name: "库存" }
];

const BUSINESSES = [
  { id: "b1", moduleId: "m1", name: "合同" },
  { id: "b2", moduleId: "m1", name: "报价单" },
  { id: "b3", moduleId: "m2", name: "采购单" }
];

describe("buildFlowBusinessTree", () => {
  it("按模块分组，没有业务的模块不出现", () => {
    const tree = buildFlowBusinessTree(MODULES, BUSINESSES);
    expect(tree.map(node => node.value)).toEqual(["m1", "m2"]);
    expect(tree[0].label).toBe("销售");
    expect(tree[0].children?.map(node => node.value)).toEqual(["b1", "b2"]);
    expect(tree[1].children?.map(node => node.value)).toEqual(["b3"]);
  });

  it("跨模块业务同时保留，顺序沿用入参", () => {
    const tree = buildFlowBusinessTree(MODULES, [...BUSINESSES].reverse());
    expect(tree[0].children?.map(node => node.label)).toEqual(["报价单", "合同"]);
    expect(tree[1].children?.map(node => node.label)).toEqual(["采购单"]);
  });

  it("孤儿业务丢弃", () => {
    const tree = buildFlowBusinessTree(MODULES, [...BUSINESSES, { id: "b9", moduleId: "gone", name: "遗留业务" }]);
    expect(JSON.stringify(tree)).not.toContain("b9");
    expect(tree.map(node => node.value)).toEqual(["m1", "m2"]);
  });

  it("moduleId 为空的业务不参与组装", () => {
    expect(buildFlowBusinessTree(MODULES, [{ id: "b8", moduleId: "", name: "无归属" }])).toEqual([]);
  });
});

describe("pickBusinessIds", () => {
  const tree = buildFlowBusinessTree(MODULES, BUSINESSES);

  it("勾中的模块展开为其下全部业务，模块节点值不进结果", () => {
    expect(pickBusinessIds(["m1", "b1", "b2", "m2", "b3"], tree)).toEqual(["b1", "b2", "b3"]);
  });

  it("只勾模块节点（上游未连带 emit 子节点）也展开为其下全部业务", () => {
    expect(pickBusinessIds(["m2"], tree)).toEqual(["b3"]);
  });

  it("只勾业务节点时按业务筛选", () => {
    expect(pickBusinessIds(["b1", "b3"], tree)).toEqual(["b1", "b3"]);
  });

  it("未选中任何节点返回空数组", () => {
    expect(pickBusinessIds(undefined, tree)).toEqual([]);
    expect(pickBusinessIds([], tree)).toEqual([]);
  });
});
