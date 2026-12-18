import type { AiTimeoutPolicy } from './types'

/** 四层超时默认值（心跳 15s / 模型 120s / 工具 60s / 校验 180s / 整 run 30min） */
export const DEFAULT_TIMEOUTS: AiTimeoutPolicy = {
  heartbeatMs: 15_000,
  modelMs: 120_000,
  toolMs: 60_000,
  validateMs: 180_000,
  runMs: 1_800_000
}

/** 超时错误（由调用方按所处阶段归入模型/工具/校验/整 run） */
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TimeoutError'
  }
}

/**
 * 给任意 Promise 加超时
 *
 * @param task      被等待的任务
 * @param ms        超时毫秒
 * @param message   超时提示
 * @param onTimeout 超时回调（用于中断上游请求）
 */
export function withTimeout<T>(
  task: Promise<T>,
  ms: number,
  message: string,
  onTimeout?: () => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      onTimeout?.()
      reject(new TimeoutError(message))
    }, ms)
    task.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** 合并多个中断信号（任一触发即中断） */
export function linkSignals(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const controller = new AbortController()
  for (const signal of signals) {
    if (!signal) continue
    if (signal.aborted) {
      controller.abort()
      break
    }
    signal.addEventListener('abort', () => controller.abort(), { once: true })
  }
  return controller.signal
}

/** 合并场景覆盖与全局默认 */
export function resolveTimeouts(override?: Partial<AiTimeoutPolicy>): AiTimeoutPolicy {
  return { ...DEFAULT_TIMEOUTS, ...(override ?? {}) }
}
