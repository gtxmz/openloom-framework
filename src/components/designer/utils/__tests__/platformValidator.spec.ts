/**
 * 平台兼容性校验工具的单测。
 *
 * 关键约束：设计器新建组件时写入的预置属性不能误报；用户/其他平台的真实配置不能漏报。
 */
import { describe, expect, it } from "vitest";
import "../../components";
import { componentRegistry } from "../../components/registry";
import type { ComponentSchema, DesignerPlatform, PageSchema } from "../../types";
import { validateSchemaPlatform } from "../platformValidator";
import { collectChildArrays } from "../componentSlots";

/** 构造单组件页面 */
function page(components: Array<Record<string, any>>): PageSchema {
  return { components } as unknown as PageSchema;
}

/** 取变体实际对应的设计器平台列表（"all" 变体按 pc/mobile 分别校验） */
function platformsOf(platform: string[] | undefined): DesignerPlatform[] {
  const p = platform ?? ["pc"];
  const list: DesignerPlatform[] = [];
  if (p.includes("pc")) list.push("pc");
  if (p.includes("mobile")) list.push("mobile");
  return list.length ? list : ["all"];
}

/** 深拷贝 */
function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** 递归查找第一个满足条件的节点 */
function findNode(components: ComponentSchema[], predicate: (comp: ComponentSchema) => boolean): ComponentSchema | undefined {
  for (const comp of components) {
    if (predicate(comp)) return comp;
    for (const { children } of collectChildArrays(comp)) {
      const found = findNode(children, predicate);
      if (found) return found;
    }
  }
  return undefined;
}

describe("预置属性不误报", () => {
  it("每个组件变体按自身支持的平台新建后，导入校验为 0 条", () => {
    const failures: string[] = [];
    for (const config of componentRegistry.getAll()) {
      for (const platform of platformsOf(config.platform as string[] | undefined)) {
        const schema = { ...deepClone(config.defaultSchema), id: `probe-${config.type}` };
        const errors = validateSchemaPlatform(page([schema as Record<string, any>]), platform);
        if (errors.length) {
          failures.push(`${config.type}@${platform}: ${errors.map(e => e.message).join(" | ")}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("新建的输入框（含另一平台预置属性）在移动端导入通过", () => {
    const input = componentRegistry.findVariant("input", "mobile");
    expect(input).toBeTruthy();
    const schema = { ...deepClone(input!.defaultSchema), id: "input-1" } as Record<string, any>;
    expect(validateSchemaPlatform(page([schema]), "mobile")).toEqual([]);
  });

  it("预置工具栏按钮的移动端表格在移动端导入通过", () => {
    const bizTable = componentRegistry.findVariant("bizTable", "mobile");
    expect(bizTable).toBeTruthy();
    const schema = { ...deepClone(bizTable!.defaultSchema), id: "bizTable-1" } as Record<string, any>;
    expect(validateSchemaPlatform(page([schema]), "mobile")).toEqual([]);
  });
});

describe("真实配置仍拦截", () => {
  it("PC 专属组件导入移动端报错", () => {
    const errors = validateSchemaPlatform(page([{ id: "t1", type: "proTable", props: {} }]), "mobile");
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("不支持当前平台");
  });

  it("PC 专属属性被配置非空值后导入移动端报错", () => {
    const errors = validateSchemaPlatform(
      page([{ id: "i1", type: "input", props: { prefixIcon: "ep:home" } }]),
      "mobile"
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].propName).toBe("prefixIcon");
  });

  it("PC 专属列表属性配置了实际规则后导入移动端报错", () => {
    const errors = validateSchemaPlatform(
      page([{ id: "i1", type: "input", props: { customRules: [{ ruleType: "pattern", pattern: "^1$", message: "格式不正确" }] } }]),
      "mobile"
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].propName).toBe("customRules");
  });

  it("移动端专属属性被配置后导入 PC 端报错", () => {
    const errors = validateSchemaPlatform(
      page([{ id: "c1", type: "checkbox", props: { checkedColor: "#ff0000" } }]),
      "pc"
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].propName).toBe("checkedColor");
  });

  it("预置子组件被改出预置范围后仍报错", () => {
    const flowCenter = componentRegistry.findVariant("flowCenter", "mobile");
    expect(flowCenter).toBeTruthy();
    const schema = { ...deepClone(flowCenter!.defaultSchema), id: "flowCenter-1" } as ComponentSchema;
    const text = findNode([schema], comp => comp.type === "elText");
    expect(text).toBeTruthy();
    text!.props!.content = "改过的标题";
    const errors = validateSchemaPlatform(page([schema as unknown as Record<string, any>]), "mobile");
    expect(errors.some(e => e.componentId === text!.id)).toBe(true);
  });

  it("未知组件导入报错", () => {
    const errors = validateSchemaPlatform(page([{ id: "x1", type: "not-exists", props: {} }]), "mobile");
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("未知组件");
  });
});
