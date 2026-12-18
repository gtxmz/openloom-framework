/**
 * 流程表单页路由跳转工具
 */
import type { Router } from "vue-router";

/**
 * 无 layout 流程表单页路由前缀
 *
 * 后端写入的流程消息（待办 / 详情 / 超时提醒）routePath 全部指向该页，
 * 公告与普通消息的 routePath 由后台手填、指向带 layout 的业务菜单页，
 * 因此该前缀可精确区分"流程消息"与"普通消息"，无需后端额外加字段。
 */
export const FLOW_FORM_ROUTE_PREFIX = "/bizForm";

/**
 * 判断是否为流程表单页地址
 *
 * @param path 通知携带的 routePath
 * @return true 表示指向无 layout 的流程表单页
 */
export function isFlowFormRoute(path?: string | null): boolean {
  if (!path) return false;
  return (
    path === FLOW_FORM_ROUTE_PREFIX ||
    path.startsWith(FLOW_FORM_ROUTE_PREFIX + "?") ||
    path.startsWith(FLOW_FORM_ROUTE_PREFIX + "/")
  );
}

/**
 * 按通知 routePath 跳转
 *
 * 流程表单页是无 layout 的独立页，站内 router.push 会把当前带 layout 的页面整个顶掉，
 * 因此改为新浏览器标签打开；其余（公告 / 普通消息指向的业务菜单页）保持当前页站内跳转。
 *
 * @param router vue-router 实例
 * @param path 通知携带的 routePath，空值直接忽略
 */
export function openNoticeRoute(router: Router, path?: string | null): void {
  if (!path) return;
  if (!isFlowFormRoute(path)) {
    router.push(path);
    return;
  }
  // 项目是 hash 路由，resolve().href 已自带 /#/ 前缀，禁止手拼 URL 字符串
  window.open(router.resolve(path).href, "_blank");
}
