/**
 * 业务视图字段名合规校验的单测。
 *
 * 覆盖绑定校验三条判据（未绑定 / 字段已删除 / 字段名不一致）、
 * 五类子节点遍历、循环容器子树豁免与提示文案格式化。
 */
import { describe, expect, it } from "vitest";
import { FIELD_NAME_FREE_TYPES, collectFieldSourceIssues, formatFieldSourceIssues } from "../fieldSourceValidation";
import type { ComponentSchema, PageSchema } from "../../types";
import type { DataModel } from "@/components/WorkflowEditor/types";

/** 构造数据模型字段 */
function field(id: string, fieldKey: string, extra: Partial<DataModel> = {}): DataModel {
  return { id, fieldKey, label: fieldKey, type: "TEXT", ...extra };
}

/** 构造组件 */
function comp(id: string, extra: Partial<ComponentSchema> = {}): ComponentSchema {
  return { id, type: "input", ...extra };
}

/** 构造页面 schema */
function page(components: ComponentSchema[]): PageSchema {
  return { components } as unknown as PageSchema;
}

const models: DataModel[] = [
  field("1", "custName"),
  field("2", "custAge", { type: "INTEGER" }),
  field("9", "sub", { type: "OBJECT", subTable: true, children: [field("10", "subItem")] })
];

describe("collectFieldSourceIssues", () => {
  it("字段名与模型字段键一致时通过", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: "custName", modelFieldId: "1" })]), models);
    expect(issues).toEqual([]);
  });

  it("字段名前后空白被忽略后比较", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: " custName ", modelFieldId: "1" })]), models);
    expect(issues).toEqual([]);
  });

  it("有字段名但未绑定模型字段时判为未绑定", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { label: "客户名称", field: "custName" })]), models);
    expect(issues).toEqual([
      { componentId: "c1", label: "客户名称", field: "custName", reason: "unbound" }
    ]);
  });

  it("绑定的模型字段已删除时判为字段缺失", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: "gone", modelFieldId: "404" })]), models);
    expect(issues).toEqual([{ componentId: "c1", label: "input", field: "gone", reason: "missingField" }]);
  });

  it("字段名与模型字段键不一致时判为不一致且带出期望键", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: "age", modelFieldId: "2" })]), models);
    expect(issues).toEqual([
      { componentId: "c1", label: "input", field: "age", reason: "mismatch", modelFieldKey: "custAge" }
    ]);
  });

  it("字段名为空白时不参与校验", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: "   " }), comp("c2")]), models);
    expect(issues).toEqual([]);
  });

  it("子表内的字段能被索引到", () => {
    const issues = collectFieldSourceIssues(page([comp("c1", { field: "subItem", modelFieldId: "10" })]), models);
    expect(issues).toEqual([]);
  });

  it("五类子节点数组都会被遍历", () => {
    const keys = ["children", "labelChildren", "headerChildren", "headerRightChildren", "footerChildren"] as const;
    const root = comp("root", { type: "container" });
    keys.forEach((key, index) => {
      root[key] = [comp(`child-${index}`, { field: "custName" })];
    });
    const issues = collectFieldSourceIssues(page([root]), models);
    expect(issues).toHaveLength(keys.length);
    expect(issues.map(issue => issue.reason)).toEqual(keys.map(() => "unbound"));
  });

  it("循环容器自身与整棵子树的字段名豁免", () => {
    const loop = comp("loop", {
      type: "loopContainer",
      field: "loop",
      children: [comp("in-loop", { field: "f1" }), comp("nested", { type: "row", children: [comp("deep", { field: "f2" })] })]
    });
    const issues = collectFieldSourceIssues(page([loop]), models);
    expect(issues).toEqual([]);
    expect(FIELD_NAME_FREE_TYPES.has("loopContainer")).toBe(true);
  });

  it("同一页面多条问题按遍历顺序返回", () => {
    const issues = collectFieldSourceIssues(
      page([comp("c1", { field: "a" }), comp("c2", { field: "b", modelFieldId: "404" })]),
      models
    );
    expect(issues.map(issue => issue.componentId)).toEqual(["c1", "c2"]);
  });

  it("schema 为空时返回空数组", () => {
    expect(collectFieldSourceIssues(undefined, models)).toEqual([]);
    expect(collectFieldSourceIssues(page([]), models)).toEqual([]);
  });
});

describe("formatFieldSourceIssues", () => {
  it("按原因输出不同提示文案", () => {
    const text = formatFieldSourceIssues([
      { componentId: "c1", label: "客户名称", field: "custName", reason: "unbound" },
      { componentId: "c2", label: "客户年龄", field: "age", reason: "missingField" },
      { componentId: "c3", label: "备注", field: "remark", reason: "mismatch", modelFieldKey: "custRemark" }
    ]);
    expect(text).toBe(
      [
        "·「客户名称」字段名「custName」未绑定数据模型字段",
        "·「客户年龄」绑定的数据模型字段已不存在",
        "·「备注」字段名「remark」与模型字段「custRemark」不一致"
      ].join("\n")
    );
  });

  it("超过上限时追加省略条目", () => {
    const issues = Array.from({ length: 4 }, (_, index) => ({
      componentId: `c${index}`,
      label: `组件${index}`,
      field: `f${index}`,
      reason: "unbound" as const
    }));
    const lines = formatFieldSourceIssues(issues, 2).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("· 其余 2 项略");
  });
});
