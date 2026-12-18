import type { AiBudgetConfig, AiTimeoutPolicy } from './types'
import { DEFAULT_TIMEOUTS } from './timeouts'

/** 场景策略来源：createRun 出参或场景配置行 */
export interface AiScenePolicySource {
  maxSteps?: number | null
  maxTokensPerRun?: number | null
  /** 模型能力（上下文窗口），policyJson 可保守下调 */
  contextWindow?: number | null
  policyJson?: string | null
}

/** 工具边界压缩策略 */
export interface AiSceneCompactionPolicy {
  /** 保留最近消息条数 */
  keepRecent: number
  /** 较早工具结果的保留字数 */
  headChars: number
}

/** policyJson 契约（version 固定为 1） */
export interface AiScenePolicyOverride {
  version?: number
  budget?: Partial<Pick<AiBudgetConfig, 'maxSteps' | 'maxTokens' | 'contextWindow'>>
  timeouts?: Partial<AiTimeoutPolicy>
  compaction?: Partial<AiSceneCompactionPolicy>
  /** 疑似卡住判定倍数（心跳间隔 × 倍数） */
  stuckFactor?: number
}

/** 合并后的实际策略 */
export interface ResolvedScenePolicy {
  budget: AiBudgetConfig
  timeouts: AiTimeoutPolicy
  compaction: AiSceneCompactionPolicy
  stuckFactor: number
  /** 解析与范围校验的提示（非法键已降级，不阻断运行） */
  warnings: string[]
}

/** 全局默认预算（场景配置为空时使用） */
export const DEFAULT_BUDGET: AiBudgetConfig = {
  maxSteps: 1000,
  maxTokens: null,
  contextWindow: null
}

/** 全局默认压缩策略 */
export const DEFAULT_COMPACTION: AiSceneCompactionPolicy = {
  keepRecent: 6,
  headChars: 200
}

/** 全局默认卡住判定倍数 */
export const DEFAULT_STUCK_FACTOR = 3

const BUDGET_RANGES = {
  maxSteps: [1, 5000] as const,
  maxTokens: [1, Number.MAX_SAFE_INTEGER] as const,
  contextWindow: [1000, 10_000_000] as const
}

const TIMEOUT_RANGES: Record<keyof AiTimeoutPolicy, readonly [number, number]> = {
  heartbeatMs: [1000, 600_000],
  modelMs: [1000, 86_400_000],
  toolMs: [1000, 86_400_000],
  validateMs: [1000, 86_400_000],
  runMs: [60_000, 86_400_000]
}

const COMPACTION_RANGES: Record<keyof AiSceneCompactionPolicy, readonly [number, number]> = {
  keepRecent: [1, 50],
  headChars: [100, 20_000]
}

const STUCK_FACTOR_RANGE: readonly [number, number] = [1.5, 20]

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** 数值键校验：非数字或越界返回 null，并写入提示 */
function readNumber(
  raw: unknown,
  key: string,
  range: readonly [number, number],
  warnings: string[]
): number | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    warnings.push(`${key} 必须是数字，已忽略该项`)
    return null
  }
  if (raw < range[0] || raw > range[1]) {
    warnings.push(`${key} 超出允许范围 ${range[0]}~${range[1]}，已忽略该项`)
    return null
  }
  return raw
}

/**
 * 解析场景 policyJson
 * <p>语法错误整段忽略；未知键与越界值逐项忽略并给出提示，绝不阻断运行。</p>
 */
