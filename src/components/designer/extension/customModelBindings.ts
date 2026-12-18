/**
 * 业务自定义组件的模型绑定规则表
 * 与内置 COMPONENT_MODEL_TYPE_MAP 两级查询，收敛在 modelTypeMapping 的 getModelBindingRule
 */

import type { ModelBindingRule } from "../types/modelTypeMapping";

const customModelBindings = new Map<string, ModelBindingRule>();

export function setCustomModelBinding(type: string, rule: ModelBindingRule): void {
  customModelBindings.set(type, rule);
}

export function getCustomModelBinding(type: string): ModelBindingRule | undefined {
  return customModelBindings.get(type);
}
