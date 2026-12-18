import type { AiReadRange, AiValidateItem } from '@/ai/core/types'

/** 行号化文本（1 起始闭区间，与在线组件场景同口径） */
export function withLineNumbers(
  source: string,
  range?: AiReadRange
): { text: string; from: number; to: number; total: number } {
  const lines = source.split(/\r?\n/)
  const total = lines.length
  const from = Math.max(1, Math.min(range?.from ?? 1, total || 1))
  const to = Math.max(from, Math.min(range?.to ?? (total || 1), total || 1))
  const text = lines
    .slice(from - 1, to)
    .map((line, index) => `${from + index} | ${line}`)
    .join('\n')
  return { text, from, to, total }
}

/**
 * 校验结论转回给模型的文本
 * <p>问题在前置 [路径]，模型可直接按路径定位修正，无需再描述组件层级。</p>
 *
 * @param items 分档校验结果
 * @returns 逐行文本
 */
export function formatValidateItems(items: AiValidateItem[]): string {
  return items
    .map(item => {
      const path = item.path ? `[${item.path}] ` : ''
      const isWarn = item.severity === 'warn'
      const result = isWarn ? `提醒：${item.message ?? ''}` : item.ok ? '通过' : (item.message ?? '未通过')
      const hint = item.hint && (!item.ok || isWarn) ? `（建议：${item.hint}）` : ''
      return `${path}${item.level} ${item.title ?? ''}：${result}${hint}`
    })
    .join('\n')
}
