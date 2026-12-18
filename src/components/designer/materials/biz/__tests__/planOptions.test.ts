/**
 * 方案选项行纯函数单测：归一兜底、逐级不可变合并、穿梭框拍平、全量本地过滤。
 */
import { describe, expect, it } from "vitest";
import { mergePlanChildren, normalizePlanRows, toTransferPlanRows, treeNodeMatches } from "../planOptions";

describe("normalizePlanRows", () => {
  it("label 缺失时回落为取值文本", () => {
    const rows = normalizePlanRows([{ label: "", value: 7 }, { label: undefined as any, value: "a" }]);
    expect(rows[0].label).toBe("7");
    expect(rows[1].label).toBe("a");
  });

  it("children 递归归一且不改动入参", () => {
    const source: BizDataLookupItem[] = [{ value: "p", label: "", children: [{ value: "c", label: "" }] }];
    const rows = normalizePlanRows(source);
    expect(rows[0].label).toBe("p");
    expect(rows[0].children?.[0].label).toBe("c");
    expect(source[0].label, "入参不得被就地修改").toBe("");
  });

  it("空输入返回空数组", () => {
    expect(normalizePlanRows(null)).toEqual([]);
    expect(normalizePlanRows(undefined)).toEqual([]);
  });
});

describe("mergePlanChildren", () => {
  it("挂到命中父节点且返回新树", () => {
    const tree: BizDataLookupItem[] = [{ value: "p", label: "父" }];
    const merged = mergePlanChildren(tree, "p", [{ value: "c", label: "子" }]);
    expect(merged[0].children?.[0].label).toBe("子");
    expect(tree[0].children).toBeUndefined();
    expect(merged).not.toBe(tree);
  });

  it("深层父节点同样命中", () => {
    const tree: BizDataLookupItem[] = [{ value: "root", label: "根", children: [{ value: "p", label: "父" }] }];
    const merged = mergePlanChildren(tree, "p", [{ value: "c", label: "子" }]);
    expect(merged[0].children?.[0].children?.[0].label).toBe("子");
  });

  it("父节点不在树中原样返回", () => {
    const tree: BizDataLookupItem[] = [{ value: "p", label: "父" }];
    expect(mergePlanChildren(tree, "ghost", [{ value: "c", label: "子" }])).toEqual(tree);
  });

  it("取值类型不同按文本比较", () => {
    const tree: BizDataLookupItem[] = [{ value: 1, label: "父" }];
    expect(mergePlanChildren(tree, "1", [{ value: "c", label: "子" }])[0].children?.length).toBe(1);
  });
});

describe("toTransferPlanRows", () => {
  it("按先序拍平并映射 key/label", () => {
    const rows = toTransferPlanRows([
      { value: "p", label: "父", children: [{ value: "c", label: "" }] }
    ]);
    expect(rows).toEqual([
      { key: "p", label: "父" },
      { key: "c", label: "c" }
    ]);
  });

  it("空输入返回空数组", () => {
    expect(toTransferPlanRows(null)).toEqual([]);
  });
});

describe("treeNodeMatches", () => {
  const tree: BizDataLookupItem[] = [
    {
      value: "east",
      label: "华东",
      children: [
        { value: "sh", label: "上海", children: [{ value: "pd", label: "浦东" }] },
        { value: "js", label: "江苏" }
      ]
    },
    { value: "north", label: "华北" }
  ];

  it("空关键字原样返回", () => {
    expect(treeNodeMatches(tree, "  ")).toBe(tree);
  });

  it("命中字段保留其祖先路径", () => {
    const filtered = treeNodeMatches(tree, "浦东");
    expect(filtered.length).toBe(1);
    expect(filtered[0].label).toBe("华东");
    expect(filtered[0].children?.[0].label).toBe("上海");
    expect(filtered[0].children?.[0].children?.[0].label).toBe("浦东");
  });

  it("自身命中时整棵保留", () => {
    const filtered = treeNodeMatches(tree, "华东");
    expect(filtered[0].children?.length).toBe(2);
  });

  it("大小写不敏感且无命中返回空数组", () => {
    const rows: BizDataLookupItem[] = [{ value: "a", label: "ABC" }];
    expect(treeNodeMatches(rows, "abc").length).toBe(1);
    expect(treeNodeMatches(rows, "zzz")).toEqual([]);
  });
});
