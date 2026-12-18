/**
 * 在线组件平台模式
 * <p>唯一真源是元数据 meta.platform；本模块口径与后端 OnlineCompService.derivePlatform 保持一致：
 * 声明优先，缺省按双端源码是否为空推断，两端皆空兜底双端。</p>
 */

import type { OnlineMaterialMeta } from "../types";

/** 平台模式（all=双端，与后端平台列取值一致） */
export type OnlinePlatformMode = "all" | "pc" | "mobile";

/** 解析 platform 数组：无有效值时返回 null（交由源码推断） */
export function parsePlatformList(list?: readonly string[] | null): OnlinePlatformMode | null {
  if (!list?.length) return null;
  const hasPc = list.some(value => String(value).toLowerCase() === "pc");
  const hasMobile = list.some(value => String(value).toLowerCase() === "mobile");
  if (!hasPc && !hasMobile) return null;
  if (hasPc && hasMobile) return "all";
  return hasMobile ? "mobile" : "pc";
}

/** 平台模式 → 元数据 platform 数组（双端返回 undefined，表示删除该键） */
export function platformModeToList(mode: OnlinePlatformMode): Array<"pc" | "mobile"> | undefined {
  if (mode === "pc") return ["pc"];
  if (mode === "mobile") return ["mobile"];
  return undefined;
}

/**
 * 解析组件适用平台
 *
 * @param meta 元数据（JSON 文本或对象）
 * @param sourcePc PC 端源码
 * @param sourceMobile 移动端源码
 * @returns 平台模式
 */
export function resolvePlatform(
  meta: string | OnlineMaterialMeta | null | undefined,
  sourcePc?: string | null,
  sourceMobile?: string | null
): OnlinePlatformMode {
  let parsed: OnlineMaterialMeta | undefined;
  if (typeof meta === "string") {
    try {
      const value = JSON.parse(meta);
      if (value && typeof value === "object" && !Array.isArray(value)) parsed = value as OnlineMaterialMeta;
    } catch {
      parsed = undefined;
    }
  } else {
    parsed = meta ?? undefined;
  }
  const declared = parsePlatformList(parsed?.platform);
  if (declared) return declared;
  const hasPcSource = !!sourcePc?.trim();
  const hasMobileSource = !!sourceMobile?.trim();
  if (hasPcSource && hasMobileSource) return "all";
  if (hasMobileSource) return "mobile";
  return hasPcSource ? "pc" : "all";
}

/**
 * 平台变更是否允许（只能放宽不能收窄）
 * <p>已发布组件的平台只能保持或扩大适用范围：双端→单端拒；PC→移动端拒；PC→双端允。</p>
 *
 * @param current 当前生效平台
 * @param next 目标平台
 * @returns true=允许
 */
export function canChangePlatform(current: OnlinePlatformMode, next: OnlinePlatformMode): boolean {
  if (current === "all") return next === "all";
  if (current === "pc") return next === "pc" || next === "all";
  return next === "mobile" || next === "all";
}

/** 平台展示文案 */
export function platformLabel(mode: OnlinePlatformMode): string {
  return mode === "pc" ? "PC 端" : mode === "mobile" ? "移动端" : "双端";
}
