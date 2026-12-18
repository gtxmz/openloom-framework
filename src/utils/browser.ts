/**
 * 浏览器环境工具函数
 */

/**
 * 判断当前浏览器环境是否为移动端
 *
 * 综合判断：UA 关键字 + 屏幕尺寸。结果在首次调用时计算并整体缓存：
 * 浏览器环境特征进程内不会变化，窗口缩放不改变移动端判定（业务上不需要窗口变小变移动端、变大变 PC 端）。
 * 注意：这是"真实浏览器环境"判断，用于真机运行时（无设计器上下文的独立渲染场景）；
 * 设计器/预览场景请结合 useCurrentDevice 一起使用（可参考 useChart.ts 的 resolveChartDevice）。
 *
 * 判定规则：
 * 1. 安卓 / 鸿蒙手机（UA 含 Android 或 HarmonyOS + Mobile）→ mobile
 * 2. 安卓平板 / 鸿蒙平板 / iPad（含 iPadOS 13+ 伪装 Macintosh 的触摸设备）→ 按屏幕最长边 CSS 像素判定：> 1000 视为 PC，否则 mobile
 * 3. iPhone / iPod / Windows Phone 等明确手机标识 → mobile
 * 4. 桌面浏览器（含 Windows 触屏二合一设备）→ PC
 *
 * 注意：window.screen.width / height 返回的是 CSS（逻辑）像素，非物理像素。
 * 极端环境下若 screen 值为 0 / NaN，回退到 UA 兜底判断。
 */
let isMobileBrowserResult: boolean | null = null;
export function isMobileBrowser(): boolean {
  if (isMobileBrowserResult !== null) return isMobileBrowserResult;
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    isMobileBrowserResult = false;
    return false;
  }
  const ua = navigator.userAgent || "";
  const hasTouch = "ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0;

  // 安卓 / 鸿蒙手机：UA 含 Android 或 HarmonyOS，同时含 Mobile → 直接判定 mobile（无需尺寸判断）
  if (/Android|HarmonyOS/i.test(ua) && /Mobile/i.test(ua)) {
    isMobileBrowserResult = true;
    return true;
  }

  // 平板设备：iPad（含 iPadOS 13+ UA 伪装 Macintosh 的触摸设备）与 Android / 鸿蒙平板（UA 含 Android 或 HarmonyOS 但不含 Mobile）
  // 按屏幕最长边 CSS 像素判定：> 1000 视为 PC，否则 mobile
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && hasTouch);
  const isAndroidTablet = /Android|HarmonyOS/i.test(ua) && !/Mobile/i.test(ua);
  if (isIPad || isAndroidTablet) {
    const sw = window.screen?.width || 0;
    const sh = window.screen?.height || 0;
    const longestEdge = Math.max(sw, sh);
    // screen 值异常（0 / NaN）时回退到 mobile 兜底
    if (!longestEdge || Number.isNaN(longestEdge)) {
      isMobileBrowserResult = true;
      return true;
    }
    isMobileBrowserResult = longestEdge <= 1000;
    return isMobileBrowserResult;
  }

  // 其余移动设备（iPhone / iPod / Windows Phone 等明确手机标识）→ mobile
  if (/iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Windows Phone|Mobile/i.test(ua)) {
    isMobileBrowserResult = true;
    return true;
  }

  // 桌面浏览器 → pc（含 Windows 触屏二合一设备，B 端后台场景下归 PC 可接受）
  isMobileBrowserResult = false;
  return false;
}
