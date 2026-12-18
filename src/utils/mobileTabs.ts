import { useAuthStore } from "@/stores/modules/auth";

/** 移动端无权限提示页路径 */
export const MOBILE_NO_PERMISSION_PATH = "/no-permission";

/** 移动端底部页签项 */
export interface MobileTabItem {
  text: string;
  icon: string;
  path: string;
}

/**
 * @description 取权限过滤后的顶层移动端菜单（showMenuListGet 已递归剔除隐藏菜单）
 * @returns 可作为页签的菜单列表（静态页面/动态页面）
 */
export const getMobileTabMenus = (): Menu.MenuOptions[] => {
  const authStore = useAuthStore();
  // 树的第一层即无父级菜单；移动端菜单仅允许静态页面/动态页面
  return authStore.showMenuListGet.filter(
    item =>
      (item.type === "MENU" || item.type === "DYNAMIC_PAGE") && !!item.path && item.path !== "/" && item.path !== MOBILE_NO_PERMISSION_PATH
  );
};

/**
 * @description 顶层移动端菜单转换为底部页签
 * @returns 页签项列表
 */
export const getMobileTabItems = (): MobileTabItem[] =>
  getMobileTabMenus().map(item => ({
    text: item.meta?.title || item.name || "未命名",
    icon: item.meta?.icon?.trim() || "apps-o",
    path: item.path
  }));

/**
 * @description 解析路径所属的页签根路径：精确匹配优先，其次按最长前缀匹配
 * 页签路径互为前缀时（如 /a 与 /a/b），子路径归属最长的页签根，避免清错缓存
 * @param path 当前路径
 * @param tabPaths 页签根路径列表
 * @returns 所属页签根路径，无归属时返回 null
 */
export const getTabRootForPath = (path: string, tabPaths: string[]): string | null => {
  if (tabPaths.includes(path)) return path;
  let matched: string | null = null;
  for (const tabPath of tabPaths) {
    if (path.startsWith(tabPath + "/") && (!matched || tabPath.length > matched.length)) {
      matched = tabPath;
    }
  }
  return matched;
};

/**
 * @description 解析移动端落地路径：根路径/无权限页在已有页签时跳到首个页签，无页签时根路径落到无权限页
 * @param path 当前目标路径
 * @returns 需要重定向的目标路径，无需重定向时返回 null
 */
export const resolveMobileLanding = (path: string): string | null => {
  const firstTabPath = getMobileTabMenus()[0]?.path;
  if (firstTabPath) {
    return path === "/" || path === MOBILE_NO_PERMISSION_PATH ? firstTabPath : null;
  }
  return path === "/" ? MOBILE_NO_PERMISSION_PATH : null;
};
