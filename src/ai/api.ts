import http from '@/api'
import type { PageResult } from '@/api/interface'
import type { AiFailCategory, AiRunStatus, AiStepKind, AiStepStatus } from './core/types'

/** 场景配置版本状态 */
export type AiSceneStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

/** 场景版本列表项 */
export interface AiSceneVersionItem {
  id: string
  sceneId: string
  sceneKey: string
  version: number
  status: AiSceneStatus
  createTime?: string
  /** 是否为当前场景指向的版本 */
  current?: boolean
}

/** 场景配置（sys_ai_scene） */
export interface AiSceneConfig {
  id?: string
  sceneKey: string
  name: string
  description?: string
  /** 默认对话模型 id */
  modelId: string
  /** 系统提示词（详情接口返回） */
  systemPrompt?: string
  /** 步数上限（空则用全局默认） */
  maxSteps?: number | null
  /** token 上限（空则不限） */
  maxTokensPerRun?: number | null
  /** 工具白名单（逗号分隔工具 id，空表示全部可用） */
  toolWhitelist?: string | null
  /** 策略覆盖 JSON（详情接口返回） */
  policyJson?: string | null
  enabled?: boolean
  /** 当前版本号 */
  version?: number
  /** 当前配置状态（DRAFT=有未发布改动，PUBLISHED=与已发布版本一致） */
  status?: AiSceneStatus
  /** 当前生效的已发布版本号（无已发布版本时为空） */
  publishedVersion?: number | null
  /** 版本表最大版本号（无版本记录时为 0） */
  latestVersion?: number | null
  /** 最新版本是否为未发布草稿 */
  hasDraft?: boolean
  createTime?: string
}

/** 创建生成任务的出参（含场景策略与模型能力） */
export interface AiRunStart {
  runId: string
  sceneKey: string
  bizType: string
  bizId: string
  modelId: string
  modelName?: string
  systemPrompt?: string
  maxSteps?: number | null
  maxTokensPerRun?: number | null
  toolWhitelist?: string | null
  policyJson?: string | null
  contextWindow?: number | null
  supportTools?: boolean
  supportStream?: boolean
  /** 父任务 id（续跑时指向上一轮任务） */
  parentRunId?: string
  /** 续跑层级（首轮为 1） */
  sequence?: number
}

/** 步骤上报项（按 runId + seq 幂等） */
export interface AiRunStepSave {
  seq: number
  kind: AiStepKind
  name?: string
  title?: string
  summary?: string
  /** 载荷 JSON 字符串 */
  payload?: string
  status?: AiStepStatus
  startedAt?: string
  endedAt?: string
  durationMs?: number
  inputTokens?: number
  outputTokens?: number
  errorMessage?: string
  /** 模型正文（仅 MODEL 步骤，已截断） */
  content?: string
  /** 模型思考（仅 MODEL 步骤，已截断） */
  reasoning?: string
  /** 工具入参快照（仅 TOOL 步骤，JSON 字符串，超长已截断） */
  input?: string
}

/** 任务结束入参 */
export interface AiRunFinish {
  runId: string
  status: Exclude<AiRunStatus, 'RUNNING'>
  stepCount?: number
  inputTokens?: number
  outputTokens?: number
  failCategory?: AiFailCategory
  errorMessage?: string
}

/** 任务列表项 */
export interface AiRunItem {
  id: string
  sceneKey: string
  bizType: string
  bizId: string
  prompt?: string
  modelId: string
  modelName?: string
  status: AiRunStatus
  stepCount: number
  inputTokens: number
  outputTokens: number
  startedAt?: string
  endedAt?: string
  failCategory?: AiFailCategory
  errorMessage?: string
  /** 发起时场景的已发布版本号 */
  sceneVersion?: number
  /** 父任务 id（续跑时指向上一轮任务） */
  parentRunId?: string
  /** 最后活动时间 */
  lastActiveAt?: string
  /** 是否疑似失效（执行中但长时间无活动，由后端判定） */
  stale?: boolean
  createTime?: string
}

/** 步骤列表项 */
export interface AiRunStepItem {
  seq: number
  kind: AiStepKind
  name?: string
  title?: string
  summary?: string
  payload?: string
  status?: AiStepStatus
  startedAt?: string
  endedAt?: string
  durationMs?: number
  inputTokens?: number
  outputTokens?: number
  errorMessage?: string
  /** 模型正文（仅 MODEL 步骤，已截断） */
  content?: string
  /** 模型思考（仅 MODEL 步骤，已截断） */
  reasoning?: string
  /** 工具入参快照（仅 TOOL 步骤，JSON 字符串，超长已截断） */
  inputPayload?: string
}

/** 任务详情 */
export interface AiRunDetail extends AiRunItem {
  steps: AiRunStepItem[]
}

