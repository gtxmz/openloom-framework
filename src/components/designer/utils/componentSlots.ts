/**
 * 组件子内容槽位工具
 * 存量 schema 用五个固定字段承载子组件（children 与四个具名插槽），
 * 在线组件等新容器改用通用 slots: Record<槽键, 子组件[]>。
 * 本模块把两种形态收敛为统一的「子数组键」视图，供遍历、查找、删除、克隆等通用逻辑复用。
 */

import type { ComponentSchema } from "../types";

/** 旧版固定子组件字段（保持存量 schema 与既有渲染器兼容） */
export const LEGACY_CHILD_KEYS = ["children", "labelChildren", "headerChildren", "headerRightChildren", "footerChildren"] as const;

/** 旧版固定字段名 */
export type LegacyChildKey = (typeof LEGACY_CHILD_KEYS)[number];

/** 通用插槽键在统一视图中的前缀：`slots.tree` 对应 schema.slots.tree */
export const SLOT_KEY_PREFIX = "slots.";

/** 统一子数组键：旧字段名或 `slots.<槽键>` */
export type ChildArrayKey = LegacyChildKey | `slots.${string}`;

/** 旧字段对应的展示标签 */
const LEGACY_KEY_LABELS: Record<LegacyChildKey, string> = {
  children: "子组件",
  labelChildren: "标签",
  headerChildren: "头部",
  headerRightChildren: "右部",
  footerChildren: "底部"
};

/** 是否为旧版固定子组件字段 */
export function isLegacyChildKey(key: string): key is LegacyChildKey {
  return (LEGACY_CHILD_KEYS as readonly string[]).includes(key);
}

/** 构造通用槽键（Schema 内部键 `tree` → 统一视图键 `slots.tree`） */
export function toSlotArrayKey(slotKey: string): ChildArrayKey {
  return `${SLOT_KEY_PREFIX}${slotKey}` as ChildArrayKey;
}

/** 从统一视图键取出 Schema.slots 内的槽键；非通用槽键返回 undefined */
export function toSlotKey(arrayKey: string): string | undefined {
  return arrayKey.startsWith(SLOT_KEY_PREFIX) ? arrayKey.slice(SLOT_KEY_PREFIX.length) : undefined;
}

/** 读取组件某个子数组（不存在返回 undefined） */
export function getSlotChildren(comp: ComponentSchema, key: ChildArrayKey | string): ComponentSchema[] | undefined {
  if (isLegacyChildKey(key)) return comp[key];
  const slotKey = toSlotKey(key);
  return slotKey === undefined ? undefined : comp.slots?.[slotKey];
}

/** 写入组件某个子数组（旧字段写回原字段，通用槽写入 schema.slots） */
export function setSlotChildren(comp: ComponentSchema, key: ChildArrayKey | string, children: ComponentSchema[]): void {
  if (isLegacyChildKey(key)) {
    comp[key] = children;
    return;
  }
  const slotKey = toSlotKey(key);
  if (slotKey === undefined) return;
  if (!comp.slots) comp.slots = {};
  comp.slots[slotKey] = children;
}

/** 读取组件某个子数组，不存在时创建空数组并返回（供画布 v-model 计算属性使用） */
export function ensureSlotChildren(comp: ComponentSchema, key: ChildArrayKey | string): ComponentSchema[] {
  let children = getSlotChildren(comp, key);
  if (!children) {
    children = [];
    setSlotChildren(comp, key, children);
  }
  return children;
}

/** 枚举组件全部非空子数组（旧字段在前，通用槽按声明顺序在后） */
export function collectChildArrays(comp: ComponentSchema): Array<{ key: ChildArrayKey; children: ComponentSchema[] }> {
  const result: Array<{ key: ChildArrayKey; children: ComponentSchema[] }> = [];
  for (const key of LEGACY_CHILD_KEYS) {
    const children = comp[key];
    if (Array.isArray(children) && children.length) result.push({ key, children });
  }
  if (comp.slots && typeof comp.slots === "object") {
    for (const [slotKey, children] of Object.entries(comp.slots)) {
      if (Array.isArray(children) && children.length) result.push({ key: toSlotArrayKey(slotKey), children });
    }
  }
  return result;
}

/** 子数组键的展示标签（通用槽优先取元数据标签，缺省回退槽键） */
export function getSlotArrayLabel(key: string, metaLabel?: string): string {
  if (isLegacyChildKey(key)) return metaLabel || LEGACY_KEY_LABELS[key];
  return metaLabel || toSlotKey(key) || key;
}
