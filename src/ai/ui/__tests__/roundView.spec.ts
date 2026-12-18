import { describe, expect, it } from 'vitest'
import { bindRoundIndexes, createRound, roundsFromSteps } from '../roundView'
import type { AiStep } from '@/ai/core/types'

function step(patch: Partial<AiStep>): AiStep {
  return { seq: 1, kind: 'MODEL', title: '模型调用', status: 'SUCCEEDED', ...patch }
}

describe('bindRoundIndexes', () => {
  it('只给模型步骤按出现顺序编号', () => {
    const steps: AiStep[] = [
      step({ seq: 1 }),
      step({ seq: 2, kind: 'TOOL', title: '工具' }),
      step({ seq: 3 }),
      step({ seq: 4, kind: 'NOTICE', title: '自动复核' }),
      step({ seq: 5 })
    ]
    bindRoundIndexes(steps)
    expect(steps[0].roundIndex).toBe(0)
    expect(steps[2].roundIndex).toBe(1)
    expect(steps[4].roundIndex).toBe(2)
    expect(steps[1].roundIndex).toBeUndefined()
    expect(steps[3].roundIndex).toBeUndefined()
  })

  it('重复调用按当前位置重新编号', () => {
    const steps: AiStep[] = [step({ seq: 1 }), step({ seq: 2 })]
    steps[0].roundIndex = 9
    bindRoundIndexes(steps)
    expect(steps.map(item => item.roundIndex)).toEqual([0, 1])
  })
})

describe('roundsFromSteps', () => {
  it('从模型步骤重建正文与思考', () => {
    const rounds = roundsFromSteps([
      step({ seq: 1, content: '正文一', reasoning: '思考一' }),
      step({ seq: 2, kind: 'TOOL', title: '工具' }),
      step({ seq: 3, content: '正文二' })
    ])
    expect(rounds).toHaveLength(2)
    expect(rounds[0]).toEqual({
      text: '正文一',
      renderText: '正文一',
      reasoning: '思考一',
      reasoningRender: '思考一',
      reasoningCollapsed: false
    })
    expect(rounds[1].text).toBe('正文二')
    expect(rounds[1].reasoning).toBe('')
  })
})

describe('createRound', () => {
  it('新轮次默认展开思考', () => {
    expect(createRound()).toEqual({
      text: '',
      renderText: '',
      reasoning: '',
      reasoningRender: '',
      reasoningCollapsed: false
    })
  })
})
