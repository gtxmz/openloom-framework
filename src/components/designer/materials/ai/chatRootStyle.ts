/**
 * AI 助手根节点样式合并
 * 高度口径：属性「高度(px)」优先 → 样式「高度」→ 都未配置回退 520px；
 * 静态示意（设计画布 / 设计器预览）下关闭交互
 */

/** AI 助手未配置任何高度时的兜底高度（px） */
const DEFAULT_AI_CHAT_HEIGHT = 520;

/**
 * 构建 AI 助手根节点样式
 *
 * @param style      组件样式（物料 schema.style，含样式面板设置的宽高）
 * @param propHeight 属性面板「高度(px)」
 * @param staticMode 是否静态示意（设计画布 / 设计器预览）
 */
export function buildAiChatRootStyle(
  style: Record<string, any> | undefined,
  propHeight: unknown,
  staticMode: boolean
): Record<string, any> {
  const merged: Record<string, any> = { ...(style || {}) };
  const height = Number(propHeight);
  if (Number.isFinite(height) && height > 0) {
    merged.height = `${height}px`;
  } else if (merged.height == null || merged.height === "") {
    merged.height = `${DEFAULT_AI_CHAT_HEIGHT}px`;
  }
  if (staticMode) merged.pointerEvents = "none";
  return merged;
}
