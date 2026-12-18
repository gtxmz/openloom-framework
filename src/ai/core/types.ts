/**
 * AI 生成通用层类型契约
 * 内核与场景之间只通过本文件的类型通信：通用层禁止引入任何场景专属字段，场景层单向依赖通用层
 */

import type { AiDiffHunk } from './diff'

export type { AiDiffHunk, AiDiffLine, AiDiffLineType } from './diff'

/** 运行状态（与后端 AiRunStatusEnum 对齐） */
export type AiRunStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'INTERRUPTED' | 'TIMEOUT'

/** 步骤类型（与后端 AiRunStepKindEnum 对齐）：只有工具边界产生步骤 */
export type AiStepKind = 'MODEL' | 'TOOL' | 'VALIDATE' | 'PLAN' | 'NOTICE'

/** 步骤状态（与后端 AiRunStepStatusEnum 对齐） */
export type AiStepStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED'

/** 失败分类（与后端 AiRunFailCategoryEnum 对齐）：模型侧 / 工具侧 / 校验未通过 / 平台边界 / 预算耗尽 */
export type AiFailCategory = 'MODEL' | 'TOOL' | 'VALIDATE' | 'PLATFORM' | 'BUDGET'

/** 对话消息（OpenAI 兼容协议，含工具角色） */
export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content?: string | null
  tool_calls?: AiToolCall[]
  tool_call_id?: string
  name?: string
}

/** 模型返回的工具调用（流式参数增量已在传输层聚合） */
export interface AiToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    /** 参数为 JSON 字符串（上游原样返回，解析失败由工具侧按参数错误处理） */
    arguments: string
  }
}

/** 工具定义（OpenAI function 协议） */
export interface AiToolDefinition {
  type: 'function'
  function: {
    name: string
    description?: string
    parameters: Record<string, unknown>
  }
}

/** 精确 token 用量（仅来自上游 usage 字段，估算值不得混入） */
export interface AiUsage {
  prompt_tokens?: number
  completion_tokens?: number
  total_tokens?: number
}

/** 读取区间：语义由场景解释（如源码行区间、页面节点区间） */
export interface AiReadRange {
  from?: number
  to?: number
}

/** 补丁操作：target 的语义由场景定义（锚点/路径/区间），内核只透传 */
export interface AiPatchOperation {
  op: 'replace' | 'insert' | 'delete'
  target: string
  content?: string
  reason?: string
}

/** 补丁结果 */
export interface AiPatchResult {
  ok: boolean
  summary: string
  /** 本次改动的行级差异（由场景按通用结构产出，供差异视图渲染） */
  diff?: AiDiffHunk[]
  detail?: unknown
}

/** 校验项：档位名由场景定义（如 L1~L4），内核只负责聚合与展示 */
export interface AiValidateItem {
  level: string
  title?: string
  ok: boolean
  message?: string
  /** 可机读定位（场景自定义语义，如组件路径、源码行），用于面板定位与修复提示 */
  path?: string
  /** 稳定问题码（可选，便于同类问题聚合） */
  code?: string
  /** 修复建议（可选） */
  hint?: string
  /** 严重度：错误会阻断交付，警告只提示 */
  severity?: 'error' | 'warn'
  detail?: unknown
}

/** 校验结果（多档合并为一次校验步骤） */
export interface AiValidateResult {
  ok: boolean
  items: AiValidateItem[]
}

/** 结构计划项 */
export interface AiPlanItem {
  title: string
  detail?: string
}

/** 结构计划 */
export interface AiPlan {
  title: string
  items: AiPlanItem[]
  note?: string
}

/** 工作区：内核只认这五个方法，其余能力一律由场景在内部实现 */
export interface AiWorkspace {
  /** 结构索引：让模型先看到整体结构，而不是全文 */
  index(): Promise<string> | string
  /** 按区间读取内容 */
  read(range?: AiReadRange): Promise<string> | string
  /** 定位替换：只改目标区间，不回显全文 */
  patch(edit: AiPatchOperation): Promise<AiPatchResult> | AiPatchResult
  /** 场景校验：返回分档结果 */
  validate(): Promise<AiValidateResult> | AiValidateResult
  /** 结构计划：落到时间线的计划卡 */
  presentPlan(plan: AiPlan): Promise<void> | void
  /** 定位到校验问题（可选：面板点击校验条目时调用，场景自行解释 path） */
  locate?(path: string): void
}

