import { describe, expect, it } from 'vitest'
import { runAiLoop } from '../loop'
import type {
  AiChatMessage,
  AiModelClient,
  AiModelRequest,
  AiModelStreamResult,
  AiScene,
  AiStep,
  AiTool,
  AiToolResult,
  AiValidateItem
} from '../types'

const timeouts = { runMs: 60000, modelMs: 60000, toolMs: 60000, validateMs: 60000 }

function patchTool(): AiTool {
  return {
    id: 'patch',
    title: '替换节点',
    description: '替换节点',
    parameters: { type: 'object', properties: {} },
    kind: 'TOOL',
    execute: (): AiToolResult => ({ content: '已替换', summary: '已替换 1 处' })
  }
}

function validateTool(readItems: () => AiValidateItem[]): AiTool {
  return {
    id: 'validate',
    title: '校验',
    description: '执行校验',
    parameters: { type: 'object', properties: {} },
    kind: 'VALIDATE',
    execute: (): AiToolResult => {
      const items = readItems()
      const failed = items.filter(item => !item.ok)
      return {
        content: failed.map(item => `[${item.path ?? ''}] ${item.message ?? ''}`).join('\n') || '全部通过',
        summary: failed.length ? '存在未通过项' : '全部通过',
        payload: { items },
        ...(failed.length ? { isError: true } : {})
      }
    }
  }
}

function sceneOf(patch: Partial<AiScene> = {}): AiScene {
  return {
    key: 'test',
    title: '测试场景',
    tools: [patchTool(), validateTool(() => [])],
    createWorkspace: () => ({
      index: () => '',
      read: () => '',
      patch: () => ({ ok: true, summary: '' }),
      validate: () => ({ ok: true, items: [] }),
      presentPlan: () => undefined
    }),
    validatePolicy: { requirePass: true, maxSelfHealRounds: 3 },
    ...patch
  }
}

let callSeq = 0

