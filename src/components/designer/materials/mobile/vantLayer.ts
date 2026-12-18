/**
 * 移动端 Vant 弹层挂载与层级统一工具。
 *
 * 设计器预览运行在 ElDialog 内：Element Plus 弹层层级按全局计数器递增（>2000），
 * 而 Vant 弹层使用独立计数器（同样从 2000 起），会被预览对话框遮罩盖住导致不可见。
 * 预览时把弹层收纳到手机框内（配合手机框的 transform 成为 fixed 定位包含块）并抬高 zIndex；
 * 真机运行时手机框不存在，弹层按调用方约定挂载，行为与未处理时一致。
 */

/** 设计器预览的手机框选择器（PreviewDialog 中 mobile 预览容器） */
export const MOBILE_FRAME_SELECTOR = ".preview-content.mobile-frame";

/** 预览时 Vant 弹层统一 zIndex，须高于 Element Plus 自动递增的弹层层级 */
export const VANT_Z_INDEX = 9999;

/** 解析 Vant 弹层挂载容器：设计器预览中返回手机框选择器，真机运行时返回 undefined */
export function resolveVantTeleport(): string | undefined {
  return document.querySelector(MOBILE_FRAME_SELECTOR) ? MOBILE_FRAME_SELECTOR : undefined;
}

/**
 * 解析 teleport 目标：预览时为手机框选择器，真机回退 body（与 Vant 默认挂载一致）。
 * 供原本未显式设置 teleport 的弹层使用，避免真机运行时改为就地渲染。
 */
export function resolveVantTeleportTarget(): string {
  return resolveVantTeleport() ?? "body";
}