import { AiBudgetTracker, measureContext } from './budget'
import { compactMessages } from './compaction'
import { buildRepairPrompt } from './diagnosis'
import { AiFailure, toFailure } from './failure'
import { resolveTools } from './registry'
import { TimeoutError, linkSignals, resolveTimeouts, withTimeout } from './timeouts'
import type {
  AiChatMessage,
  AiLoopOptions,
  AiLoopResult,
  AiPlan,
  AiStep,
  AiStepKind,
  AiStepStatus,
  AiTool,
  AiToolContext,
  AiToolDefinition,
  AiValidateItem,
  AiWorkspace
} from './types'

/** 连续工具全失败的容忍轮数（超过即判定工具侧失败并停止，避免原地打转） */
const MAX_CONSECUTIVE_TOOL_FAILURES = 3

/** 改动后未校验时最多提示次数（超过判校验失败，避免模型一直不校验地空转） */
const MAX_CHECK_PROMPTS = 3

/** 模型正文与思考的入库上限（字符）：超出截断，避免单步撑爆存储与回放渲染 */
const MAX_STEP_TEXT = 50_000

/** 工具入参快照上限（字符）：超出只保留预览，避免大参数撑爆步骤表 */
const MAX_INPUT_CHARS = 4_000

/** 内核固定系统提示（与场景无关的行为约束） */
const LOOP_SYSTEM_PROMPT = [
  '你在平台上执行生成任务。',
  '先用结构索引了解现状，再按需分段读取；不要假设未读取的内容。',
  '所有变更必须通过已提供的工具完成，不要凭空输出整份内容。',
  '完成后按场景要求执行校验工具，并根据校验结果继续修正。',
  '工具返回失败时先分析原因，不要重复完全相同的失败调用。',
  '回复用户时只说明做了什么与最终结果，不要复述工具输出全文。'
].join('\n')

/**
 * 执行一次生成任务
 * 循环边界固定在工具调用：每次模型调用产生一个 MODEL 步骤，每个工具调用产生一个 TOOL/VALIDATE/PLAN 步骤；
 * 预算只按精确 usage 扣减，估算值仅用于上下文水位
 */
