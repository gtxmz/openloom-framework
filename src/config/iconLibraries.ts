/**
 * 图标库注册表
 * 统一维护图标选择器（SelectIcon）的可选图标库与其适用平台。
 * 平台字段用于菜单管理（PC/MOBILE）与动态页面设计器（pc/mobile/all）的筛库口径；
 * 字段级白名单（iconLibraries）优先级最高，用于 Vant 组件只认 Vant 名的图标位。
 */
import { icons as carbonIcons } from "@iconify-json/carbon";
import { icons as epIcons } from "@iconify-json/ep";
import { icons as mdiIcons } from "@iconify-json/mdi";
import { getSvgIconNames } from "./iconSvg";
import { vantIcons } from "./vantIcons";

/** 图标库渲染通道 */
export type IconLibraryKind = "iconify" | "vant" | "svg";

/** 图标库可用的平台 */
export type IconLibraryPlatform = "pc" | "mobile";

/** 平台筛选口径：all 表示双平台页面，取两端都有的库 */
export type IconLibraryPlatformQuery = IconLibraryPlatform | "all";

/** 图标库定义 */
export interface IconLibrary {
  /** 库唯一标识（字段白名单按此匹配） */
  id: string;
  /** 选择器页签标题 */
  title: string;
  /** 渲染通道 */
  kind: IconLibraryKind;
  /** 可用平台 */
  platforms: IconLibraryPlatform[];
  /** 图标值列表（已含最终写入属性的格式：iconify 带前缀、Vant 裸名、SVG 带 svg: 前缀） */
  getIcons: () => string[];
}

/** 当前所有库均为双端可用（移动端同样加载 iconify 三套与 Vant 图标字体） */
const DUAL_PLATFORM: IconLibraryPlatform[] = ["pc", "mobile"];

/** iconify 库图标名（加库前缀） */
function iconifyIconNames(prefix: string, icons: { icons: Record<string, unknown> }): string[] {
  return Object.keys(icons.icons).map(key => `${prefix}:${key}`);
}

export const ICON_LIBRARIES: IconLibrary[] = [
  {
    id: "ep",
    title: "element-plus",
    kind: "iconify",
    platforms: DUAL_PLATFORM,
    getIcons: () => iconifyIconNames("ep", epIcons)
  },
  {
    id: "mdi",
    title: "material-design-icons",
    kind: "iconify",
    platforms: DUAL_PLATFORM,
    getIcons: () => iconifyIconNames("mdi", mdiIcons)
  },
  {
    id: "carbon",
    title: "carbon",
    kind: "iconify",
    platforms: DUAL_PLATFORM,
    getIcons: () => iconifyIconNames("carbon", carbonIcons)
  },
  {
    id: "vant",
    title: "vant",
    kind: "vant",
    platforms: DUAL_PLATFORM,
    getIcons: () => vantIcons
  },
  {
    id: "svg",
    title: "自定义",
    kind: "svg",
    platforms: DUAL_PLATFORM,
    getIcons: () => getSvgIconNames()
  }
];

/**
 * 解析当前可选的图标库。
 * 优先级：白名单 > 平台 > 不筛。
 * - 白名单命中：只返回白名单内的库（用于只认 Vant 名的移动端图标位）
 * - pc：全部库（PC 端全部可选）
 * - mobile：只返回 platforms 含 mobile 的库
 * - all：只返回 platforms 同时含 pc 与 mobile 的库
 * - 未传平台：全部库
 */
export function resolveIconLibraries(
  platform?: IconLibraryPlatformQuery,
  whitelist?: string[]
): IconLibrary[] {
  if (whitelist?.length) {
    return ICON_LIBRARIES.filter(library => whitelist.includes(library.id));
  }
  if (!platform || platform === "pc") {
    return ICON_LIBRARIES;
  }
  if (platform === "mobile") {
    return ICON_LIBRARIES.filter(library => library.platforms.includes("mobile"));
  }
  return ICON_LIBRARIES.filter(
    library => library.platforms.includes("pc") && library.platforms.includes("mobile")
  );
}