/** 工具执行结果 */
export interface AiToolResult {
  /** 回传给模型的文本（应尽量简短，避免上下文膨胀） */
  content: string
  /** 时间线展示用摘要 */
  summary?: string
  /**
   * 步骤载荷（JSON 可序列化）
   * 产物可应用到业务对象时，场景在载荷中标记 applyable: true 并附 diff（AiDiffHunk[]），
   * 通用面板据此提供差异视图与应用入口，不感知场景类型
   */
  payload?: unknown
  /** 是否业务失败（仍会回传模型，但标记步骤失败） */
  isError?: boolean
}

/** 工具执行上下文 */
export interface AiToolContext {
  sceneKey: string
  runId: string
  bizId: string
  workspace: AiWorkspace
  signal: AbortSignal
  /** 场景自定义参数（与 AiLoopOptions.params 同源，如面板预选的业务 id） */
  params?: Record<string, unknown>
  /** 上报结构计划（场景的 presentPlan 实现内部调用） */
  reportPlan(plan: AiPlan): Promise<void>
}

/** 工具：代码注册（不建表），由所属场景声明并按场景白名单过滤 */
export interface AiTool {
  /** 全局唯一工具 id（白名单按此匹配） */
  id: string
  /** 展示名 */
  title: string
  /** 供模型理解的说明 */
  description: string
  /** 参数 JSON Schema */
  parameters: Record<string, unknown>
  /** 该工具产生的步骤类型（默认 TOOL；校验类工具置为 VALIDATE） */
  kind?: AiStepKind
  execute(args: Record<string, unknown>, ctx: AiToolContext): Promise<AiToolResult> | AiToolResult
}

/** 场景上下文：由挂载方（编辑页）提供，内核补齐回调 */
export interface AiSceneContext {
  /** 业务对象 id（字符串形式，避免雪花精度丢失） */
  bizId: string
  runId: string
  signal: AbortSignal
  /** 场景自定义参数（如草稿 id），由挂载方传入 */
  params?: Record<string, unknown>
  /** 上报结构计划到时间线 */
  reportPlan(plan: AiPlan): Promise<void>
}

/** 场景范围预选（面板输入区上方的选择器，如「目标业务」） */
export interface AiSceneScope {
  /** 选择器标题 */
  label: string
  /** 候选值（通常来自业务接口，按需异步加载） */
  options(): Promise<Array<{ label: string; value: string }>>
  /** 选中后追加到系统提示词的约束说明（由选中值生成） */
  hint?(label: string, value: string): string
}

/** 场景定义：场景层注册后由内核按 sceneKey 取出 */
export interface AiScene {
  /** 场景键（须与 sys_ai_scene.sceneKey 一致） */
  key: string
  /** 展示名 */
  title: string
  /** 该场景注册的工具（白名单为空时全部可用） */
  tools: AiTool[]
  /** 可选：面板范围预选（声明后输入框上方出现选择器，选中值以 scopeBusinessId 进入场景参数） */
  scope?: AiSceneScope
  /** 创建场景工作区 */
  createWorkspace(ctx: AiSceneContext): AiWorkspace
  /** 场景级行为说明（追加到系统提示词） */
  describe?(): string
  /**
   * 提示词版本：describe() 建议以【key@版本】标记开头，
   * 面板据此判断库中提示词落后，落后时自动刷新（用户完全自定义的提示词不覆盖）
   */
  promptVersion?: number
  /**
   * 交付校验策略：开启 requirePass 后，模型停止调用工具时会先补校验；
   * 校验未通过则自动追加一轮修复，超过 maxSelfHealRounds 判 VALIDATE 失败
   */
  validatePolicy?: { requirePass?: boolean; maxSelfHealRounds?: number }
  /**
   * 场景建议的压缩策略：库中 policyJson 未显式配置时作为默认值；
   * 显式配置优先（面板会提示低于建议值的项，由用户到场景管理页调整）
   */
  defaultCompaction?: { keepRecent?: number; headChars?: number }
}

/** 前端时间线步骤（与 sys_ai_run_step 同构） */
export interface AiStep {
  seq: number
  kind: AiStepKind
  name?: string
  title: string
  summary?: string
  payload?: unknown
  status: AiStepStatus
  startedAt?: string
  endedAt?: string
  durationMs?: number
  /** 精确 usage（仅模型步骤） */
  inputTokens?: number
  outputTokens?: number
  errorMessage?: string
  /** 模型轮次下标（前端渲染用：MODEL 步骤按出现顺序从 0 递增） */
  roundIndex?: number
  /** 生成轮次序号（前端渲染用：同一 run 内的步骤相同，跨 run 递增；不参与入库） */
  runNo?: number
  /** 工具调用入参（仅工具步骤，超长已截断） */
  input?: unknown
  /** 模型正文全文（仅模型步骤，超长已截断） */
  content?: string
  /** 模型思考全文（仅模型步骤，超长已截断） */
  reasoning?: string
}

