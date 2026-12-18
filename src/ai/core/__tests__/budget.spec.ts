import { describe, expect, it } from 'vitest'
import { estimateTokens, measureContext } from '../budget'
import type { AiChatMessage } from '../types'

const messages: AiChatMessage[] = [
  { role: 'system', content: 's'.repeat(30) },
  { role: 'user', content: 'u'.repeat(60) },
  { role: 'assistant', content: 'a'.repeat(90) },
  { role: 'tool', content: 't'.repeat(120) }
]

describe('estimateTokens', () => {
  it('ASCII 按 4 字符 1 token 估算，空值记 0', () => {
    expect(estimateTokens('')).toBe(0)
    expect(estimateTokens(undefined)).toBe(0)
    expect(estimateTokens('abcd')).toBe(1)
  })

  it('中文按 1.2 字符 1 token 估算（不再低估 2~3 倍）', () => {
    expect(estimateTokens('中文')).toBe(2)
    expect(estimateTokens('设备台账列表')).toBe(5)
  })
})

describe('measureContext', () => {
  it('按角色分段且各段之和等于总量', () => {
    const breakdown = measureContext(messages)
    expect(breakdown.system).toBe(8)
    expect(breakdown.requirement).toBe(15)
    expect(breakdown.assistant).toBe(23)
    expect(breakdown.toolResult).toBe(30)
    expect(breakdown.total).toBe(76)
    expect(breakdown.beforeCompact).toBe(76)
    expect(breakdown.savedByCompact).toBe(0)
  })

  it('传入压缩前总量时给出压缩节省', () => {
    const breakdown = measureContext(messages, 260)
    expect(breakdown.total).toBe(76)
    expect(breakdown.beforeCompact).toBe(260)
    expect(breakdown.savedByCompact).toBe(184)
  })

  it('压缩后反而变大时不出现负节省', () => {
    expect(measureContext(messages, 50).savedByCompact).toBe(0)
  })
})
