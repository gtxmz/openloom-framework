/**
 * 数据字典形态筛选的单测。
 *
 * 覆盖 dictShapeMatches 匹配规则、六个字典组件的 dictShape 声明、
 * treeSelect 双平台与 categorySelect 独立物料注册。
 */
import { describe, expect, it } from "vitest";
import { dictShapeMatches } from "../dictShape";
import { formComponents } from "../../components/formComponents";
import { mobileComponents } from "../../components/mobileComponents";
import { rendererMap } from "../../materials/rendererMap";
import { mobileRendererMap } from "../../materials/mobileRendererMap";

/** 取指定物料的 dictId 配置项形态声明 */
function dictShapeOf(type: string) {
  const config = formComponents.find(c => c.type === type);
  return config?.propConfigs?.find(c => c.name === "dictId")?.dictShape;
}

describe("dictShapeMatches", () => {
  it.each([
    [undefined, true, true],
    [undefined, false, true],
    [undefined, undefined, true],
    ["tree", true, true],
    ["tree", false, false],
    ["tree", undefined, false],
    ["flat", false, true],
    ["flat", true, false],
    ["flat", undefined, true]
  ] as const)("shape=%s isTree=%s -> %s", (shape, isTree, expected) => {
    expect(dictShapeMatches(shape, isTree)).toBe(expected);
  });
});

describe("组件字典形态声明", () => {
  it("平面消费组件声明 flat", () => {
    expect(dictShapeOf("radio")).toBe("flat");
    expect(dictShapeOf("checkbox")).toBe("flat");
    expect(dictShapeOf("select")).toBe("flat");
    expect(dictShapeOf("transfer")).toBe("flat");
  });

  it("树形消费组件声明 tree", () => {
    expect(dictShapeOf("cascader")).toBe("tree");
    expect(dictShapeOf("treeSelect")).toBe("tree");
  });
});

describe("treeSelect 双平台", () => {
  const treeSelect = formComponents.find(c => c.type === "treeSelect")!;

  it("物料平台为 pc + mobile", () => {
    expect(treeSelect.platform).toEqual(["pc", "mobile"]);
  });

  it("PC 专属属性标注 platform: pc，移动端弹层标题标注 platform: mobile", () => {
    const pcOnly = ["multiple", "checkStrictly", "showCheckbox", "filterable", "renderAfterExpand", "defaultExpandAll"];
    for (const name of pcOnly) {
      expect(treeSelect.propConfigs?.find(c => c.name === name)?.platform).toEqual(["pc"]);
    }
    expect(treeSelect.propConfigs?.find(c => c.name === "title")?.platform).toEqual(["mobile"]);
  });
});

describe("categorySelect 独立物料", () => {
  it("仅在移动端物料中注册，且不再占用 treeSelect 类型", () => {
    const category = mobileComponents.find(c => c.type === "categorySelect");
    expect(category).toBeTruthy();
    expect(category!.platform).toEqual(["mobile"]);
    expect(category!.defaultSchema?.type).toBe("categorySelect");
    expect(mobileComponents.some(c => c.type === "treeSelect")).toBe(false);
    expect(formComponents.some(c => c.type === "categorySelect")).toBe(false);
  });

  it("PC 与移动端渲染器映射均收录 categorySelect", () => {
    expect("categorySelect" in rendererMap).toBe(true);
    expect("categorySelect" in mobileRendererMap).toBe(true);
  });
});
