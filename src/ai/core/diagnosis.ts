import type { AiStep, AiValidateItem } from './types'

/** 续跑提示中保留的上一轮动作条数 */
const MAX_ACTIONS = 8
/** 续跑提示中保留的上一轮需求长度 */
const MAX_PREV_PROMPT = 600
/** 自动续接上下文中保留的上一轮需求长度 */
const MAX_CONTEXT_PREV_PROMPT = 400
/** 自动续接上下文中最多列出的上一轮失败动作条数 */
const MAX_CONTEXT_FAILURES = 3
/** 修复提示中最多列出的失败项条数 */
const MAX_REPAIR_ITEMS = 20

/**
 * 构造续跑需求
 * <p>当前工作副本已是最新，不做全量消息重放，只用上一轮需求、已完成动作与最终校验结论交代上下文。</p>
 *
 * @param previousPrompt 上一轮需求原文
 * @param steps          上一轮已落库步骤
 * @returns 追加到输入框的续跑需求
 */
export function buildContinuationPrompt(previousPrompt: string, steps: AiStep[]): string {
  const lines: string[] = ['在上一轮生成结果的基础上继续修改（当前工作副本已包含上一轮改动，不要从头重做）。']
  const prev = (previousPrompt ?? '').trim()
  if (prev) {
    lines.push('', '【上一轮需求】', prev.length > MAX_PREV_PROMPT ? `${prev.slice(0, MAX_PREV_PROMPT)}…` : prev)
  }
  const actions = steps
    .filter(step => step.kind !== 'MODEL' && !!step.title)
    .slice(-MAX_ACTIONS)
    .map(step => `- #${step.seq} ${step.title}${step.status === 'FAILED' ? '（失败）' : ''}${step.summary ? `：${step.summary}` : ''}`)
  if (actions.length) {
    lines.push('', '【上一轮动作】', ...actions)
  }
  const lastValidate = [...steps].reverse().find(step => step.kind === 'VALIDATE')
  if (lastValidate) {
    const result = lastValidate.status === 'FAILED' ? '未通过' : '通过'
    lines.push('', `【上一轮最终校验】${result}${lastValidate.summary ? `：${lastValidate.summary}` : ''}`)
  }
  lines.push('', '请只针对本次新增需求做最小改动。')
  return lines.join('\n')
}

/**
 * 构造自动续接上下文
 * <p>同一面板连续发起时拼在本轮需求之前：只交代上一轮需求要点、最终校验结论与未完成动作，
 * 不做全量消息重放（当前工作副本已是最新）。与 {@link buildContinuationPrompt} 的区别：
 * 后者是回填到输入框的完整续跑需求，本函数是本轮需求的上下文前缀。</p>
 *
 * @param previousPrompt 上一轮需求原文
 * @param steps          上一轮已落库步骤
 * @returns 拼接到本轮需求开头的上下文（以「本轮新增需求：」结尾）
 */
export function buildContinuationContext(previousPrompt: string, steps: AiStep[]): string {
  const lines: string[] = ['【续接上下文】当前工作副本已包含上一轮改动，本轮不要从头重做。']
  const prev = (previousPrompt ?? '').trim()
  if (prev) {
    lines.push(`上一轮需求：${prev.length > MAX_CONTEXT_PREV_PROMPT ? `${prev.slice(0, MAX_CONTEXT_PREV_PROMPT)}…` : prev}`)
  }
  const lastValidate = [...steps].reverse().find(step => step.kind === 'VALIDATE')
  if (lastValidate) {
    const result = lastValidate.status === 'FAILED' ? '未通过' : '通过'
    lines.push(`上一轮最终校验：${result}${lastValidate.summary ? `：${lastValidate.summary}` : ''}`)
  }
  const failures = steps.filter(step => step.kind !== 'MODEL' && step.status === 'FAILED').slice(-MAX_CONTEXT_FAILURES)
  failures.forEach(step => {
    lines.push(`上一轮未完成动作：${step.title}${step.errorMessage ? `（${step.errorMessage}）` : ''}`)
  })
  lines.push('', '本轮新增需求：')
  return lines.join('\n')
}

/**
 * 构造「让 AI 修复」需求
 * <p>只列未通过项（档位 + 路径 + 问题码 + 描述），最多 20 条，其余按数量归并。</p>
 *
 * @param items 最近一次校验结果
 * @returns 可直接作为需求的文本；无失败项时返回空串
 */
export function buildRepairPrompt(items: AiValidateItem[]): string {
  const failed = items.filter(item => !item.ok)
  if (!failed.length) return ''
  const lines = ['请修复以下校验问题，修复后再次执行校验：']
  failed.slice(0, MAX_REPAIR_ITEMS).forEach(item => {
    const path = item.path ? `[${item.path}] ` : ''
    const code = item.code ? `(${item.code}) ` : ''
    const hint = item.hint ? `（建议：${item.hint}）` : ''
    lines.push(`- ${path}${code}${item.level}${item.title ? ` ${item.title}` : ''}：${item.message ?? '未通过'}${hint}`)
  })
  if (failed.length > MAX_REPAIR_ITEMS) {
    lines.push(`- 其余 ${failed.length - MAX_REPAIR_ITEMS} 条同类问题`)
  }
  return lines.join('\n')
}

/**
 * 构造单步重试需求
 * <p>以失败步骤的工具名、上次入参和错误为上下文做最小续跑；当前工作副本已保留改动。</p>
 *
 * @param step 失败的步骤
 * @returns 可直接作为需求的文本
 */
export function buildRetryPrompt(step: AiStep): string {
  const title = step.title || step.name || '工具'
  const lines = [`请重试失败的步骤「${title}」（当前工作副本保留已有改动，不要从头重做）。`]
  if (step.name) {
    lines.push('', `【工具】${step.name}`)
  }
  if (step.input !== undefined) {
    const text = JSON.stringify(step.input, null, 2)
    lines.push('', '【上次入参】', '```json', text.length > 2000 ? `${text.slice(0, 2000)}\n…（已截断）` : text, '```')
  }
  if (step.errorMessage) {
    lines.push('', '【失败原因】', step.errorMessage)
  }
  lines.push('', '请修正参数后重试该工具。')
  return lines.join('\n')
}
