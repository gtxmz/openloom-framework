import type { ComponentSchema } from "../../types";
import { createRequiredRule } from "../../renderer/pageValidation";

/** 移动端字段是否必填：Vant 的必填星号只认 van-field 的 required prop */
export function isRequired(schema: ComponentSchema): boolean {
  return !!schema.props?.required;
}

/**
 * 移动端必填校验规则
 * 空值语义与 PageRenderer 整页必填兜底一致：空串/空数组/null/undefined 视为未填。
 * 用 validator 判空而非 required+whitespace：后者对数组/数字/布尔会误报。
 */
export function buildRequiredRules(schema: ComponentSchema): Array<Record<string, any>> | undefined {
  const p = schema.props || {};
  if (!p.required) return undefined;
  return [createRequiredRule(p.validationMessage || `请输入${schema.label}`)];
}

export interface RequiredAttrOptions {
  /** 是否生成校验规则：开关/评分/滑块恒有值（false/0 合法），只展示星号 */
  rules?: boolean;
  /** Vant 校验触发时机：点击类字段用 onChange，避免打开弹层失焦即报错 */
  trigger?: string;
}

/** van-field 的必填属性集合（星号 + 可选校验规则） */
export function buildRequiredAttrs(schema: ComponentSchema, options: RequiredAttrOptions = {}): Record<string, any> {
  const attrs: Record<string, any> = { required: isRequired(schema) };
  if (!options.rules) return attrs;
  const rules = buildRequiredRules(schema);
  if (!rules) return attrs;
  attrs.rules = options.trigger ? rules.map(rule => ({ ...rule, trigger: options.trigger })) : rules;
  return attrs;
}
