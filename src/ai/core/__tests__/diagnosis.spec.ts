import { describe, expect, it } from 'vitest'
import { buildContinuationContext, buildContinuationPrompt, buildRepairPrompt, buildRetryPrompt } from '../diagnosis'
import type { AiStep, AiValidateItem } from '../types'

function item(patch: Partial<AiValidateItem>): AiValidateItem {
  return { level: 'L1', ok: false, ...patch }
}

function step(patch: Partial<AiStep>): AiStep {
  return { seq: 1, kind: 'TOOL', title: '工具', status: 'SUCCEEDED', ...patch }
}

describe('buildRepairPrompt', () => {
  it('无失败项返回空串', () => {
    expect(buildRepairPrompt([item({ ok: true, message: '通过' })])).toBe('')
  })

  it('只列未通过项并带档位、路径、问题码与建议', () => {
    const prompt = buildRepairPrompt([
      item({ level: 'L2', ok: true, message: '通过' }),
      item({
        level: 'L2',
        title: '组件与属性',
        path: 'components[0].props.title',
        code: 'L2_UNKNOWN_PROP',
        message: '属性不存在',
        hint: '改为 title'
      })
    ])
    expect(prompt).toContain('[components[0].props.title]')
    expect(prompt).toContain('(L2_UNKNOWN_PROP)')
    expect(prompt).toContain('属性不存在')
    expect(prompt).toContain('建议：改为 title')
    expect(prompt).not.toContain('通过')
  })

  it('超过 20 条时归并其余数量', () => {
    const items = Array.from({ length: 23 }, (_, index) => item({ message: `问题${index}` }))
    const prompt = buildRepairPrompt(items)
    expect(prompt).toContain('问题19')
    expect(prompt).not.toContain('问题20')
    expect(prompt).toContain('其余 3 条同类问题')
  })
})

describe('buildContinuationPrompt', () => {
  it('包含上一轮需求、动作与最终校验结论', () => {
    const steps: AiStep[] = [
      step({ seq: 1, kind: 'MODEL', title: '模型调用' }),
      step({ seq: 2, kind: 'TOOL', title: '替换节点', summary: '已替换 1 处' }),
      step({ seq: 3, kind: 'VALIDATE', title: '校验', status: 'FAILED', summary: 'L2 未通过' })
    ]
    const prompt = buildContinuationPrompt('把标题改成可选', steps)
    expect(prompt).toContain('【上一轮需求】')
    expect(prompt).toContain('把标题改成可选')
    expect(prompt).toContain('#2 替换节点：已替换 1 处')
    expect(prompt).not.toContain('#1 模型调用')
    expect(prompt).toContain('【上一轮最终校验】未通过：L2 未通过')
  })

  it('动作超过 8 条只保留最近 8 条', () => {
    const steps = Array.from({ length: 12 }, (_, index) => step({ seq: index + 1, title: `动作${index + 1}` }))
    const prompt = buildContinuationPrompt('', steps)
    expect(prompt).not.toContain('#4 动作4')
    expect(prompt).toContain('#5 动作5')
    expect(prompt).toContain('#12 动作12')
  })
})

describe('buildContinuationContext', () => {
  it('交代上一轮需求、最终校验与未完成动作', () => {
    const steps: AiStep[] = [
      step({ seq: 1, kind: 'MODEL', title: '模型调用' }),
      step({ seq: 2, title: '替换节点', status: 'FAILED', errorMessage: '节点不存在' }),
      step({ seq: 3, kind: 'VALIDATE', title: '校验', summary: 'L2 通过' })
    ]
    const context = buildContinuationContext('把标题改成可选', steps)
    expect(context).toContain('【续接上下文】')
    expect(context).toContain('上一轮需求：把标题改成可选')
    expect(context).toContain('上一轮最终校验：通过：L2 通过')
    expect(context).toContain('上一轮未完成动作：替换节点（节点不存在）')
    expect(context.endsWith('本轮新增需求：')).toBe(true)
  })

  it('需求超长截断且最多列 3 条失败动作', () => {
    const steps = Array.from({ length: 5 }, (_, index) =>
      step({ seq: index + 1, title: `动作${index + 1}`, status: 'FAILED' })
    )
    const context = buildContinuationContext('需'.repeat(500), steps)
    expect(context).toContain('…')
    expect(context).not.toContain('动作2')
    expect(context).toContain('动作3')
    expect(context).toContain('动作5')
  })
})

describe('buildRetryPrompt', () => {
  it('带工具名、入参与失败原因', () => {
    const prompt = buildRetryPrompt(
      step({
        kind: 'TOOL',
        name: 'replaceNode',
        title: '替换节点',
        status: 'FAILED',
        input: { path: 'components[0]', json: { type: 'Input' } },
        errorMessage: '节点不存在'
      })
    )
    expect(prompt).toContain('替换节点')
    expect(prompt).toContain('【工具】replaceNode')
    expect(prompt).toContain('components[0]')
    expect(prompt).toContain('【失败原因】')
    expect(prompt).toContain('节点不存在')
  })

  it('超大入参截断并标注', () => {
    const prompt = buildRetryPrompt(step({ status: 'FAILED', name: 'x', input: { raw: 'a'.repeat(3000) } }))
    expect(prompt).toContain('已截断')
  })
})
