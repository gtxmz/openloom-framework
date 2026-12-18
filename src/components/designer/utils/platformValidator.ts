/**
 * Schema 平台兼容性校验工具
 * 导入 JSON 前校验其中的组件与属性是否兼容当前设计器平台
 *
 * 属性级豁免口径：设计器新建组件时会把 defaultSchema 的全量属性（含另一平台专属属性）写进 props，
 * 这些自动生成的值不能视为用户配置，否则同平台导出再导入必然误报。因此以下值一律豁免：
 * - 空白值（undefined/null/空白串/空数组/空对象），不携带任何配置信息
 * - 等于该属性 propConfigs.defaultValue 的值
 * - 等于同平台变体 defaultSchema.props 同键值
 * - 等于任一组件 defaultSchema 内嵌子节点（如 bizTable 预置工具栏按钮）的预置值
 * 除此之外的非空值仍判定为跨平台真实配置并报错，组件级平台校验不受影响。
 */

import { componentRegistry, getComponentDisplayName, registryVersion } from "../components/registry";
import type { ComponentSchema, DesignerPlatform, PageSchema, PlatformType } from "../types";
import { collectChildArrays } from "./componentSlots";
import { isOnlineComponentType } from "../online/constants";

/** 平台兼容性校验错误信息 */
export interface PlatformValidationError {
  /** 错误描述（含组件定位信息） */
  message: string;
  /** 出问题的组件 id（用于上层产出可定位路径） */
  componentId?: string;
  /** 出问题的属性名（组件级问题为空） */
  propName?: string;
}

/** 平台中文名映射 */
const PLATFORM_NAME_MAP: Record<DesignerPlatform, string> = {
  pc: "PC端",
  mobile: "移动端",
  all: "双平台"
};

/** 预置值缓存键分隔符，避免组件名与属性名拼接歧义 */
const PRESET_KEY_SEP = "\u0000";
/** 预置节点签名分隔符 */
const PRESET_NODE_SEP = "\u0001";

/**
 * 校验组件支持的平台是否兼容当前设计器平台
 * 规则与 registry.getByPlatform 一致：platform 缺省默认 ["pc"]，"all" 要求同时支持 pc 和 mobile
 */
function isComponentPlatformSupported(componentPlatform: Array<PlatformType> | undefined, platform: DesignerPlatform): boolean {
  const p = componentPlatform ?? ["pc"];
  if (platform === "all") {
    return p.includes("pc") && p.includes("mobile");
  }
  return p.includes(platform);
}

/**
 * 校验属性配置是否兼容当前设计器平台
 * 规则与 AttributePanel 的属性过滤一致：
 * - "all": 仅无 platform 字段的通用属性兼容
 * - "pc"/"mobile": 通用属性 + platform 包含对应平台的属性兼容
 */
export function isPropConfigPlatformCompatible(
  propPlatform: Array<PlatformType> | undefined,
  platform: DesignerPlatform
): boolean {
  if (platform === "all") {
    return !propPlatform;
  }
  return !propPlatform || propPlatform.includes(platform);
}

/** 判空：undefined/null/空白串/空数组/空对象视为未配置（0 与 false 是有效配置，不豁免） */
function isUnsetPropValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value as Record<string, unknown>).length === 0;
  return false;
}

