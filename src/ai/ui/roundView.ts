import type { AiStep } from '@/ai/core/types'

/** 模型轮次渲染视图：text/reasoning 为流式缓冲，renderXxx 为节流后的渲染文本 */
export interface AiRoundView {
  text: string
  renderText: string
  reasoning: string
  reasoningRender: string
  reasoningCollapsed: boolean
}

/** 空轮次（新增模型步骤时占位） */
export function createRound(): AiRoundView {
  return { text: '', renderText: '', reasoning: '', reasoningRender: '', reasoningCollapsed: false }
}

/** 按步骤出现顺序给模型步骤补轮次下标（调用方需保证 steps 按 seq 升序） */
export function bindRoundIndexes(steps: AiStep[]): void {
  let index = 0
  for (const step of steps) {
    if (step.kind === 'MODEL') {
      step.roundIndex = index
      index += 1
    }
  }
}

/** 从已落库步骤重建轮次视图（历史回放与实时渲染同构） */
export function roundsFromSteps(steps: AiStep[]): AiRoundView[] {
  return steps
    .filter(step => step.kind === 'MODEL')
    .map(step => {
      const content = step.content ?? ''
      const reasoning = step.reasoning ?? ''
      return {
        text: content,
        renderText: content,
        reasoning,
        reasoningRender: reasoning,
        reasoningCollapsed: false
      }
    })
}
