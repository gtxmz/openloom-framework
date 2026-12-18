/**
 * 视图平台归属判定（属性面板视图选择器与 AI 候选查询共用一套口径）
 * 基础视图（base_pc / base_mobile / base_all）与双平台视图同时适用于对应端。
 */
import type { ViewOption } from "@/components/WorkflowEditor/types";
import type { DesignerPlatform } from "../types";

/** 视图是否适用于 PC 端（含双平台与 PC 基础视图） */
export function isPcViewType(type: ViewOption["type"]): boolean {
  return type === "pc" || type === "all" || type === "base_pc" || type === "base_all";
}

/** 视图是否适用于移动端（含双平台与移动基础视图） */
export function isMobileViewType(type: ViewOption["type"]): boolean {
  return type === "mobile" || type === "all" || type === "base_mobile" || type === "base_all";
}

/** 按设计器平台过滤视图清单（platform 为 all 时不限制） */
export function filterViewOptionsByPlatform<T extends { type: ViewOption["type"] }>(
  views: T[],
  platform: DesignerPlatform
): T[] {
  if (platform === "all") return views;
  return views.filter(view => (platform === "pc" ? isPcViewType(view.type) : isMobileViewType(view.type)));
}