/** 稳定序列化：对象键排序后再拼接，保证深比较不受键顺序影响 */
function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map(key => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    .join(",")}}`;
}

/** 深比较：原始值按 ===，数组/对象按稳定序列化比对 */
function isSamePropValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;
  return stableSerialize(a) === stableSerialize(b);
}

/** 预置属性值缓存：`type\0propKey` -> 预置值列表 */
let presetCache: Map<string, unknown[]> | null = null;
/** 预置内嵌节点签名缓存：组件 defaultSchema 子树中的预置子节点（如 flowCenter 的头部标题/查看全部） */
let presetNodeCache: Set<string> | null = null;
/** 缓存对应的注册表版本，在线组件异步注册后自动失效 */
let presetCacheVersion = -1;

/** 预置节点签名：type + label + props 全量深比较 */
function presetNodeSignature(node: Omit<ComponentSchema, "id"> | ComponentSchema): string {
  return `${node.type}${PRESET_NODE_SEP}${node.label ?? ""}${PRESET_NODE_SEP}${stableSerialize(node.props ?? {})}`;
}

/**
 * 递归收集组件 defaultSchema 子树中的预置属性值与预置子节点签名
 *
 * @param node 当前节点
 * @param out 属性值收集表
 * @param nodes 预置子节点签名集合
 * @param isRoot 是否为注册组件自身的 defaultSchema 根节点（根节点不算预置，避免整个组件被免检）
 */
function collectPresetProps(
  node: Omit<ComponentSchema, "id"> | ComponentSchema,
  out: Map<string, unknown[]>,
  nodes: Set<string>,
  isRoot: boolean
): void {
  if (!isRoot) nodes.add(presetNodeSignature(node));
  for (const [key, value] of Object.entries(node.props ?? {})) {
    const cacheKey = `${node.type}${PRESET_KEY_SEP}${key}`;
    const values = out.get(cacheKey);
    if (!values) out.set(cacheKey, [value]);
    else if (!values.some(exist => isSamePropValue(exist, value))) values.push(value);
  }
  for (const { children } of collectChildArrays(node as ComponentSchema)) {
    for (const child of children) collectPresetProps(child, out, nodes, false);
  }
}

/** 读取预置基线（属性值 + 内嵌节点签名，按注册表版本缓存） */
function getPresetBaseline(): { props: Map<string, unknown[]>; nodes: Set<string> } {
  if (presetCache && presetNodeCache && presetCacheVersion === registryVersion.value) {
    return { props: presetCache, nodes: presetNodeCache };
  }
  const props = new Map<string, unknown[]>();
  const nodes = new Set<string>();
  for (const config of componentRegistry.getAll()) {
    collectPresetProps(config.defaultSchema, props, nodes, true);
  }
  presetCache = props;
  presetNodeCache = nodes;
  presetCacheVersion = registryVersion.value;
  return { props, nodes };
}

/**
 * 判断属性值是否属于设计器自动生成的预置值（不应视为用户配置）
 *
 * @param comp 组件 schema
 * @param propConfig 属性配置（提供 defaultValue）
 * @param schemaProps 当前平台变体 defaultSchema.props
 * @param key 属性名
 * @param value 属性值
 * @returns 预置值返回 true
 */
function isPresetPropValue(
  comp: ComponentSchema,
  propConfig: { defaultValue?: unknown },
  schemaProps: Record<string, unknown>,
  key: string,
  value: unknown
): boolean {
  if (isUnsetPropValue(value)) return true;
  if (isSamePropValue(value, propConfig.defaultValue)) return true;
  if (isSamePropValue(value, schemaProps[key])) return true;
  const presetValues = getPresetBaseline().props.get(`${comp.type}${PRESET_KEY_SEP}${key}`);
  return presetValues?.some(preset => isSamePropValue(preset, value)) ?? false;
}

/** 校验单个组件（不递归），收集平台兼容性错误 */
function validateComponent(comp: ComponentSchema, platform: DesignerPlatform, errors: PlatformValidationError[]): void {
  // 与其他组件 defaultSchema 内嵌的预置子节点完全一致（如 flowCenter 的 PC 头部插槽）：
  // 该节点是设计器预置的死数据，导入时不阻断；其子节点仍继续校验
  if (getPresetBaseline().nodes.has(presetNodeSignature(comp))) return;
  const config = componentRegistry.get(comp.type, platform);
  if (!config) {
    // 在线组件元数据异步加载：尚未注册时放行，由渲染阶段兜底
    if (isOnlineComponentType(comp.type)) return;
    errors.push({
      message: `未知组件「${getComponentDisplayName(comp)}」（${comp.type}），无法在当前设计器中导入`,
      componentId: comp.id
    });
    return;
  }

  const displayName = getComponentDisplayName(comp);
  const platformName = PLATFORM_NAME_MAP[platform];

  // 组件平台校验
  if (!isComponentPlatformSupported(config.platform, platform)) {
    errors.push({ message: `组件「${displayName}」不支持当前平台（${platformName}）`, componentId: comp.id });
    return;
  }

  // 属性平台校验：仅校验 propConfigs 中存在的属性，其余 key 不报错
  const props = comp.props;
  if (!props) return;
  const schemaProps = (config.defaultSchema.props ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(props)) {
    const propConfig = config.propConfigs?.find(c => c.name === key);
    if (!propConfig) continue;
    if (isPropConfigPlatformCompatible(propConfig.platform, platform)) continue;
    // 新建组件自动生成的默认属性不阻断导入，仅当值来源是用户/其他平台的真实配置时才提示
    if (isPresetPropValue(comp, propConfig, schemaProps, key, props[key])) continue;
    const propLabel = propConfig.label || key;
    errors.push({
      message: `组件「${displayName}」的属性「${propLabel}」不支持当前平台（${platformName}）`,
      componentId: comp.id,
      propName: key
    });
  }
}

/** 递归遍历组件树（覆盖旧版槽位与通用 slots），收集全部平台兼容性错误 */
function walkComponents(components: ComponentSchema[], platform: DesignerPlatform, errors: PlatformValidationError[]): void {
  for (const comp of components) {
    validateComponent(comp, platform, errors);
    for (const { children } of collectChildArrays(comp)) {
      walkComponents(children, platform, errors);
    }
  }
}

/**
 * 校验页面 Schema 的组件与属性是否兼容当前设计器平台
 * @param schema 待导入的页面 Schema
 * @param platform 当前设计器平台（"pc" | "mobile" | "all"）
 * @returns 平台兼容性错误列表，为空数组表示校验通过
 */
export function validateSchemaPlatform(schema: PageSchema, platform: DesignerPlatform): PlatformValidationError[] {
  const errors: PlatformValidationError[] = [];
  if (!schema || !Array.isArray(schema.components)) return errors;
  walkComponents(schema.components, platform, errors);
  return errors;
}