function toolReply(name: string, args: Record<string, unknown> = {}): AiModelStreamResult {
  callSeq += 1
  return {
    content: '',
    toolCalls: [{ id: `call_${callSeq}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
    finishReason: 'tool_calls'
  }
}

function finalReply(content = '完成'): AiModelStreamResult {
  return { content, toolCalls: [], finishReason: 'stop' }
}

function modelOf(replies: AiModelStreamResult[], seen?: AiChatMessage[][]): AiModelClient {
  let index = 0
  return {
    stream: async (request: AiModelRequest) => {
      seen?.push(request.messages)
      const reply = replies[index]
      index += 1
      if (!reply) throw new Error('模型无更多预设回复')
      return reply
    }
  }
}

async function run(
  replies: AiModelStreamResult[],
  options: { scene?: AiScene; seen?: AiChatMessage[][]; onStep?: (step: AiStep) => void } = {}
) {
  return runAiLoop({
    scene: options.scene ?? sceneOf(),
    model: modelOf(replies, options.seen),
    modelId: 'm',
    runId: 'r1',
    bizId: 'b1',
    requirement: '改标题',
    budget: { maxSteps: 50 },
    timeouts,
    ...(options.onStep ? { onStep: options.onStep } : {})
  })
}

function lastUserContent(messages: AiChatMessage[]): string {
  const last = [...messages].reverse().find(message => message.role === 'user')
  return last?.content ?? ''
}

describe('runAiLoop 正文与思考留痕', () => {
  it('模型正文与思考写入步骤，并携带上下文分段', () => {
    const steps: AiStep[] = []
    return run([finalReply('这是最终结果')], { onStep: step => steps.push({ ...step }) }).then(result => {
      const modelStep = steps.filter(step => step.kind === 'MODEL').at(-1)
      expect(result.status).toBe('SUCCEEDED')
      expect(modelStep?.content).toBe('这是最终结果')
      expect(modelStep?.reasoning).toBeUndefined()
      const payload = modelStep?.payload as { context?: { total: number; system: number } }
      expect(payload.context?.total).toBeGreaterThan(0)
      expect(payload.context?.system).toBeGreaterThan(0)
    })
  })

  it('思考原文随模型步骤留痕', async () => {
    const steps: AiStep[] = []
    await run([{ content: '结果', reasoning: '先看结构索引', toolCalls: [], finishReason: 'stop' }], {
      onStep: step => steps.push({ ...step })
    })
    expect(steps.filter(step => step.kind === 'MODEL').at(-1)?.reasoning).toBe('先看结构索引')
  })

  it('超长正文截断到 50000 字符并标注', async () => {
    const steps: AiStep[] = []
    await run([finalReply('x'.repeat(50001))], { onStep: step => steps.push({ ...step }) })
    const content = steps.filter(step => step.kind === 'MODEL').at(-1)?.content ?? ''
    expect(content.startsWith('x'.repeat(50000))).toBe(true)
    expect(content).toContain('已截断，原文 50001 字符')
  })
})

describe('runAiLoop 工具入参快照', () => {
  it('小参数原样保留', async () => {
    const steps: AiStep[] = []
    await run([toolReply('patch', { path: 'components[0]' }), finalReply()], {
      scene: sceneOf({ validatePolicy: undefined }),
      onStep: step => steps.push({ ...step })
    })
    const toolStep = steps.find(step => step.kind === 'TOOL' && step.status === 'SUCCEEDED')
    expect(toolStep?.input).toEqual({ path: 'components[0]' })
  })

  it('大参数只保留预览并标记截断', async () => {
    const steps: AiStep[] = []
    await run([toolReply('patch', { raw: 'a'.repeat(5000) }), finalReply()], {
      scene: sceneOf({ validatePolicy: undefined }),
      onStep: step => steps.push({ ...step })
    })
    const input = steps.find(step => step.kind === 'TOOL' && step.status === 'SUCCEEDED')?.input as {
      truncated: boolean
      originalChars: number
    }
    expect(input.truncated).toBe(true)
    expect(input.originalChars).toBeGreaterThan(4000)
  })
})

describe('runAiLoop 自愈分支', () => {
  it('没有任何改动时直接成功', async () => {
    const result = await run([finalReply('无需改动')])
    expect(result.status).toBe('SUCCEEDED')
    expect(result.failCategory).toBeUndefined()
  })

  it('有未校验改动时注入复核提示，校验通过后成功', async () => {
    const seen: AiChatMessage[][] = []
    const steps: AiStep[] = []
    const result = await run([toolReply('patch'), finalReply(), toolReply('validate'), finalReply()], {
      seen,
      onStep: step => steps.push({ ...step })
    })
    expect(result.status).toBe('SUCCEEDED')
    expect(steps.some(step => step.kind === 'NOTICE' && step.title === '自动复核')).toBe(true)
    expect(lastUserContent(seen[1])).toContain('还没有执行校验')
  })

  it('校验未通过时注入带路径的修复提示，修复后通过', async () => {
    const seen: AiChatMessage[][] = []
    const steps: AiStep[] = []
    let validateRuns = 0
    const scene = sceneOf({
      tools: [
        patchTool(),
        validateTool(() => {
          validateRuns += 1
          return [
            {
              level: 'L2',
              ok: validateRuns >= 2,
              path: 'components[0].props.title',
              code: 'L2_UNKNOWN_PROP',
              message: '属性不存在'
            }
          ]
        })
      ]
    })
    const result = await run(
      [
        toolReply('patch'),
        finalReply(),
        toolReply('validate'),
        finalReply(),
        toolReply('patch'),
        toolReply('validate'),
        finalReply()
      ],
      { scene, seen, onStep: step => steps.push({ ...step }) }
    )
    expect(result.status).toBe('SUCCEEDED')
    expect(steps.some(step => step.kind === 'NOTICE' && step.title === '自动修复')).toBe(true)
    expect(lastUserContent(seen[4])).toContain('[components[0].props.title]')
    expect(lastUserContent(seen[4])).toContain('L2_UNKNOWN_PROP')
  })

  it('修复轮数超过上限时以 VALIDATE 分类失败', async () => {
    const scene = sceneOf({
      validatePolicy: { requirePass: true, maxSelfHealRounds: 1 },
      tools: [
        patchTool(),
        validateTool(() => [{ level: 'L2', ok: false, path: 'components[0]', message: '未通过' }])
      ]
    })
    const result = await run([toolReply('patch'), finalReply(), toolReply('validate'), finalReply(), finalReply()], {
      scene
    })
    expect(result.status).toBe('FAILED')
    expect(result.failCategory).toBe('VALIDATE')
    expect(result.errorMessage).toContain('自动修复')
  })

  it('多次提示后仍不校验则以 VALIDATE 分类失败', async () => {
    const result = await run([toolReply('patch'), finalReply(), finalReply(), finalReply(), finalReply()])
    expect(result.status).toBe('FAILED')
    expect(result.failCategory).toBe('VALIDATE')
    expect(result.errorMessage).toContain('仍未执行')
  })
})
