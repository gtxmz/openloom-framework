/**
 * 代码块物料注册口径单测：必须作为表单物料（input + field）注册，
 * 绑定类型收敛到文本，且双端均有渲染器、不残留在移动端 PC 白名单。
 */
import { describe, expect, it } from "vitest";
import { formComponents } from "../formComponents";
import { displayComponents } from "../displayComponents";
import { COMPONENT_MODEL_TYPE_MAP } from "../../types/modelTypeMapping";
import { rendererMap } from "../../materials/rendererMap";
import { mobileRendererMap } from "../../materials/mobileRendererMap";
import { MOBILE_SAFE_PC_RENDERER_FILES } from "../../materials/mobileSafePcRenderers";

const codeBlock = formComponents.find(component => component.type === "codeBlock");

describe("codeBlock 物料", () => {
  it("注册在表单组件分组并声明表单字段", () => {
    expect(codeBlock).toBeTruthy();
    expect(codeBlock!.groupName).toBe("表单组件");
    expect(codeBlock!.defaultSchema.input).toBe(true);
    expect(codeBlock!.defaultSchema.field).toBe("codeBlock");
    expect(codeBlock!.platform).toEqual(["pc", "mobile"]);
  });

  it("不再提供 content / editable 自造语义", () => {
    const names = (codeBlock!.propConfigs ?? []).map(config => config.name);
    expect(names).not.toContain("content");
    expect(names).not.toContain("editable");
  });

  it("展示组件分组不再包含 codeBlock", () => {
    expect(displayComponents.find(component => component.type === "codeBlock")).toBeUndefined();
  });

  it("模型绑定类型收敛为长文本与文本", () => {
    expect(COMPONENT_MODEL_TYPE_MAP.codeBlock?.types).toEqual(["LONG_TEXT", "TEXT"]);
  });

  it("双端各有独立渲染器，且不在移动端 PC 渲染器白名单中", () => {
    expect((rendererMap as Record<string, unknown>).codeBlock).toBeTruthy();
    expect((mobileRendererMap as Record<string, unknown>).codeBlock).toBeTruthy();
    expect(MOBILE_SAFE_PC_RENDERER_FILES).not.toHaveProperty("codeBlock");
  });

  it("只读开关来自通用属性，双端生效且不重复声明", () => {
    const readonlyConfigs = (codeBlock!.propConfigs ?? []).filter(config => config.name === "readonly");
    expect(readonlyConfigs).toHaveLength(1);
    // 未限制平台 = PC 与移动端属性面板都会显示
    expect(readonlyConfigs[0].platform).toBeUndefined();
  });
});