/** 运行统计总览 */
export interface AiRunStatsSummary {
  /** 任务总数（含执行中） */
  total: number
  running: number
  succeeded: number
  failed: number
  timeout: number
  interrupted: number
  /** 成功率（成功 / 已结束任务，执行中不计入分母） */
  successRate: number
  /** 平均步数 */
  avgSteps: number
  /** 平均耗时毫秒（仅已结束任务） */
  avgDurationMs: number
  inputTokens: number
  outputTokens: number
}

/** 运行统计状态分布项 */
export interface AiRunStatsStatus {
  status: AiRunStatus
  count: number
  /** 占任务总数比例 */
  rate: number
}

/** 运行统计场景分布项 */
export interface AiRunStatsScene {
  sceneKey: string
  count: number
  succeeded: number
  successRate: number
  avgSteps: number
  avgDurationMs: number
}

/** 运行统计失败归因分布项 */
export interface AiRunStatsFail {
  failCategory: AiFailCategory
  count: number
  /** 占全部有归因任务的比例 */
  rate: number
}

/** 运行统计按天趋势项 */
export interface AiRunStatsDaily {
  /** yyyy-MM-dd */
  day: string
  total: number
  succeeded: number
  /** 含超时与中断 */
  failed: number
  successRate: number
  avgDurationMs: number
}

/** 运行统计结果 */
export interface AiRunStats {
  summary: AiRunStatsSummary
  statusStats: AiRunStatsStatus[]
  sceneStats: AiRunStatsScene[]
  failStats: AiRunStatsFail[]
  dailyStats: AiRunStatsDaily[]
}

/** 运行统计查询条件 */
export interface AiRunStatsParams {
  /** 开始时间（YYYY-MM-DD HH:mm:ss，空则默认最近 7 天） */
  startTime?: string
  /** 结束时间（YYYY-MM-DD HH:mm:ss，空则默认当前时间） */
  endTime?: string
  /** 场景键（空则统计全部场景） */
  sceneKey?: string
}

/** 分页查询条件 */
export interface AiRunPageParams extends ReqPage {
  sceneKey?: string
  bizType?: string
  bizId?: string
  status?: AiRunStatus
  /** 排序条件（prop + asc，与后端 TableSort 对应） */
  sortParam?: { prop: string; asc: boolean }
}

/** AI生成任务与场景接口（开发者工具，超管口径） */
export const aiGenApi = () => {
  return {
    createRun: (params: {
      sceneKey: string
      bizType: string
      bizId: string
      prompt: string
      modelId?: string
      parentRunId?: string
    }) => {
      return http.post<AiRunStart>('/aiRun/create', params)
    },
    saveSteps: (runId: string, steps: AiRunStepSave[]) => {
      return http.post('/aiRun/saveSteps', { runId, steps })
    },
    finishRun: (params: AiRunFinish) => {
      return http.post('/aiRun/finish', params)
    },
    getRun: (id: string) => {
      return http.post<AiRunDetail>('/aiRun/get', { id })
    },
    listRuns: (params: AiRunPageParams) => {
      return http.post<PageResult<AiRunItem>>('/aiRun/list', params)
    },
    lastInterrupted: (params: { sceneKey: string; bizType: string; bizId: string; includeRunning?: boolean }) => {
      return http.post<AiRunItem | null>('/aiRun/last', params)
    },
    /** 清空该业务对象的全部生成记录（含步骤），返回删除条数 */
    deleteRunsByBiz: (params: { sceneKey: string; bizType: string; bizId: string }) => {
      return http.post<number>('/aiRun/deleteByBiz', params)
    },
    /** 运行统计（时间窗内总览、状态/场景/失败归因分布与按天趋势） */
    runStats: (params: AiRunStatsParams) => {
      return http.post<AiRunStats>('/aiRun/stats', params)
    },
    sceneList: (params?: Record<string, unknown>) => {
      return http.post<PageResult<AiSceneConfig>>('/aiScene/list', params ?? {})
    },
    sceneGet: (id: string) => {
      return http.post<AiSceneConfig>('/aiScene/get', { id })
    },
    sceneAdd: (params: AiSceneConfig) => {
      return http.post('/aiScene/add', params)
    },
    sceneUpdate: (params: AiSceneConfig) => {
      return http.post('/aiScene/update', params)
    },
    sceneDelete: (ids: string[]) => {
      return http.post('/aiScene/delete', ids)
    },
    sceneSetEnabled: (id: string, enabled: boolean) => {
      return http.post('/aiScene/setEnabled', { id, enabled })
    },
    /** 场景历史版本列表（版本号倒序） */
    sceneVersionList: (id: string) => {
      return http.post<AiSceneVersionItem[]>('/aiScene/versionList', { id })
    },
    /** 发布指定版本，不传版本时按当前配置生成并发布（仅用于无版本记录的存量场景） */
    scenePublish: (id: string, version?: number) => {
      return http.post('/aiScene/publish', { id, version })
    },
    /** 回滚到指定版本（写入新版本草稿，需再发布才生效） */
    sceneRollback: (id: string, version: number) => {
      return http.post('/aiScene/rollback', { id, version })
    }
  }
}
