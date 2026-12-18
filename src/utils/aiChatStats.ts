/**
 * AI对话生成统计的展示格式化（运行时PC/移动端与设计器试聊共用）。
 *
 * <p>计时口径为生成窗口：首个流式片段（delta/reasoning）到done帧的耗时；中断与异常
 * 结束不产生统计（调用方不得在这些路径赋值）。token 数取上游 usage.completion_tokens，
 * 上游未返回用量时降级只显示用时。</p>
 */

/**
 * 格式化生成统计行。
 *
 * @param elapsedMs 生成窗口耗时毫秒（空或非正数返回 undefined，空回复不显示）
 * @param usage 上游token用量（completion_tokens 为空时只显示用时）
 * @returns 统计文案（如「用时 3.2s · 42.5 token/s」），无有效耗时为 undefined
 */
export function formatChatStats(elapsedMs?: number, usage?: AiChatUsage): string | undefined {
  if (elapsedMs == null || elapsedMs <= 0) return undefined;
  const seconds = elapsedMs / 1000;
  const text = `用时 ${seconds.toFixed(1)}s`;
  const tokens = usage?.completion_tokens;
  if (tokens == null) return text;
  return `${text} · ${(tokens / seconds).toFixed(1)} token/s`;
}