export async function runAiLoop(options: AiLoopOptions): Promise<AiLoopResult> {
  const timeouts = resolveTimeouts(options.timeouts)
  const budget = new AiBudgetTracker(options.budget)
  const tools = resolveTools(options.scene, options.toolWhitelist)
  const toolMap = new Map<string, AiTool>(tools.map(tool => [tool.id, tool]))
  const toolDefinitions: AiToolDefinition[] = tools.map(tool => ({
    type: 'function',
    function: { name: tool.id, description: tool.description, parameters: tool.parameters }
  }))
  const steps: AiStep[] = []
  const controller = new AbortController()
  const abortFromOutside = () => controller.abort()
  options.signal?.addEventListener('abort', abortFromOutside, { once: true })
  if (options.signal?.aborted) {
    controller.abort()
  }
  const deadline = Date.now() + timeouts.runMs
  let seq = 0

  const emit = (step: AiStep) => options.onStep?.({ ...step })
  const startStep = (kind: AiStepKind, title: string, name?: string): AiStep => {
    const step: AiStep = {
      seq: ++seq,
      kind,
      title,
      status: 'RUNNING',
      startedAt: new Date().toISOString()
    }
    if (name) {
      step.name = name
    }
    steps.push(step)
    emit(step)
    return step
  }
  const finishStep = (step: AiStep, status: AiStepStatus, patch: Partial<AiStep> = {}) => {
    Object.assign(step, patch, { status })
    step.endedAt = new Date().toISOString()
    step.durationMs = step.startedAt ? Date.now() - new Date(step.startedAt).getTime() : undefined
    emit(step)
  }
  const buildResult = (status: AiLoopResult['status'], failCategory?: AiLoopResult['failCategory'], errorMessage?: string): AiLoopResult => ({
    status,
    stepCount: steps.length,
    inputTokens: budget.inputTokens,
    outputTokens: budget.outputTokens,
    ...(failCategory ? { failCategory } : {}),
    ...(errorMessage ? { errorMessage } : {})
  })
  const reportPlan = async (plan: AiPlan) => {
    const step = startStep('PLAN', plan.title)
    finishStep(step, 'SUCCEEDED', {
      summary: plan.items.map(item => item.title).join('；'),
      payload: plan
    })
  }

  let workspace: AiWorkspace
  try {
    workspace = options.scene.createWorkspace({
      bizId: options.bizId,
      runId: options.runId,
      signal: controller.signal,
      params: options.params,
      reportPlan
    })
  } catch (error) {
    const failure = toFailure(error, 'PLATFORM')
    options.onFailure?.(failure.category, failure.message)
    return buildResult('FAILED', failure.category, failure.message)
  }
  options.onWorkspace?.(workspace)
  const toolContext: AiToolContext = {
    sceneKey: options.scene.key,
    runId: options.runId,
    bizId: options.bizId,
    workspace,
    signal: controller.signal,
    ...(options.params ? { params: options.params } : {}),
    reportPlan
  }

  const messages: AiChatMessage[] = []
  const systemParts = [options.systemPrompt?.trim(), options.scene.describe?.()?.trim(), LOOP_SYSTEM_PROMPT].filter(Boolean)
  messages.push({ role: 'system', content: systemParts.join('\n\n') })
  //需求原文只入一次，压缩逻辑不会触碰
  messages.push({ role: 'user', content: options.requirement })

  let consecutiveToolFailures = 0
  //自愈循环：改动与校验的先后顺序决定是否强制补校验，失败项清单用于自动修复
  const validatePolicy = options.scene.validatePolicy
  const maxHealRounds = Math.max(0, validatePolicy?.maxSelfHealRounds ?? 0)
  let lastValidateSeq = 0
  let lastMutationSeq = 0
  let lastValidateOk = false
  let lastValidateItems: AiValidateItem[] = []
  let healRounds = 0
  let checkPrompts = 0
  const injectNotice = (title: string, summary: string, content: string) => {
    const notice = startStep('NOTICE', title)
    finishStep(notice, 'SUCCEEDED', { summary })
    messages.push({ role: 'user', content })
  }
  try {
    while (true) {
      if (controller.signal.aborted) {
        return buildResult('INTERRUPTED')
      }
      if (Date.now() > deadline) {
        throw new AiFailure('PLATFORM', '整次生成已超时')
      }
      if (budget.exhausted) {
        throw new AiFailure('BUDGET', 'token 预算已耗尽')
      }
      if (seq >= budget.maxSteps) {
        throw new AiFailure('BUDGET', `已达到步数上限（${budget.maxSteps}）`)
      }

      const beforeCompact = measureContext(messages).total
      const compacted = compactMessages(messages, options.compaction?.keepRecent, options.compaction?.headChars)
      const context = measureContext(compacted, beforeCompact)
      budget.setContextSize(context.total)
      options.onContext?.(context)
      const modelStep = startStep('MODEL', '模型调用')
      const round = new AbortController()
      let streamed = ''
      let reply
      try {
        reply = await withTimeout(
          options.model.stream(
            {
              modelId: options.modelId,
              messages: compacted,
              tools: toolDefinitions.length ? toolDefinitions : undefined,
              signal: linkSignals(controller.signal, round.signal)
            },
            {
              onDelta: text => {
                streamed += text
                options.onDelta?.(text)
              },
              //思考实时透传前端，并在模型步骤完成时随正文一并留痕（不进入对话消息）
              onReasoning: text => options.onReasoning?.(text),
              onOpen: () => options.onActivity?.('open'),
              onFrame: () => options.onActivity?.('frame'),
              onDone: () => options.onActivity?.('done'),
              onDisconnect: () => options.onActivity?.('disconnect')
            }
          ),
          timeouts.modelMs,
          '模型响应超时',
          () => round.abort()
        )
      } catch (error) {
        const failure = toFailure(error, 'MODEL')
        finishStep(modelStep, 'FAILED', { errorMessage: failure.message })
        throw failure
      }

      budget.addUsage(reply.usage)
      const replyContent = reply.content || streamed
      const content = truncateText(replyContent, MAX_STEP_TEXT)
      const reasoning = truncateText(reply.reasoning, MAX_STEP_TEXT)
      finishStep(modelStep, 'SUCCEEDED', {
        summary: summarize(replyContent),
        ...(reply.usage?.prompt_tokens != null ? { inputTokens: reply.usage.prompt_tokens } : {}),
        ...(reply.usage?.completion_tokens != null ? { outputTokens: reply.usage.completion_tokens } : {}),
        ...(content ? { content } : {}),
        ...(reasoning ? { reasoning } : {}),
        payload: {
          finishReason: reply.finishReason,
          toolCalls: reply.toolCalls.map(call => ({ name: call.function.name, arguments: call.function.arguments })),
          context
        }
      })

      const assistantMessage: AiChatMessage = { role: 'assistant', content: reply.content || null }
      if (reply.toolCalls.length) {
        assistantMessage.tool_calls = reply.toolCalls
      }
      messages.push(assistantMessage)

      if (reply.toolCalls.length === 0) {
        if (!validatePolicy?.requirePass) {
          return buildResult('SUCCEEDED')
        }
        //没有任何改动：纯问答或确认，直接结束
        if (!lastMutationSeq) {
          return buildResult('SUCCEEDED')
        }
        if (lastValidateSeq < lastMutationSeq) {
          if (checkPrompts >= MAX_CHECK_PROMPTS) {
            return buildResult('FAILED', 'VALIDATE', '改动后多次要求校验仍未执行，已停止')
          }
          checkPrompts += 1
          injectNotice(
            '自动复核',
            '检测到未校验的改动，已要求模型先执行校验',
            '你已对工作副本做了改动，但还没有执行校验。请立即调用校验工具确认改动可用，通过后再结束。'
          )
          continue
        }
        if (!lastValidateOk) {
          if (healRounds >= maxHealRounds) {
            return buildResult('FAILED', 'VALIDATE', `校验连续 ${healRounds} 轮未通过，已停止自动修复`)
          }
          healRounds += 1
          const repair = buildRepairPrompt(lastValidateItems)
          injectNotice(
            '自动修复',
            `第 ${healRounds} 轮自动修复：校验未通过`,
            repair || '校验未通过但未返回失败明细，请重新执行校验定位问题后再修复。'
          )
          continue
        }
        return buildResult('SUCCEEDED')
      }

      let roundHadFailure = false
      for (const call of reply.toolCalls) {
        if (controller.signal.aborted) {
          return buildResult('INTERRUPTED')
        }
        const tool = toolMap.get(call.function.name)
        const step = startStep(tool?.kind ?? 'TOOL', tool?.title ?? call.function.name, call.function.name)
        if (!tool) {
          finishStep(step, 'FAILED', { errorMessage: '工具未注册或不在白名单内' })
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: `工具 ${call.function.name} 不存在或不在白名单内，请改用已提供的工具`
          })
          roundHadFailure = true
          continue
        }

        let args: Record<string, unknown>
        try {
          args = parseArguments(call.function.arguments)
        } catch (error) {
          const message = messageOf(error)
          finishStep(step, 'FAILED', {
            errorMessage: message,
            input: { raw: truncateText(call.function.arguments, MAX_INPUT_CHARS) }
          })
          messages.push({ role: 'tool', tool_call_id: call.id, content: `工具参数不合法：${message}` })
          roundHadFailure = true
          continue
        }

        const stepInput = snapshotInput(args)
        try {
          const toolResult = await withTimeout(
            Promise.resolve(tool.execute(args, toolContext)),
            tool.kind === 'VALIDATE' ? timeouts.validateMs : timeouts.toolMs,
            `工具「${tool.title}」执行超时`
          )
          finishStep(step, toolResult.isError ? 'FAILED' : 'SUCCEEDED', {
            ...(toolResult.summary ? { summary: toolResult.summary } : { summary: summarize(toolResult.content) }),
            ...(toolResult.payload !== undefined ? { payload: toolResult.payload } : {}),
            ...(toolResult.isError ? { errorMessage: toolResult.content } : {}),
            input: stepInput
          })
          messages.push({ role: 'tool', tool_call_id: call.id, content: toolResult.content })
          if (step.kind === 'VALIDATE') {
            lastValidateSeq = step.seq
            lastValidateOk = !toolResult.isError
            lastValidateItems = extractValidateItems(toolResult.payload)
          } else if (!toolResult.isError) {
            lastMutationSeq = step.seq
          }
          if (toolResult.isError) {
            roundHadFailure = true
          }
        } catch (error) {
          const failure = toFailure(error, 'TOOL')
          finishStep(step, 'FAILED', { errorMessage: failure.message, input: stepInput })
          if (step.kind === 'VALIDATE') {
            lastValidateSeq = step.seq
            lastValidateOk = false
            lastValidateItems = []
          }
          messages.push({ role: 'tool', tool_call_id: call.id, content: `工具执行失败：${failure.message}` })
          roundHadFailure = true
        }
      }

      consecutiveToolFailures = roundHadFailure ? consecutiveToolFailures + 1 : 0
      if (consecutiveToolFailures >= MAX_CONSECUTIVE_TOOL_FAILURES) {
        throw new AiFailure('TOOL', `连续 ${MAX_CONSECUTIVE_TOOL_FAILURES} 轮工具调用失败，已停止`)
      }
    }
  } catch (error) {
    if (controller.signal.aborted) {
      return buildResult('INTERRUPTED')
    }
    if (error instanceof TimeoutError) {
      options.onFailure?.('MODEL', error.message)
      return buildResult('TIMEOUT', 'MODEL', error.message)
    }
    const failure = toFailure(error, 'MODEL')
    options.onFailure?.(failure.category, failure.message)
    return buildResult('FAILED', failure.category, failure.message)
  } finally {
    options.signal?.removeEventListener('abort', abortFromOutside)
  }
}

