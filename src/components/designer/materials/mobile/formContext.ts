import type { InjectionKey, ComputedRef } from "vue";
import type { ComponentSchema } from "../../types";

/** 表单级禁用状态注入 key（PC/移动端共用，定义见 materials/formContext.ts） */
export { FORM_DISABLED_KEY } from "../formContext";

/** 移动端表单「标签冒号」注入 key（自绘标签的字段渲染器 inject；van-field 由 van-form 上下文自动继承） */
export const MOBILE_FORM_COLON_KEY: InjectionKey<ComputedRef<boolean>> = Symbol("mobile-form-colon");

/**
 * 表单容器 props → van-form 绑定属性
 * 预览态 FormRenderer 与设计画布 CanvasItem 共用，避免两处映射漂移（冒号、标签对齐等）。
 */
export function buildVanFormBindProps(schema: ComponentSchema): Record<string, any> {
  const p = schema.props || {};
  const pos = p.labelPosition;
  return {
    labelWidth: p.labelWidth || undefined,
    labelAlign: pos === "right" ? "right" : pos === "top" ? "top" : "left",
    colon: !!p.colon,
    inputAlign: p.inputAlign || undefined,
    validateTrigger: p.validateTrigger || "onBlur",
    showErrorMessage: p.showErrorMessage !== false,
    errorMessageAlign: p.errorMessageAlign || undefined
  };
}