export function parseScenePolicy(json?: string | null): { value: AiScenePolicyOverride; warnings: string[] } {
  const warnings: string[] = []
  const value: AiScenePolicyOverride = {}
  const text = (json ?? '').trim()
  if (!text) return { value, warnings }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    warnings.push('场景策略 JSON 无法解析，已使用默认值')
    return { value, warnings }
  }
  if (!isPlainObject(parsed)) {
    warnings.push('场景策略必须是 JSON 对象，已使用默认值')
    return { value, warnings }
  }

  for (const key of Object.keys(parsed)) {
    if (key !== 'version' && key !== 'budget' && key !== 'timeouts' && key !== 'compaction' && key !== 'stuckFactor') {
      warnings.push(`未知策略键 ${key}，已忽略`)
    }
  }

  if (parsed.version !== undefined && parsed.version !== 1) {
    warnings.push(`场景策略版本 ${String(parsed.version)} 不受支持（当前为 1），已忽略策略内容`)
    return { value, warnings }
  }
  value.version = 1

  if (parsed.budget !== undefined) {
    if (!isPlainObject(parsed.budget)) {
      warnings.push('budget 必须是对象，已忽略该项')
    } else {
      const budget: AiScenePolicyOverride['budget'] = {}
      for (const key of Object.keys(parsed.budget)) {
        if (key !== 'maxSteps' && key !== 'maxTokens' && key !== 'contextWindow') {
          warnings.push(`未知预算键 budget.${key}，已忽略`)
          continue
        }
      }
      const maxSteps = readNumber(parsed.budget.maxSteps, 'budget.maxSteps', BUDGET_RANGES.maxSteps, warnings)
      if (maxSteps !== null) budget.maxSteps = maxSteps
      const maxTokens = readNumber(parsed.budget.maxTokens, 'budget.maxTokens', BUDGET_RANGES.maxTokens, warnings)
      if (maxTokens !== null) budget.maxTokens = maxTokens
      const contextWindow = readNumber(
        parsed.budget.contextWindow,
        'budget.contextWindow',
        BUDGET_RANGES.contextWindow,
        warnings
      )
      if (contextWindow !== null) budget.contextWindow = contextWindow
      value.budget = budget
    }
  }

  if (parsed.timeouts !== undefined) {
    if (!isPlainObject(parsed.timeouts)) {
      warnings.push('timeouts 必须是对象，已忽略该项')
    } else {
      const timeouts: Partial<AiTimeoutPolicy> = {}
      for (const key of Object.keys(parsed.timeouts)) {
        if (!(key in TIMEOUT_RANGES)) {
          warnings.push(`未知超时键 timeouts.${key}，已忽略`)
          continue
        }
        const name = key as keyof AiTimeoutPolicy
        const ms = readNumber(parsed.timeouts[key], `timeouts.${key}`, TIMEOUT_RANGES[name], warnings)
        if (ms !== null) timeouts[name] = ms
      }
      value.timeouts = timeouts
    }
  }

  if (parsed.compaction !== undefined) {
    if (!isPlainObject(parsed.compaction)) {
      warnings.push('compaction 必须是对象，已忽略该项')
    } else {
      const compaction: Partial<AiSceneCompactionPolicy> = {}
      for (const key of Object.keys(parsed.compaction)) {
        if (!(key in COMPACTION_RANGES)) {
          warnings.push(`未知压缩键 compaction.${key}，已忽略`)
          continue
        }
        const name = key as keyof AiSceneCompactionPolicy
        const size = readNumber(parsed.compaction[key], `compaction.${key}`, COMPACTION_RANGES[name], warnings)
        if (size !== null) compaction[name] = size
      }
      value.compaction = compaction
    }
  }

  if (parsed.stuckFactor !== undefined) {
    const factor = readNumber(parsed.stuckFactor, 'stuckFactor', STUCK_FACTOR_RANGE, warnings)
    if (factor !== null) value.stuckFactor = factor
  }

  return { value, warnings }
}

/**
 * 合并场景策略
 * <p>顺序：全局默认 → 场景列（maxSteps / maxTokensPerRun）→ policyJson 覆盖。</p>
 */
export function resolveScenePolicy(source: AiScenePolicySource): ResolvedScenePolicy {
  const { value, warnings } = parseScenePolicy(source.policyJson)

  const budget: AiBudgetConfig = { ...DEFAULT_BUDGET }
  const sceneSteps = readNumber(source.maxSteps, '场景 maxSteps', BUDGET_RANGES.maxSteps, warnings)
  if (sceneSteps !== null) budget.maxSteps = sceneSteps
  const sceneTokens = readNumber(source.maxTokensPerRun, '场景 maxTokensPerRun', BUDGET_RANGES.maxTokens, warnings)
  if (sceneTokens !== null) budget.maxTokens = sceneTokens

  if (value.budget) {
    if (value.budget.maxSteps !== undefined) budget.maxSteps = value.budget.maxSteps
    if (value.budget.maxTokens !== undefined) budget.maxTokens = value.budget.maxTokens
    if (value.budget.contextWindow !== undefined) budget.contextWindow = value.budget.contextWindow
  }
  if (budget.contextWindow == null && source.contextWindow != null) {
    budget.contextWindow = source.contextWindow
  }

  const timeouts: AiTimeoutPolicy = { ...DEFAULT_TIMEOUTS, ...(value.timeouts ?? {}) }
  const compaction: AiSceneCompactionPolicy = { ...DEFAULT_COMPACTION, ...(value.compaction ?? {}) }
  const stuckFactor = value.stuckFactor ?? DEFAULT_STUCK_FACTOR

  return { budget, timeouts, compaction, stuckFactor, warnings }
}
