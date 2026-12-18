/**
 * 分享访问上下文：分享动态页面渲染期间激活，平台请求通道（axios）自动注入 sharePageId 请求头，
 * 后端据此建立匿名分享上下文（白名单接口豁免登录校验）。跨页残留由路由守卫兜底清理。
 */
let activeSharePageId: string | null = null;

/**
 * 激活分享上下文（分享壳挂载时调用）
 *
 * @param pageId 分享动态页面ID
 */
export function activateShareContext(pageId: string | number): void {
  activeSharePageId = String(pageId);
}

/**
 * 停用分享上下文（分享壳卸载或路由离开分享路径时调用）
 */
export function deactivateShareContext(): void {
  activeSharePageId = null;
}

/**
 * 获取当前激活的分享动态页面ID（未激活时返回null）
 *
 * @return 分享页面ID或null
 */
export function getSharePageId(): string | null {
  return activeSharePageId;
}

/**
 * 为文件预览/下载 URL 追加 sharePageId 查询参数（仅在分享上下文激活时）：
 * 这类 URL 直接用于 img.src / window.open，不经过 axios 请求通道，无法携带请求头，
 * 后端从查询参数兜底识别分享身份
 *
 * @param url 原始预览/下载 URL
 * @return 追加分享标识后的 URL（未激活分享时原样返回）
 */
export function withShareQuery(url: string): string {
  const pageId = getSharePageId();
  if (!pageId) return url;
  return `${url}${url.includes("?") ? "&" : "?"}sharePageId=${encodeURIComponent(pageId)}`;
}
