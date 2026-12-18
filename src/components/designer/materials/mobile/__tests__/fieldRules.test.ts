/**
 * 移动端必填属性回归测试。
 *
 * Vant 的必填星号只由 van-field 的 required prop 驱动（rules 不产生星号），
 * 渲染器漏绑 required 时设计/预览/运行三态都没有星号，类型检查也无感知，
 * 因此用源码扫描把「物料里暴露了必填开关的组件都绑定了必填属性」钉死。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildRequiredAttrs, buildRequiredRules, isRequired } from "../fieldRules";
import { buildVanFormBindProps } from "../formContext";

function readSource(file: string): string {
  return readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), "utf8");
}

/** 执行必填规则的 validator，返回失败文案（通过返回 undefined） */
function customMessage(rule: Record<string, any>, value: unknown): string | undefined {
  let error: Error | undefined;
  rule.validator(rule, value, (e?: Error) => {
    error = e;
  });
  return error?.message;
}

/** 物料层暴露「是否必填」的组件类型 → 实际绑定 van-field 必填属性的渲染器文件 */
const REQUIRED_RENDERERS: Record<string, string> = {
  input: "InputRenderer.vue",
  textarea: "TextareaRenderer.vue",
  inputNumber: "InputNumberRenderer.vue",
  radio: "RadioRenderer.vue",
  checkbox: "CheckboxRenderer.vue",
  select: "SelectRenderer.vue",
  cascader: "CascaderRenderer.vue",
  datePicker: "DatePickerRenderer.vue",
  timePicker: "TimePickerRenderer.vue",
  treeSelect: "TreeSelectRenderer.vue",
  slider: "SliderRenderer.vue",
  switch: "SwitchRenderer.vue",
  rate: "RateRenderer.vue",
  upload: "UploadRenderer.vue",
  imageUpload: "ImageUploadRenderer.vue",
  signature: "SignatureRenderer.vue",
  colorPicker: "ColorPickerRenderer.vue",
  transfer: "TransferRenderer.vue",
  selectUser: "SelectUserRenderer.vue",
  selectDept: "SimpleTreeField.vue",
  selectPost: "SimpleTreeField.vue",
  remoteSelect: "RemoteSelectRenderer.vue"
};

/** 自绘标签（不使用 van-field）的组件：星号由渲染器自己绘制 */
const SELF_DRAWN_LABEL_RENDERERS: Record<string, string> = {
  inputOtp: "InputOtpRenderer.vue",
  richText: "RichTextRenderer.vue"
};

describe("移动端必填属性", () => {
  it("isRequired 只认 props.required", () => {
    expect(isRequired({ props: { required: true } } as any)).toBe(true);
    expect(isRequired({ props: { required: false } } as any)).toBe(false);
    expect(isRequired({ props: {} } as any)).toBe(false);
    expect(isRequired({} as any)).toBe(false);
  });

  it("必填生成行内规则：文案优先取校验信息，否则「请输入+标签」", () => {
    const defaultRules = buildRequiredRules({ label: "姓名", props: { required: true } } as any)!;
    expect(defaultRules).toHaveLength(1);
    expect(defaultRules[0].required).toBe(true);
    expect(customMessage(defaultRules[0], "")).toBe("请输入姓名");
    const customRules = buildRequiredRules({
      label: "姓名",
      props: { required: true, validationMessage: "姓名不能为空" }
    } as any)!;
    expect(customMessage(customRules[0], "  ")).toBe("姓名不能为空");
    expect(buildRequiredRules({ label: "姓名", props: {} } as any)).toBeUndefined();
  });

  it("必填规则走 validator 判空：数组/0/false 不算空，空白串算空", () => {
    const rule = buildRequiredRules({ label: "图片上传", props: { required: true } } as any)![0];
    // whitespace 会让 async-validator 改走 string 校验器，数组/数字/布尔非空也会误报
    expect(rule.whitespace).toBeUndefined();
    expect(customMessage(rule, "")).toBe("请输入图片上传");
    expect(customMessage(rule, "   ")).toBe("请输入图片上传");
    expect(customMessage(rule, [])).toBe("请输入图片上传");
    expect(customMessage(rule, null)).toBe("请输入图片上传");
    expect(customMessage(rule, ["file-id"])).toBeUndefined();
    expect(customMessage(rule, 0)).toBeUndefined();
    expect(customMessage(rule, false)).toBeUndefined();
  });

  it("恒有值组件（开关/评分/滑块）只出星号不出规则", () => {
    expect(buildRequiredAttrs({ label: "开关", props: { required: true } } as any)).toEqual({ required: true });
  });

  it("点击类字段的规则统一挂 onChange 触发，避免打开弹层失焦即报错", () => {
    const attrs = buildRequiredAttrs({ label: "日期", props: { required: true } } as any, {
      rules: true,
      trigger: "onChange"
    });
    expect(attrs.required).toBe(true);
    expect(attrs.rules).toHaveLength(1);
    expect(attrs.rules[0].required).toBe(true);
    expect(attrs.rules[0].trigger).toBe("onChange");
    expect(customMessage(attrs.rules[0], "")).toBe("请输入日期");
    expect(customMessage(attrs.rules[0], "2026-01-01")).toBeUndefined();
  });

  it("支持必填的渲染器都绑定了 requiredAttrs", () => {
    for (const [type, file] of Object.entries(REQUIRED_RENDERERS)) {
      expect(readSource(file), `${type} 的渲染器 ${file} 未绑定 van-field 必填属性`).toContain("requiredAttrs");
    }
  });

  it("自绘标签的渲染器仍保留自己的必填星号", () => {
    expect(readSource(SELF_DRAWN_LABEL_RENDERERS.inputOtp)).toContain("otp-required");
    expect(readSource(SELF_DRAWN_LABEL_RENDERERS.richText)).toContain("rich-text-mobile__required");
  });

  it("van-form 属性映射：预览与设计画布同口径", () => {
    expect(buildVanFormBindProps({ props: { colon: true, labelPosition: "right", labelWidth: 90 } } as any)).toEqual({
      labelWidth: 90,
      labelAlign: "right",
      colon: true,
      inputAlign: undefined,
      validateTrigger: "onBlur",
      showErrorMessage: true,
      errorMessageAlign: undefined
    });
    // labelPosition 缺省与未知值都落到 left；showErrorMessage 仅在显式 false 时关闭
    const fallback = buildVanFormBindProps({ props: { showErrorMessage: false } } as any);
    expect(fallback.labelAlign).toBe("left");
    expect(fallback.colon).toBe(false);
    expect(fallback.showErrorMessage).toBe(false);
  });
});
