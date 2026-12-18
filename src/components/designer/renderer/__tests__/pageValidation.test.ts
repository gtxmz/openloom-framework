import { describe, expect, it } from "vitest";
import type { ComponentSchema } from "../../types";
import {
  collectMissingRequired,
  collectMissingRequiredFields,
  composePageErrors,
  createRequiredRule,
  isEmptyFormValue,
  normalizeValidateError,
  pickInvalidMessages
} from "../pageValidation";

describe("isEmptyFormValue", () => {
  it("null/undefined/空白串/空数组视为未填", () => {
    expect(isEmptyFormValue(null)).toBe(true);
    expect(isEmptyFormValue(undefined)).toBe(true);
    expect(isEmptyFormValue("")).toBe(true);
    expect(isEmptyFormValue("   ")).toBe(true);
    expect(isEmptyFormValue([])).toBe(true);
  });

  it("0 与 false 是合法值", () => {
    expect(isEmptyFormValue(0)).toBe(false);
    expect(isEmptyFormValue(false)).toBe(false);
    expect(isEmptyFormValue("0")).toBe(false);
    expect(isEmptyFormValue([1])).toBe(false);
  });
});

describe("normalizeValidateError", () => {
  it("字符串与 Error 直接取消息", () => {
    expect(normalizeValidateError("请填写名称")).toBe("请填写名称");
    expect(normalizeValidateError(new Error("校验失败"))).toBe("校验失败");
  });

  it("Element Plus invalidFields 对象逐字段提取消息", () => {
    const invalidFields = {
      name: [{ message: "请填写名称", field: "name" }],
      amount: [{ message: "请填写金额", field: "amount" }]
    };
    expect(normalizeValidateError(invalidFields)).toBe("请填写名称；请填写金额");
  });

  it("字符串数组拼接，空值忽略", () => {
    expect(normalizeValidateError(["第一项", "", "第二项"])).toBe("第一项；第二项");
  });
});

describe("composePageErrors", () => {
  it("去空、去重后以分号连接", () => {
    expect(composePageErrors(["基本信息：请填写名称", "  ", "基本信息：请填写名称", "明细表：第 1 行不能为空"])).toBe(
      "基本信息：请填写名称；明细表：第 1 行不能为空"
    );
  });

  it("无内容返回空串", () => {
    expect(composePageErrors([null, undefined, ""])).toBe("");
  });
});

describe("collectMissingRequired", () => {
  const requiredField = (field: string, label: string): ComponentSchema =>
    ({ id: field, type: "input", field, input: true, label, props: { required: true } }) as ComponentSchema;

  it("收集空白必填字段，跳过隐藏字段", () => {
    const components: ComponentSchema[] = [
      requiredField("name", "名称"),
      { ...requiredField("code", "编码"), hidden: true },
      { ...requiredField("amount", "金额"), props: { required: true } }
    ];
    const missing: string[] = [];
    collectMissingRequired(components, { name: "  ", amount: 0 }, missing);
    expect(missing).toEqual(["名称"]);
  });

  it("容器子组件继续遍历，明细容器不递归（值在行数组里）", () => {
    const components: ComponentSchema[] = [
      {
        id: "form",
        type: "form",
        label: "基本信息",
        children: [requiredField("name", "名称")]
      },
      {
        id: "rows",
        type: "dynamicRows",
        field: "items",
        label: "明细",
        children: [requiredField("price", "单价")]
      }
    ];
    const missing: string[] = [];
    collectMissingRequired(components, {}, missing);
    expect(missing).toEqual(["名称"]);
  });

  it("含字段名版本：用于提交提示过滤与滚动定位", () => {
    const components: ComponentSchema[] = [
      requiredField("repairPhoto", "维修后照片"),
      { id: "form", type: "form", label: "基本信息", children: [requiredField("owner", "负责人")] }
    ];
    expect(collectMissingRequiredFields(components, { repairPhoto: ["file-1"], owner: "" })).toEqual([
      { field: "owner", label: "负责人" }
    ]);
  });
});

describe("createRequiredRule", () => {
  /** 执行规则 validator，返回失败文案 */
  function messageOf(rule: Record<string, any>, value: unknown): string | undefined {
    let error: Error | undefined;
    rule.validator(rule, value, (e?: Error) => {
      error = e;
    });
    return error?.message;
  }

  it("与整页必填同口径：空白串/空数组为空，数组/0/false 合法", () => {
    const rule = createRequiredRule("请填写名称");
    expect(rule.required).toBe(true);
    expect(rule.whitespace).toBeUndefined();
    expect(messageOf(rule, "")).toBe("请填写名称");
    expect(messageOf(rule, "  ")).toBe("请填写名称");
    expect(messageOf(rule, [])).toBe("请填写名称");
    expect(messageOf(rule, null)).toBe("请填写名称");
    expect(messageOf(rule, undefined)).toBe("请填写名称");
    expect(messageOf(rule, ["file-1"])).toBeUndefined();
    expect(messageOf(rule, 0)).toBeUndefined();
    expect(messageOf(rule, false)).toBeUndefined();
  });

  it("可选触发时机透传给规则", () => {
    expect(createRequiredRule("请填写名称", ["blur", "change"]).trigger).toEqual(["blur", "change"]);
    expect(createRequiredRule("请填写名称").trigger).toBeUndefined();
  });
});

describe("pickInvalidMessages", () => {
  it("按字段名剔除必填类消息，保留格式/自定义规则错误", () => {
    const invalidFields = {
      name: [{ message: "请输入图片上传", field: "name" }],
      amount: [{ message: "金额格式不正确", field: "amount" }]
    };
    expect(pickInvalidMessages(invalidFields, new Set(["name", "repairPhoto"]))).toBe("金额格式不正确");
  });

  it("全部命中剔除字段时返回空串（提示只留汇总）", () => {
    const invalidFields = {
      repairPhoto: [{ message: "请输入图片上传", field: "repairPhoto" }],
      owner: "不能为空"
    };
    expect(pickInvalidMessages(invalidFields, new Set(["repairPhoto", "owner"]))).toBe("");
  });

  it("非字段键值形态（Error/数组/字符串）原样归一", () => {
    expect(pickInvalidMessages(new Error("校验失败"), new Set())).toBe("校验失败");
    expect(pickInvalidMessages(["第一项", "第二项"], new Set())).toBe("第一项；第二项");
    expect(pickInvalidMessages("校验失败", new Set())).toBe("校验失败");
  });
});
