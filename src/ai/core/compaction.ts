import type { AiChatMessage } from './types'

/** 默认单条工具结果保留上限（超出后压缩为摘要，避免上下文膨胀） */
export const TOOL_RESULT_KEEP_CHARS = 200

/**
 * 工具边界压缩
 * 只在两次模型调用之间执行：保留系统提示、需求原文与最近消息，把较早且冗长的工具结果替换为摘要；
 * 绝不改写需求原文与 assistant 的决策内容，也绝不中途截断（调用方只应在工具返回后调用）
 */
export function compactMessages(messages: AiChatMessage[], keepRecent = 6, headChars = TOOL_RESULT_KEEP_CHARS): AiChatMessage[] {
  if (messages.length <= keepRecent + 2) {
    return messages
  }
  const boundary = messages.length - keepRecent
  return messages.map((message, index) => {
    if (index >= boundary || message.role !== 'tool') {
      return message
    }
    const content = message.content ?? ''
    if (content.length <= headChars) {
      return message
    }
    return {
      ...message,
      content: `[已压缩] ${content.slice(0, headChars)}…（原文 ${content.length} 字，避免上下文膨胀已折叠）`
    }
  })
}