/** 解析工具参数（空串按空对象处理，非对象直接判参数错误） */
function parseArguments(raw: string): Record<string, unknown> {
  if (!raw || !raw.trim()) {
    return {}
  }
  const parsed: unknown = JSON.parse(raw)
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('工具参数必须是 JSON 对象')
  }
  return parsed as Record<string, unknown>
}

/** 生成步骤摘要（超长截断） */
function summarize(text: string, maxLength = 120): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  return normalized.length > maxLength ? normalized.slice(0, maxLength) + '…' : normalized
}

/** 文本入库截断（保留尾部说明，便于确认是截断而非模型少输出） */
function truncateText(text: string | undefined, limit: number): string | undefined {
  if (!text) return undefined
  return text.length > limit ? `${text.slice(0, limit)}\n…（已截断，原文 ${text.length} 字符）` : text
}

/** 工具入参快照：小参数原样保留，大参数只留预览 */
function snapshotInput(args: Record<string, unknown>): unknown {
  const text = JSON.stringify(args)
  if (text.length <= MAX_INPUT_CHARS) return args
  return { truncated: true, preview: text.slice(0, MAX_INPUT_CHARS), originalChars: text.length }
}

/** 从校验工具载荷提取分档结论（场景约定 items 字段） */
function extractValidateItems(payload: unknown): AiValidateItem[] {
  if (!payload || typeof payload !== 'object') return []
  const items = (payload as { items?: unknown }).items
  return Array.isArray(items) ? (items as AiValidateItem[]) : []
}

/** 异常消息提取 */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '未知错误')
}
