/**
 * 通用属性「只读」口径单测：复用通用属性组的表单物料，
 * 双端属性面板都必须有且只有一条只读开关——不重复声明，也不限制平台。
 */
import { describe, expect, it } from "vitest";
import { formComponents } from "../formComponents";
import { mobileComponents } from "../mobileComponents";

/** 以「表单字段 + 含 labelWidth 通用项」识别复用通用属性组的表单物料 */
const usesCommonPropConfigs = formComponents.filter(
  component =>
    component.defaultSchema.input === true &&
    (component.propConfigs ?? []).some(config => config.name === "labelWidth")
);

describe("通用属性「只读」", () => {
  it("存在复用通用属性组的表单物料", () => {
    expect(usesCommonPropConfigs.length).toBeGreaterThan(0);
  });

  for (const component of usesCommonPropConfigs) {
    it(`${component.type} 恰有一条覆盖双端的只读项`, () => {
      const readonlyConfigs = (component.propConfigs ?? []).filter(config => config.name === "readonly");
      expect(readonlyConfigs).toHaveLength(1);
      expect(readonlyConfigs[0].platform).toBeUndefined();
    });
  }
});

/** 移动端专属表单字段：属性面板只面向移动端，仍须提供只读开关 */
const mobileFormFields = mobileComponents.filter(
  component => component.groupName === "表单组件" && component.defaultSchema.input === true
);

describe("移动端专属表单物料「只读」", () => {
  it("存在移动端专属表单字段", () => {
    expect(mobileFormFields.length).toBeGreaterThan(0);
  });

  for (const component of mobileFormFields) {
    it(`${component.type} 恰有一条只读项`, () => {
      const readonlyConfigs = (component.propConfigs ?? []).filter(config => config.name === "readonly");
      expect(readonlyConfigs).toHaveLength(1);
    });
  }
});