/** 模型流式请求 */
export interface AiModelRequest {
  modelId: string
  messages: AiChatMessage[]
  tools?: AiToolDefinition[]
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
}

/** 模型能力信息（代理端点首帧下发） */
export interface AiModelMeta {
  modelId: string
  modelName?: string
  contextWindow?: number | null
  supportTools?: boolean
  supportStream?: boolean
}

/** 模型流式回调 */
export interface AiModelStreamHandlers {
  onDelta?(text: string): void
  onReasoning?(text: string): void
  /** 收到代理端点心跳（连接正常的活性信号） */
  onPing?(): void
  /** 首帧模型能力信息 */
  onMeta?(meta: AiModelMeta): void
  /** 连接建立 */
  onOpen?(): void
  /** 收到任意上游帧（用于刷新最后事件时间） */
  onFrame?(): void
  /** 正常收到结束帧 */
  onDone?(): void
  /** 未收到结束帧即断开（连接中断） */
  onDisconnect?(): void
}

/** 模型流式结果 */
export interface AiModelStreamResult {
  content: string
  reasoning?: string
  toolCalls: AiToolCall[]
  usage?: AiUsage
  finishReason?: string
}

/** 模型客户端（传输层实现，内核只依赖该接口） */
export interface AiModelClient {
  stream(request: AiModelRequest, handlers?: AiModelStreamHandlers): Promise<AiModelStreamResult>
}

/** 四层超时策略（均可被场景策略覆盖） */
export interface AiTimeoutPolicy {
  /** 心跳间隔（后端 ping 之外的本地活性判断） */
  heartbeatMs: number
  /** 单次模型调用无事件超时 */
  modelMs: number
  /** 单次工具执行超时 */
  toolMs: number
  /** 单次校验超时 */
  validateMs: number
  /** 整 run 超时 */
  runMs: number
}

/** 上下文分类构成（估算值，仅用于展示与水位） */
export interface AiContextBreakdown {
  /** 系统提示词 */
  system: number
  /** 用户需求原文 */
  requirement: number
  /** 助手回复 */
  assistant: number
  /** 工具结果 */
  toolResult: number
  /** 压缩后实际入模总量 */
  total: number
  /** 压缩前总量 */
  beforeCompact: number
  /** 压缩节省（beforeCompact - total） */
  savedByCompact: number
}

/** 预算：只按精确 usage 扣减；估算值仅用于展示与水位 */
export interface AiBudgetConfig {
  /** 步数上限 */
  maxSteps: number
  /** 整 run token 上限（空表示不限） */
  maxTokens?: number | null
  /** 上下文窗口（空表示未知，不显示水位） */
  contextWindow?: number | null
}

/** 循环活动信号：连接状态与最后事件时间分两个维度，断网不进入疑似卡住 */
export type AiActivityState = 'open' | 'frame' | 'done' | 'disconnect'

/** 循环配置 */
export interface AiLoopOptions {
  scene: AiScene
  model: AiModelClient
  modelId: string
  runId: string
  bizId: string
  /** 用户需求原文（永不压缩） */
  requirement: string
  /** 场景系统提示词（来自 sys_ai_scene） */
  systemPrompt?: string
  /** 工具白名单（来自 sys_ai_scene，空表示该场景全部工具可用） */
  toolWhitelist?: string | null
  budget: AiBudgetConfig
  timeouts?: Partial<AiTimeoutPolicy>
  /** 工具边界压缩参数（保留最近条数与较早工具结果字数） */
  compaction?: { keepRecent: number; headChars: number }
  /** 场景自定义参数 */
  params?: Record<string, unknown>
  signal?: AbortSignal
  /** 步骤事件（新增或更新） */
  onStep?(step: AiStep): void
  /** 模型增量文本 */
  onDelta?(text: string): void
  /** 模型思考增量（实时展示；模型步骤完成时随正文一并留痕，不进入对话消息） */
  onReasoning?(text: string): void
  /** 失败分类上报 */
  onFailure?(category: AiFailCategory, message: string): void
  /** 上下文分类构成上报（每次模型调用前） */
  onContext?(breakdown: AiContextBreakdown): void
  /** 工作区就绪回调（面板保存引用后可用于校验问题定位） */
  onWorkspace?(workspace: AiWorkspace): void
  /** 模型调用活动信号（连接打开/收到帧/正常结束/断开） */
  onActivity?(state: AiActivityState): void
}

/** 循环结果 */
export interface AiLoopResult {
  status: AiRunStatus
  /** 本次运行产生的步骤数 */
  stepCount: number
  inputTokens: number
  outputTokens: number
  failCategory?: AiFailCategory
  errorMessage?: string
}
