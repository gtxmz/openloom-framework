/**
 * 查询方案形状匹配的单测：钉住「空值缺省按 FLAT + PAGED」「格式与加载方式双维过滤」「不匹配原因文案」，
 * 以及六个选项组件的方案形状声明（组件矩阵与后端合法组合一一对应）。
 */
import { describe, expect, it } from "vitest";
import { describePlanMismatch, normalizePlanShape, planMatchesComponent } from "../planShape";
import { formComponents } from "../../components/formComponents";

describe("normalizePlanShape", () => {
  it.each([
    [undefined, "FLAT", "PAGED"],
    [null, "FLAT", "PAGED"],
    [{}, "FLAT", "PAGED"],
    [{ optionFormat: "", optionLoadMode: "" }, "FLAT", "PAGED"],
    [{ optionFormat: "UNKNOWN", optionLoadMode: "UNKNOWN" }, "FLAT", "PAGED"],
    [{ optionFormat: "tree", optionLoadMode: "lazy" }, "TREE", "LAZY"],
    [{ optionFormat: "FLAT", optionLoadMode: "FULL" }, "FLAT", "FULL"]
  ] as const)("plan=%s -> %s + %s", (plan, format, loadMode) => {
    expect(normalizePlanShape(plan as any)).toEqual({ format, loadMode });
  });
});

describe("planMatchesComponent", () => {
  it("未声明要求时一律匹配", () => {
    expect(planMatchesComponent({ optionFormat: "TREE", optionLoadMode: "LAZY" }, undefined)).toBe(true);
    expect(planMatchesComponent(undefined, {})).toBe(true);
  });

  it("声明格式时按格式收窄", () => {
    expect(planMatchesComponent({ optionFormat: "FLAT" }, { format: "FLAT" })).toBe(true);
    expect(planMatchesComponent({ optionFormat: "TREE" }, { format: "FLAT" })).toBe(false);
    expect(planMatchesComponent({ optionFormat: "TREE" }, { format: "TREE" })).toBe(true);
  });

  it("声明加载方式时按清单收窄", () => {
    const requirement = { format: "FLAT" as const, loadModes: ["PAGED", "FULL"] as BizQueryOptionLoadMode[] };
    expect(planMatchesComponent({ optionFormat: "FLAT", optionLoadMode: "PAGED" }, requirement)).toBe(true);
    expect(planMatchesComponent({ optionFormat: "FLAT", optionLoadMode: "LAZY" }, requirement)).toBe(false);
  });

  it("加载方式空清单视为不限制", () => {
    expect(
      planMatchesComponent({ optionFormat: "TREE", optionLoadMode: "LAZY" }, { format: "TREE", loadModes: [] })
    ).toBe(true);
  });

  it("存量方案（空形状）按 FLAT + PAGED 判定", () => {
    expect(planMatchesComponent({}, { format: "FLAT", loadModes: ["PAGED"] })).toBe(true);
    expect(planMatchesComponent({}, { format: "TREE" })).toBe(false);
    expect(planMatchesComponent({}, { format: "FLAT", loadModes: ["FULL"] })).toBe(false);
  });
});

describe("describePlanMismatch", () => {
  it("格式不符给出格式原因", () => {
    expect(describePlanMismatch({ optionFormat: "FLAT" }, { format: "TREE" })).toContain("平面");
  });

  it("加载方式不符给出加载原因", () => {
    expect(describePlanMismatch({ optionFormat: "TREE", optionLoadMode: "PAGED" }, { format: "TREE", loadModes: ["LAZY"] })).toContain("关键字分页");
  });

  it("匹配时为空串", () => {
    expect(describePlanMismatch({ optionFormat: "FLAT" }, { format: "FLAT" })).toBe("");
    expect(describePlanMismatch({ optionFormat: "TREE" }, undefined)).toBe("");
  });
});

describe("选项组件的方案形状声明", () => {
  /** 取指定物料的查询方案配置项 */
  const queryPlanConfigOf = (type: string) =>
    formComponents.find(c => c.type === type)?.propConfigs?.find(c => c.name === "queryPlanId");

  it("六个选项组件的数据来源均提供「查询方案」", () => {
    for (const type of ["radio", "checkbox", "select", "transfer", "cascader", "treeSelect"]) {
      const source = formComponents.find(c => c.type === type)?.propConfigs?.find(c => c.name === "optionsDataSource");
      const values = Array.isArray(source?.options) ? source!.options.map(o => o.value) : [];
      expect(values).toContain("queryPlan");
    }
  });

  it.each([
    ["radio", "FLAT", ["FULL"]],
    ["checkbox", "FLAT", ["FULL"]],
    ["select", "FLAT", ["PAGED", "FULL"]],
    ["transfer", "FLAT", ["FULL"]],
    ["cascader", "TREE", ["FULL", "LAZY"]],
    ["treeSelect", "TREE", ["FULL", "LAZY"]]
  ])("%s 声明 %s + %s", (type, format, loadModes) => {
    const config = queryPlanConfigOf(type);
    expect(config?.queryPlanScene).toBe("LOOKUP");
    expect(config?.queryPlanFormat).toBe(format);
    expect(config?.queryPlanLoadModes).toEqual(loadModes);
  });
});
