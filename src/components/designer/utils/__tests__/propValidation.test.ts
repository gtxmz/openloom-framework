/**
 * 组件属性校验工具的单测。
 *
 * 覆盖判空口径、默认值回退、平台与 show 条件过滤、嵌套槽位遍历、
 * 两选一校验去重与提示文案格式化。
 */
import { describe, expect, it } from "vitest";
import "../../components";
import { componentRegistry } from "../../components/registry";
import type { ComponentConfigModel, ComponentSchema, DesignerPlatform, PageSchema } from "../../types";
import {
  collectPropValidationIssues,
  formatPropValidationIssues,
  requireNonEmpty,
  resolveEffectiveProps
} from "../propValidation";

/** 构造组件 */
function comp(id: string, type: string, props: Record<string, any> = {}): ComponentSchema {
  return { id, type, props } as unknown as ComponentSchema;
}

/** 构造页面 schema */
function page(components: ComponentSchema[]): PageSchema {
  return { components } as unknown as PageSchema;
}

describe("requireNonEmpty", () => {
  const validate = requireNonEmpty("必填");

  it("空白串、纯空格、空数组、null/undefined 判为未填", () => {
    expect(validate("")).toBe("必填");
    expect(validate("   ")).toBe("必填");
    expect(validate([])).toBe("必填");
    expect(validate(null)).toBe("必填");
    expect(validate(undefined)).toBe("必填");
  });

  it("0、false、非空字符串判为已填", () => {
    expect(validate(0)).toBeNull();
    expect(validate(false)).toBeNull();
    expect(validate("x")).toBeNull();
    expect(validate([1])).toBeNull();
  });
});

describe("resolveEffectiveProps", () => {
  it("未设置的属性回退 defaultValue，已设置的保持原值", () => {
    const props = resolveEffectiveProps({ id: "c1", type: "input", props: { a: "" } } as unknown as ComponentSchema, [
      { name: "a", defaultValue: "默认" },
      { name: "b", defaultValue: "默认" }
    ]);
    expect(props).toEqual({ a: "", b: "默认" });
  });
});

describe("collectPropValidationIssues", () => {
  it("选项组件静态数据有默认选项时通过", () => {
    expect(collectPropValidationIssues(page([comp("c1", "select")]), "pc")).toEqual([]);
  });

  it("数据来源为接口但未选接口时报错", () => {
    const issues = collectPropValidationIssues(page([comp("c1", "select", { optionsDataSource: "api" })]), "pc");
    expect(issues).toEqual([
      {
        componentId: "c1",
        componentLabel: "选择框",
        componentType: "select",
        propName: "optionsApiId",
        propLabel: "接口选择",
        message: "请选择接口"
      }
    ]);
  });

  it("数据来源为静态时隐藏的字典属性不参与校验", () => {
    const issues = collectPropValidationIssues(page([comp("c1", "select", { optionsDataSource: "static" })]), "pc");
    expect(issues).toEqual([]);
  });

  it("图片地址为空时报错", () => {
    const issues = collectPropValidationIssues(page([comp("c1", "image", { src: "" })]), "pc");
    expect(issues.map(i => i.propName)).toEqual(["src"]);
  });

  it("链接的路由与外部链接都为空时只报一条", () => {
    const issues = collectPropValidationIssues(page([comp("c1", "link", { route: "", href: "" })]), "pc");
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toBe("请配置路由路径或外部链接");
  });

  it("链接填了路由路径时不报错", () => {
    const issues = collectPropValidationIssues(page([comp("c1", "link", { route: "/home", href: "" })]), "pc");
    expect(issues).toEqual([]);
  });

  it("表格开启行选择后行唯一标识不能为空", () => {
    const base = { columnsCode: "return []", selectionMode: "multiple" };
    expect(collectPropValidationIssues(page([comp("c1", "proTable", { ...base })]), "pc")).toEqual([]);
    const issues = collectPropValidationIssues(page([comp("c1", "proTable", { ...base, rowKey: " " })]), "pc");
    expect(issues.map(i => i.propName)).toEqual(["rowKey"]);
  });

  it("表格未开启行选择时行唯一标识允许为空", () => {
    const issues = collectPropValidationIssues(
      page([comp("c1", "proTable", { columnsCode: "return []", selectionMode: "none", rowKey: "" })]),
      "pc"
    );
    expect(issues).toEqual([]);
  });

  it("图表切到接口模式但未选接口时按数据源逐项报错", () => {
    const issues = collectPropValidationIssues(
      page([comp("c1", "candlestickChart", { seriesDataSource: "api", xAxisDataSource: "api" })]),
      "pc"
    );
    expect(issues.map(i => i.propName).sort()).toEqual(["seriesDataApiId", "xAxisDataApiId"]);
  });

  it("图表静态数据有默认值时通过", () => {
    expect(collectPropValidationIssues(page([comp("c1", "lineChart")]), "pc")).toEqual([]);
  });

  it("嵌套槽位内的组件同样被校验", () => {
    const inner = comp("c2", "image", { src: "" });
    const outer = { id: "c1", type: "form", props: {}, children: [inner] } as unknown as ComponentSchema;
    const issues = collectPropValidationIssues(page([outer]), "pc");
    expect(issues.map(i => i.componentId)).toEqual(["c2"]);
  });

  it("未知组件类型跳过而不抛错", () => {
    expect(collectPropValidationIssues(page([comp("c1", "notExists")]), "pc")).toEqual([]);
  });

  it("平台限定属性在不匹配的设计器平台下不校验", () => {
    componentRegistry.register({
      type: "testPlatformOnly",
      label: "平台限定测试",
      groupName: "测试",
      icon: "ep:star",
      platform: ["pc", "mobile"],
      propConfigs: [
        {
          name: "onlyPc",
          label: "PC 专用",
          type: "input",
          defaultValue: "",
          platform: ["pc"],
          validate: requireNonEmpty("PC 专用必填")
        }
      ]
    } as unknown as ComponentConfigModel);

    expect(collectPropValidationIssues(page([comp("c1", "testPlatformOnly")]), "pc")).toHaveLength(1);
    expect(collectPropValidationIssues(page([comp("c1", "testPlatformOnly")]), "mobile")).toEqual([]);
  });

  it("双平台设计器忽略仅单平台可见的属性", () => {
    const platform: DesignerPlatform = "all";
    expect(collectPropValidationIssues(page([comp("c1", "testPlatformOnly")]), platform)).toEqual([]);
  });
});

describe("formatPropValidationIssues", () => {
  it("最多列出指定条数并汇总剩余数量", () => {
    const issues = Array.from({ length: 7 }, (_, i) => ({
      componentId: `c${i}`,
      componentLabel: `组件${i}`,
      componentType: "select",
      propName: "p",
      propLabel: "属性",
      message: "请选择接口"
    }));
    const text = formatPropValidationIssues(issues);
    expect(text.split("\n")).toHaveLength(6);
    expect(text).toContain("· 其余 2 项略");
  });
});
