import type { AiFailCategory } from './types'

/** 失败分类的展示文案 */
export const FAILURE_LABELS: Record<AiFailCategory, string> = {
  MODEL: '模型侧失败',
  TOOL: '工具侧失败',
  VALIDATE: '校验未通过',
  PLATFORM: '平台边界失败',
  BUDGET: '预算耗尽'
}

/** 带归因分类的业务失败 */
export class AiFailure extends Error {
  constructor(
    public readonly category: AiFailCategory,
    message: string,
    public readonly detail?: unknown
  ) {
    super(message)
    this.name = 'AiFailure'
  }
}

/** 把任意异常归一到带分类的失败（已分类的原样返回） */
export function toFailure(error: unknown, category: AiFailCategory): AiFailure {
  if (error instanceof AiFailure) return error
  const message = error instanceof Error ? error.message : String(error ?? '未知错误')
  return new AiFailure(category, message, error)
}
