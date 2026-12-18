/**
 * 组件根节点样式归一。
 *
 * 样式面板里的 width/height 表示组件外框尺寸：默认盒模型是 content-box，
 * 宽度叠加内边距/边框后会超出父容器，页面出现横向滚动条。
 * 统一按 border-box 解析（用户显式配置的 box-sizing 优先）。
 *
 * @param style 组件样式（schema.style）
 * @returns 补充 box-sizing 后的样式；无样式返回 undefined
 */
export function normalizeComponentStyle(style?: Record<string, any> | null): Record<string, any> | undefined {
  if (!style) return undefined;
  return { boxSizing: "border-box", ...style };
}
