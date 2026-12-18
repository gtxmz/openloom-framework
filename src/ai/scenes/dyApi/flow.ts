/**
 * 动态接口 AI 场景：数据处理流（apiType=DATA_FLOW）辅助
 * 节点类型元数据读取与缓存、本地问题收集（复用画布同一套纯函数）、流程定义摘要。
 * AI 只读不执行：试运行留给用户在画布/调试页签手动完成。
 */
import { dataFlow } from '@/api/modules/system/dataFlow'
import type { DfDefinition, DfNodeTypeMeta } from '@/components/DataFlowEditor/types/meta'
import { collectGraphIssues, collectNodeIssues } from '@/components/DataFlowEditor/utils/propertyRules'
import { collectStructureIssues } from '@/components/DataFlowEditor/utils/structureRules'

/** 单次运行的流程元数据缓存 */
export interface DyApiFlowCache {
  /** 节点类型元数据（未加载为 null） */
  nodeTypes: DfNodeTypeMeta[] | null
}

/** 创建空缓存 */
export const createFlowCache = (): DyApiFlowCache => ({ nodeTypes: null })

/** 读取节点类型元数据（单次运行内缓存；场景固定 API） */
export async function getFlowNodeTypes(cache: DyApiFlowCache): Promise<DfNodeTypeMeta[]> {
  if (cache.nodeTypes) return cache.nodeTypes
  const list = (await dataFlow().nodeTypes('API', { silent: true })).data || []
  cache.nodeTypes = list
  return list
}

/** 流程问题（AI 校验用；nodeId/field 用于定位） */
export interface DyApiFlowIssue {
  /** 问题说明 */
  message: string
  /** 关联节点ID（图级问题为空） */
  nodeId?: string
  /** 关联属性名（节点属性问题给出） */
  field?: string
  /** 是否仅提醒（不阻断应用） */
  warn?: boolean
}

/** 节点类型索引 */
const indexByType = (nodeTypes: DfNodeTypeMeta[]): Map<string, DfNodeTypeMeta> =>
  new Map(nodeTypes.map(meta => [meta.type, meta]))

/** 归一流程定义（缺失或结构不合法时按空图处理） */
export const normalizeFlow = (flow: unknown): DfDefinition => {
  const raw = (flow ?? {}) as Partial<DfDefinition>
  return {
    nodes: Array.isArray(raw.nodes) ? raw.nodes : [],
    edges: Array.isArray(raw.edges) ? raw.edges : [],
    ...(raw.failurePolicy ? { failurePolicy: raw.failurePolicy } : {})
  }
}

/**
 * 收集流程问题（与画布校验同源）：节点类型注册与属性规则 → 连线/端口/入出边数/无环 → 图级规则
 *
 * @param flow 流程定义
 * @param nodeTypes 节点类型元数据
 * @param scene 宿主场景（动态接口固定 API）
 * @returns 问题清单（无问题为空数组）
 */
export const collectFlowIssues = (
  flow: DfDefinition,
  nodeTypes: DfNodeTypeMeta[],
  scene: 'API' | 'TASK' = 'API'
): DyApiFlowIssue[] => {
  const definition = normalizeFlow(flow)
  const metaByType = indexByType(nodeTypes)
  const issues: DyApiFlowIssue[] = []
  if (!definition.nodes.length) {
    return [{ message: '数据处理流为空：至少需要一个节点' }]
  }
  for (const node of definition.nodes) {
    const meta = metaByType.get(node.type)
    if (!meta) {
      issues.push({ nodeId: node.id, message: `节点 ${node.name || node.id} 的类型 ${node.type} 未在平台注册` })
      continue
    }
    for (const issue of collectNodeIssues(node, meta)) {
      issues.push({ nodeId: issue.nodeId, field: issue.field, message: issue.message })
    }
  }
  for (const issue of collectStructureIssues(definition, metaByType, false)) {
    issues.push({ ...(issue.nodeId ? { nodeId: issue.nodeId } : {}), message: issue.message })
  }
  for (const issue of collectGraphIssues(definition, scene)) {
    issues.push({ ...(issue.nodeId ? { nodeId: issue.nodeId } : {}), message: issue.message })
  }
  return issues
}

/**
 * 收集提醒（不阻断）：匿名接口包含写节点——运行时会被平台拒绝
 *
 * @param flow 流程定义
 * @param nodeTypes 节点类型元数据
 * @returns 提醒清单
 */
export const collectFlowWarnings = (flow: DfDefinition, nodeTypes: DfNodeTypeMeta[]): DyApiFlowIssue[] => {
  const metaByType = indexByType(nodeTypes)
  const writes = normalizeFlow(flow)
    .nodes.filter(node => metaByType.get(node.type)?.write)
    .map(node => node.name || node.id)
  if (!writes.length) return []
  return [
    {
      warn: true,
      message: `接口开启了匿名访问，但流程包含写节点（${writes.join('、')}）；匿名请求会被平台拒绝，请关闭匿名或移除写节点`
    }
  ]
}

/** 节点类型单行（AI 阅读用） */
const formatNodeTypeLine = (meta: DfNodeTypeMeta): string => {
  const parts = [`- ${meta.type}｜${meta.displayName}`, `入 ${meta.inputArity} / 出 ${meta.outputArity}`]
  if (meta.write) parts.push('写节点')
  if (meta.sink) parts.push('汇聚')
  if (meta.memResident) parts.push('内存型')
  if (meta.decorative) parts.push('装饰')
  const fields = (meta.properties ?? []).map(field => `${field.name}${field.required ? '*' : ''}`)
  if (fields.length) parts.push(`属性：${fields.join(', ')}`)
  return parts.join('｜')
}

/**
 * 流程定义摘要（AI 读取当前画布结构）
 *
 * @param flow 流程定义
 * @param nodeTypes 节点类型元数据
 * @returns 文本摘要
 */
export const formatFlowSummary = (flow: DfDefinition, nodeTypes: DfNodeTypeMeta[]): string => {
  const definition = normalizeFlow(flow)
  const metaByType = indexByType(nodeTypes)
  const lines: string[] = [`节点 ${definition.nodes.length} 个，连线 ${definition.edges.length} 条`]
  if (!definition.nodes.length) {
    lines.push('（流程为空：用 applyPatch target=flow 写入完整定义 JSON）')
    return lines.join('\n')
  }
  lines.push('节点：')
  for (const node of definition.nodes) {
    const meta = metaByType.get(node.type)
    const typeText = meta ? meta.displayName : `未注册类型 ${node.type}`
    lines.push(`- ${node.id}｜${node.name || '(未命名)'}｜${typeText}`)
  }
  lines.push('连线：')
  if (!definition.edges.length) {
    lines.push('- （无连线）')
  }
  for (const edge of definition.edges) {
    lines.push(
      `- ${edge.id}：${edge.source}[${edge.sourcePort ?? 0}] → ${edge.target}[${edge.targetPort ?? 0}]`
    )
  }
  return lines.join('\n')
}

/** 可用节点类型清单（AI 选择节点类型用） */
export const formatNodeTypeCatalog = (nodeTypes: DfNodeTypeMeta[]): string =>
  nodeTypes.length ? nodeTypes.map(formatNodeTypeLine).join('\n') : '（未取到节点类型元数据）'
