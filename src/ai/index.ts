// AI 生成框架通用层出口（core / transport / api / ui）
// 场景层不在此导出，由使用方按需引入 @/ai/scenes 完成注册，避免场景代码固化进通用出口
export * from './core/types'
export { runAiLoop } from './core/loop'
export { registerScene, getScene, listScenes, listSceneTools, listAllTools, resolveTools } from './core/registry'
export { DEFAULT_BUDGET, DEFAULT_COMPACTION, DEFAULT_STUCK_FACTOR, parseScenePolicy, resolveScenePolicy } from './core/policy'
export type {
  AiSceneCompactionPolicy,
  AiScenePolicyOverride,
  AiScenePolicySource,
  ResolvedScenePolicy
} from './core/policy'
export { AiBudgetTracker, estimateTokens } from './core/budget'
export { AiFailure, FAILURE_LABELS, toFailure } from './core/failure'
export { DEFAULT_TIMEOUTS, TimeoutError, withTimeout, linkSignals, resolveTimeouts } from './core/timeouts'
export { compactMessages } from './core/compaction'
export { diffLines, compactDiff, buildDiffHunk } from './core/diff'
export { aiGenApi } from './api'
export type {
  AiSceneConfig,
  AiRunStart,
  AiRunStepSave,
  AiRunFinish,
  AiRunItem,
  AiRunStepItem,
  AiRunDetail,
  AiRunPageParams
} from './api'
export { AiProxyClient, proxyModelClient } from './transport/proxyClient'
export { default as AiDevPanel } from './ui/AiDevPanel.vue'
export { default as AiStepTimeline } from './ui/AiStepTimeline.vue'
export { default as AiBudgetMeter } from './ui/AiBudgetMeter.vue'
export { default as AiModelSelect } from './ui/AiModelSelect.vue'
export { default as AiPlanCard } from './ui/AiPlanCard.vue'
export { default as AiDiffView } from './ui/AiDiffView.vue'
