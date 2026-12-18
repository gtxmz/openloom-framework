import { describe, expect, it } from 'vitest'
import type { AiChatMessage } from '../types'
import { compactMessages } from '../compaction'

describe('compactMessages', () => {
  it('保留最近消息，较早工具结果按 headChars 压缩', () => {
    const messages: AiChatMessage[] = [
      { role: 'system', content: '系统提示' },
      { role: 'user', content: '需求原文' },
      { role: 'assistant', content: '第一步' },
      { role: 'tool', content: 'x'.repeat(500) },
      { role: 'assistant', content: '第二步' },
      { role: 'tool', content: 'y'.repeat(500) },
      ...Array.from({ length: 6 }, () => ({ role: 'assistant' as const, content: '尾部' }))
    ]
    const result = compactMessages(messages, 6, 100)
    // 边界 = 总条数 12 - keepRecent 6 = 6，index < 6 的 tool 结果被压缩
    expect(result[3].content?.startsWith(`[已压缩] ${'x'.repeat(100)}`)).toBe(true)
    expect(result[5].content?.startsWith(`[已压缩] ${'y'.repeat(100)}`)).toBe(true)
    // index >= 6 的消息原样保留
    expect(result[6].content).toBe('尾部')
    expect(result).toHaveLength(messages.length)
  })

  it('保留区间内的大工具结果不压缩', () => {
    const messages: AiChatMessage[] = [
      { role: 'user', content: '需求原文' },
      { role: 'tool', content: 'z'.repeat(500) },
      ...Array.from({ length: 6 }, () => ({ role: 'assistant' as const, content: '尾部' }))
    ]
    const result = compactMessages(messages, 6, 100)
    expect(result[1].content).toBe('z'.repeat(500))
  })

  it('消息不足保留区间时不改动', () => {
    const messages: AiChatMessage[] = [
      { role: 'user', content: '需求' },
      { role: 'tool', content: 'z'.repeat(500) }
    ]
    expect(compactMessages(messages, 6, 100)).toBe(messages)
  })
})
