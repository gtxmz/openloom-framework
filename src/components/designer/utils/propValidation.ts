/**
 * 组件属性校验工具
 *
 * 保存前聚合全部组件属性的校验结果（与属性面板红字同一套 PropConfigItem.validate），
 * 与 AttributePanel 的 propErrors 同口径：按设计器平台、show 条件过滤，未设置项回退 defaultValue。
 */
import { componentRegistry, getComponentDisplayName } from "../components/registry";
import type { ComponentSchema, DesignerPlatform, PageSchema, PlatformType } from "../types";
import { isPropConfigPlatformCompatible } from "./platformValidator";
import { collectChildArrays } from "./componentSlots";

/** 一条属性校验问题 */
export interface PropValidationIssue {
  /** 组件 id（用于选中并滚动定位） */
  componentId: string;
  /** 组件名（用于提示） */
  componentLabel: string;
  /** 组件类型 */
  componentType: string;
  /** 属性名 */
  propName: string;
  /** 属性标签 */
  propLabel: string;
  /** 错误信息 */
  message: string;
}

/**
 * 判空：空白串/空数组/null/undefined 视为未填（0 与 false 合法，与 roleFormData 的明细必填判空同口径）
 *
 * @param value 待判定值
 * @returns 未填返回 true
 */
function isEmptyProp(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 生成"非空"校验函数
 *
 * @param message 值为空时的提示文案
 * @returns 校验函数，空值返回提示文案，否则返回 null
 */
export const requireNonEmpty = (message: string) => (value: any): string | null =>
  isEmptyProp(value) ? message : null;

/**
 * 组装组件的生效属性：schema.props 优先，未设置项回退 defaultValue
 *
 * @param comp 组件 schema
 * @param propConfigs 组件属性定义
 * @returns 生效属性对象
 */
export function resolveEffectiveProps(comp: ComponentSchema, propConfigs: Array<{ name: string; defaultValue?: any }>) {
  const props: Record<string, any> = { ...(comp.props ?? {}) };
  for (const config of propConfigs) {
    if (props[config.name] === undefined && config.defaultValue !== undefined) {
      props[config.name] = config.defaultValue;
    }
  }
  return props;
}

/**
 * 收集页面中全部属性校验问题
 *
 * @param schema 待校验的页面 schema
 * @param platform 设计器平台
 * @returns 问题列表（按组件树顺序），空数组表示通过
 */
export function collectPropValidationIssues(schema: PageSchema | undefined, platform: DesignerPlatform): PropValidationIssue[] {
  const issues: PropValidationIssue[] = [];
  if (!schema?.components?.length) return issues;

  const walk = (components: ComponentSchema[]) => {
    for (const comp of components) {
      const config = componentRegistry.get(comp.type, platform);
      const propConfigs = config?.propConfigs ?? [];
      if (propConfigs.length > 0) {
        const props = resolveEffectiveProps(comp, propConfigs);
        const label = getComponentDisplayName(comp);
        // 同组件同文案只报一条：两选一校验会给两个属性挂同一个函数
        const reported = new Set<string>();
        for (const propConfig of propConfigs) {
          if (!propConfig.validate) continue;
          if (!isPropConfigPlatformCompatible(propConfig.platform as Array<PlatformType> | undefined, platform)) continue;
          if (propConfig.show && !propConfig.show(props)) continue;
          const message = propConfig.validate(props[propConfig.name], props);
          if (!message || reported.has(message)) continue;
          reported.add(message);
          issues.push({
            componentId: comp.id,
            componentLabel: label,
            componentType: comp.type,
            propName: propConfig.name,
            propLabel: propConfig.label || propConfig.name,
            message
          });
        }
      }
      collectChildArrays(comp).forEach(({ children }) => children.forEach(child => walk([child])));
    }
  };

  walk(schema.components);
  return issues;
}

/**
 * 把属性校验问题转成提示文案（只列前若干条，避免弹窗过长）
 *
 * @param issues 问题列表
 * @param maxItems 最多列出的条数
 * @returns 逐行文案
 */
export function formatPropValidationIssues(issues: PropValidationIssue[], maxItems = 5): string {
  const lines = issues
    .slice(0, maxItems)
    .map(issue => `·「${issue.componentLabel}」属性「${issue.propLabel}」：${issue.message}`);
  if (issues.length > maxItems) lines.push(`· 其余 ${issues.length - maxItems} 项略`);
  return lines.join("\n");
}
