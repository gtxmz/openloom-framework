/**
 * 移动端通知跳转工具
 *
 * <p>不复用 utils/flowRoute.ts 的 openNoticeRoute：该实现把 /bizForm 流程页用新标签打开，
 * 是 PC 端的窗口语义；移动端应在同一个 SPA 内跳转（系统返回键、页签缓存才能正常工作）。</p>
 */
import type { RouteLocationRaw, Router } from "vue-router";
import { isFlowFormRoute } from "@/utils/flowRoute";

/** 移动端流程详情/办理页（Vant 外壳，挂在移动端布局内） */
const MOBILE_FLOW_FORM_PATH = "/mobileFlowForm";

/**
 * 判断通知携带的地址在移动端是否可达
 *
 * <p>移动端只注册 MOBILE 平台菜单，PC 端手填的 routePath 大多不存在；
 * vue-router 对未注册地址会落到 errorRouter 的通配路由（path 含 :pathMatch），
 * 仅命中通配视为不可达。</p>
 *
 * @param router 路由实例
 * @param path 通知携带的 routePath
 * @return true 表示可站内跳转
 */
export function isNoticeRouteReachable(router: Router, path?: string | null): boolean {
  if (!path) return false;
  try {
    const resolved = router.resolve(path);
    return resolved.matched.length > 0 && !resolved.matched.some(record => String(record.path).includes(":pathMatch"));
  } catch {
    return false;
  }
}

/**
 * 解析通知在移动端的落点
 *
 * <p>流程消息的后端 routePath 统一为 `/bizForm?instanceId=...`（PC 业务表单页），
 * 移动端静态路由里也注册了同一个 PC 组件，直接按可达性放行会打开 PC 版页面；
 * 这里将其改投移动端 Vant 流程页 `/mobileFlowForm`，实例与办理态仍由服务端按实例判定。</p>
 *
 * @param router 路由实例
 * @param path 通知携带的 routePath
 * @return 可直接 push 的落点；null 表示移动端无法站内打开
 */
export function resolveMobileNoticeRoute(router: Router, path?: string | null): RouteLocationRaw | null {
  if (!path) return null;
  if (isFlowFormRoute(path)) {
    const resolved = router.resolve(path);
    if (!resolved.query.instanceId) return null;
    return { path: MOBILE_FLOW_FORM_PATH, query: resolved.query };
  }
  return isNoticeRouteReachable(router, path) ? path : null;
}