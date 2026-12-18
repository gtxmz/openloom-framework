import type { AiBudgetConfig, AiChatMessage, AiContextBreakdown, AiUsage } from './types'

/**
 * 粗略 token 估算（仅用于展示与上下文水位，永不参与预算扣减）
 * <p>按字符类型分账：ASCII 约 4 字符/token，CJK 约 1.2 字/token。
 * 原口径 chars/3 对中文低估 2~3 倍，会让压缩策略与水位判定失真。</p>
 */
export function estimateTokens(text: string | null | undefined): number {
  if (!text) return 0
  let ascii = 0
  let cjk = 0
  for (const char of text) {
    if ((char.codePointAt(0) ?? 0) <= 0x7f) {
      ascii += 1
    } else {
      cjk += 1
    }
  }
  return Math.ceil(ascii / 4 + cjk / 1.2)
}

/**
 * 按消息角色统计上下文构成（估算值）
 * <p>分类口径固定为 system / 用户需求 / 助手回复 / 工具结果，未覆盖的角色（不应出现）归入工具结果。
 * 传入 beforeCompact 时额外给出压缩节省量，便于面板展示压缩收益。</p>
 */
export function measureContext(messages: AiChatMessage[], beforeCompact?: number): AiContextBreakdown {
  let system = 0
  let requirement = 0
  let assistant = 0
  let toolResult = 0
  for (const message of messages) {
    const tokens = estimateTokens(message.content)
    if (message.role === 'system') {
      system += tokens
    } else if (message.role === 'user') {
      requirement += tokens
    } else if (message.role === 'assistant') {
      assistant += tokens
    } else {
      toolResult += tokens
    }
  }
  const total = system + requirement + assistant + toolResult
  const before = beforeCompact ?? total
  return { system, requirement, assistant, toolResult, total, beforeCompact: before, savedByCompact: Math.max(0, before - total) }
}

/**
 * 预算跟踪器
 * 精确用量（模型返回的 usage）与估算用量分账：预算余量只看精确值，估算值只影响展示与水位
 */
export class AiBudgetTracker {
  private exactInput = 0
  private exactOutput = 0
  private contextTokens = 0

  constructor(private readonly config: AiBudgetConfig) {}

  /** 记录一次精确 usage（无 usage 时不做任何扣减） */
  addUsage(usage?: AiUsage): void {
    if (!usage) return
    this.exactInput += usage.prompt_tokens ?? 0
    this.exactOutput += usage.completion_tokens ?? 0
  }

  /** 更新当前上下文规模（估算值，仅用于水位展示） */
  setContextSize(tokens: number): void {
    this.contextTokens = Math.max(0, tokens)
  }

  get inputTokens(): number {
    return this.exactInput
  }

  get outputTokens(): number {
    return this.exactOutput
  }

  /** 精确总量（预算口径） */
  get consumed(): number {
    return this.exactInput + this.exactOutput
  }

  /** 当前上下文规模（估算口径，UI 需带 ~ 前缀与「估算」标识） */
  get estimatedContext(): number {
    return this.contextTokens
  }

  get maxTokens(): number | null {
    return this.config.maxTokens ?? null
  }

  get remaining(): number | null {
    const max = this.maxTokens
    return max == null ? null : Math.max(0, max - this.consumed)
  }

  /** 是否已耗尽 token 预算（只有精确用量能触发） */
  get exhausted(): boolean {
    const max = this.maxTokens
    return max != null && this.consumed >= max
  }

  /** 上下文水位（0~1）：用估算值占窗口比例，窗口未知时返回 null */
  get contextRatio(): number | null {
    const window = this.config.contextWindow
    if (!window || window <= 0) return null
    return Math.min(1, this.contextTokens / window)
  }

  get maxSteps(): number {
    return this.config.maxSteps
  }
}
