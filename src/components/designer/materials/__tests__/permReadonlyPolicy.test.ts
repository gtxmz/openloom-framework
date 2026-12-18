/**
 * 只读折算策略单测：字段权限 READONLY 换到 readonly 通道后，
 * 渲染入口必须保证「能按只读语义渲染的保留 readonly，其余折回 disabled」。
 */
import { describe, expect, it } from "vitest";
import {
  applyLockedPlaceholder,
  resolveReadonly,
  shouldSkinFieldDisabled,
  supportsNativeReadonly
} from "@/components/designer/materials/permReadonlyPolicy";
import { setCustomRespondsTo } from "@/components/designer/extension/customRuntimeStates";
import type { ComponentSchema } from "@/components/designer/types";

function makeSchema(overrides: Partial<ComponentSchema> = {}): ComponentSchema {
  return {
    id: "field-1",
    type: "input",
    label: "姓名",
    field: "name",
    input: true,
    props: { placeholder: "请输入姓名" },
    children: [],
    ...overrides
  } as ComponentSchema;
}

describe("resolveReadonly", () => {
  it("非表单字段不参与折算", () => {
    const result = resolveReadonly("text", "pc", false, false, { readonly: true, disabled: false });
    expect(result.intent).toBe(false);
    expect(result.skin).toBe(false);
    expect(result.props).toMatchObject({ readonly: true, disabled: false });
  });

  it("容器（有 children）不折算、不挂皮肤，readonly 交给单元格", () => {
    const props = { readonly: true, disabled: false };
    const result = resolveReadonly("dynamicRows", "pc", true, true, props);
    expect(result.intent).toBe(false);
    expect(result.skin).toBe(false);
    expect(result.props).toBe(props);
  });

  it("真禁用优先于只读：不折算也不挂皮肤", () => {
    const props = { readonly: true, disabled: true };
    const result = resolveReadonly("input", "pc", true, false, props);
    expect(result.intent).toBe(false);
    expect(result.skin).toBe(false);
    expect(result.props).toBe(props);
  });

  it("PC 原生只读类型保留 readonly 并挂皮肤", () => {
    const result = resolveReadonly("input", "pc", true, false, { readonly: true, disabled: false });
    expect(result.intent).toBe(true);
    expect(result.skin).toBe(true);
    expect(result.props).toMatchObject({ readonly: true, disabled: false });
  });

  it("PC 不支持原生只读的类型折回 disabled 并删除 readonly", () => {
    const result = resolveReadonly("select", "pc", true, false, { readonly: true, disabled: false, placeholder: "请选择" });
    expect(result.intent).toBe(true);
    expect(result.skin).toBe(true);
    expect(result.props).toMatchObject({ disabled: true, placeholder: "请选择" });
    expect(result.props?.readonly).toBeUndefined();
  });

  it("移动端只读由物料自行绑定皮肤：保留 readonly 但不挂 class", () => {
    const result = resolveReadonly("select", "mobile", true, false, { readonly: true, disabled: false });
    expect(result.intent).toBe(true);
    expect(result.skin).toBe(false);
    expect(result.props).toMatchObject({ readonly: true, disabled: false });
  });

  it("移动端无原生只读能力的物料同样保留 readonly（物料内部拆分禁用内核）", () => {
    const result = resolveReadonly("switch", "mobile", true, false, { readonly: true, disabled: false });
    expect(result.intent).toBe(true);
    expect(result.skin).toBe(false);
    expect(result.props).toMatchObject({ readonly: true, disabled: false });
  });
});

describe("supportsNativeReadonly", () => {
  it("内置清单按设备区分", () => {
    expect(supportsNativeReadonly("input", "pc")).toBe(true);
    expect(supportsNativeReadonly("select", "pc")).toBe(false);
    expect(supportsNativeReadonly("select", "mobile")).toBe(true);
    expect(supportsNativeReadonly("switch", "mobile")).toBe(true);
    expect(supportsNativeReadonly("switch", "pc")).toBe(false);
  });

  it("代码块双端保留 readonly 通道（只读不灰化）", () => {
    expect(supportsNativeReadonly("codeBlock", "pc")).toBe(true);
    expect(supportsNativeReadonly("codeBlock", "mobile")).toBe(true);
    const result = resolveReadonly("codeBlock", "pc", true, false, { readonly: true, disabled: false });
    expect(result.intent).toBe(true);
    expect(result.props).toMatchObject({ readonly: true, disabled: false });
  });

  it("自定义组件按 respondsTo 声明判定", () => {
    setCustomRespondsTo("x-ro-demo", ["disabled", "readonly"]);
    setCustomRespondsTo("x-wo-demo", ["disabled"]);
    expect(supportsNativeReadonly("x-ro-demo", "pc")).toBe(true);
    expect(supportsNativeReadonly("x-wo-demo", "pc")).toBe(false);
  });

  it("自定义组件未声明时折回禁用", () => {
    const result = resolveReadonly("x-unknown-demo", "pc", true, false, { readonly: true, disabled: false });
    expect(result.skin).toBe(true);
    expect(result.props).toMatchObject({ disabled: true });
    expect(result.props?.readonly).toBeUndefined();
  });
});

describe("applyLockedPlaceholder", () => {
  it("禁用态清空占位提示", () => {
    const schema = makeSchema({ props: { placeholder: "请输入姓名", disabled: true } });
    expect(applyLockedPlaceholder(schema, false).props?.placeholder).toBe("");
  });

  it("只读态清空占位提示", () => {
    const schema = makeSchema({ props: { placeholder: "请输入姓名", readonly: true } });
    expect(applyLockedPlaceholder(schema, false).props?.placeholder).toBe("");
  });

  it("表单级禁用同样清空占位提示", () => {
    const schema = makeSchema();
    expect(applyLockedPlaceholder(schema, true).props?.placeholder).toBe("");
  });

  it("未锁定保留原 schema 与占位", () => {
    const schema = makeSchema();
    const result = applyLockedPlaceholder(schema, false);
    expect(result).toBe(schema);
    expect(result.props?.placeholder).toBe("请输入姓名");
  });

  it("非表单字段不处理", () => {
    const schema = makeSchema({ input: false, props: { placeholder: "展示文案", disabled: true } });
    expect(applyLockedPlaceholder(schema, false)).toBe(schema);
  });

  it("容器不处理，空态交给容器自身", () => {
    const schema = makeSchema({
      type: "dynamicRows",
      props: { disabled: true },
      children: [{ id: "cell-1", type: "input" } as unknown as ComponentSchema]
    });
    expect(applyLockedPlaceholder(schema, false)).toBe(schema);
  });

  it("已为空串时不重复创建 schema", () => {
    const schema = makeSchema({ props: { placeholder: "", disabled: true } });
    expect(applyLockedPlaceholder(schema, false)).toBe(schema);
  });
});

describe("shouldSkinFieldDisabled", () => {
  it("显式禁用挂禁用皮肤", () => {
    const schema = makeSchema({ props: { disabled: true } });
    expect(shouldSkinFieldDisabled(schema, false)).toBe(true);
  });

  it("表单级禁用挂禁用皮肤", () => {
    expect(shouldSkinFieldDisabled(makeSchema(), true)).toBe(true);
  });

  it("只读不挂：标签保持正常色", () => {
    const schema = makeSchema({ props: { readonly: true } });
    expect(shouldSkinFieldDisabled(schema, false)).toBe(false);
  });

  it("非表单字段不挂", () => {
    const schema = makeSchema({ input: false, props: { disabled: true } });
    expect(shouldSkinFieldDisabled(schema, false)).toBe(false);
  });
});
