/**
 * 动态接口 AI 场景工作区
 * 工作副本由宿主注入的当前表单配置深拷贝而来，补丁只改副本；用户点「应用」后宿主才回填表单。
 */
import type {
  AiPatchOperation,
  AiPatchResult,
  AiReadRange,
  AiSceneContext,
  AiValidateResult,
  AiWorkspace
} from '@/ai/core/types'
import { buildDiffHunk } from '@/ai/core/diff'
import type { DfDefinition, DfEdgeSpec, DfNodeSpec } from '@/components/DataFlowEditor/types/meta'
import { deepClone } from '@/utils/dataUtil'
import {
  DY_API_CRUD_LABEL,
  DY_API_DEFAULT_SCRIPTS,
  DY_API_TYPE_LABEL
} from '@/views/system/dyapi/utils/options'
import { createMetaCache, dsLabel, normalizeDsName, type DyApiMetaCache } from './meta'
import { createFlowCache, normalizeFlow, type DyApiFlowCache } from './flow'
import { withLineNumbers } from '../shared/text'
import { validateDyApiConfig } from './validate'

/** 应用快照（用户点「应用」时由宿主消费） */
export interface DyApiSnapshot {
  config: DynamicApi
}

/** 动态接口场景参数（由接口编辑页注入） */
export interface DyApiSceneParams {
  /** 读取当前表单配置（宿主返回深拷贝） */
  getConfig(): DynamicApi | undefined
  /** 每次改动后通知宿主最新工作副本 */
  onSnapshot?(snapshot: DyApiSnapshot): void
  /** 面板点击校验条目定位（script=切到代码页签；field:<名称>=切到参数页签） */
  onLocate?(target: string): void
}

/** 一次运行的场景会话（工作副本 + 元数据缓存） */
export interface DyApiSession {
  config: DynamicApi
  /** 是否已产生可应用改动 */
  patched: boolean
  meta: DyApiMetaCache
  /** 数据处理流元数据缓存（节点类型） */
  flow: DyApiFlowCache
  patch(edit: AiPatchOperation): AiPatchResult
  snapshot(): void
  validate(): Promise<AiValidateResult>
}

/** 允许 AI 改动的配置项（enable/id 等元数据不在此列） */
const EDITABLE_FIELDS = [
  'name',
  'path',
  'methods',
  'perms',
  'remark',
  'apiType',
  'dsName',
  'tableName',
  'crudType',
  'tenantColumn',
  'timeout',
  'anonymous',
  'asyncEnabled'
] as const

type EditableField = (typeof EDITABLE_FIELDS)[number]

/** 必填配置项：不能通过 delete 清空 */
const REQUIRED_FIELDS: EditableField[] = ['name', 'path', 'methods', 'apiType']

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE']
const API_TYPES: DyApiType[] = ['SCRIPT', 'TABLE', 'SQL', 'DATA_FLOW']
const CRUD_TYPES: DyApiCrudType[] = ['LIST', 'DETAIL', 'ADD', 'UPDATE', 'DELETE']

/**
 * 脚本类 AI 骨架
 * 与编辑页默认模板同口径（沙箱内合法），但不带教学注释，避免占满模型上下文。
 */
const SCRIPT_SKELETON = `import java.util.Map;

// 可用上下文：header（请求头）、body（请求体原文）、jsonBody（JSON 请求体）、request/context（仅 HTTP 调用，MCP 工具调用为 null）、args（仅 MCP 工具调用的参数 Map）
// HTTP 取参：context.param("name")；JSON 请求体：jsonBody == null ? null : jsonBody.get("name").getString()；MCP 工具取参：args.get("name")
var name = args != null ? args.get("name") : context.param("name");
return Map.of("msg", "你好", "name", name == null ? "" : name);`

/** 工作区 → 会话（工具层按 ctx.workspace 取回同一份工作副本） */
const sessions = new WeakMap<AiWorkspace, DyApiSession>()

/** 取场景会话（工作区必然先创建，缺失时按空配置兜底以免工具直接抛错） */
export function dyApiSessionOf(ctx: { workspace: AiWorkspace }): DyApiSession {
  const session = sessions.get(ctx.workspace)
  if (session) return session
  const fallback = createSession(undefined)
  sessions.set(ctx.workspace, fallback)
  return fallback
}

/** 配置归一：补齐必填字段，dsName 保持编辑页口径（空串=默认数据源） */
const normalizeConfig = (raw?: DynamicApi): DynamicApi => {
  const source: DynamicApi = raw ? deepClone(raw) : { name: '', path: '', methods: [], script: '', enable: true }
  return {
    ...source,
    name: source.name || '',
    path: source.path || '',
    methods: Array.isArray(source.methods) ? source.methods : [],
    perms: Array.isArray(source.perms) ? source.perms : [],
    apiType: source.apiType || 'SCRIPT',
    script: source.script || '',
    enable: source.enable === undefined ? true : source.enable,
    responseFields: Array.isArray(source.responseFields) ? source.responseFields : []
  }
}

/** 创建会话 */
const createSession = (params: Partial<DyApiSceneParams> | undefined): DyApiSession => {
  const session: DyApiSession = {
    config: normalizeConfig(params?.getConfig?.()),
    patched: false,
    meta: createMetaCache(),
    flow: createFlowCache(),
    patch: edit => applyPatch(session, edit),
    snapshot: () => params?.onSnapshot?.({ config: deepClone(session.config) }),
    validate: () => validateDyApiConfig({ config: session.config, meta: session.meta, flow: session.flow })
  }
  return session
}

/** 创建动态接口工作区 */
export function createDyApiWorkspace(ctx: AiSceneContext): AiWorkspace {
  const params = ctx.params as Partial<DyApiSceneParams> | undefined
  const session = createSession(params)
  const workspace: AiWorkspace = {
    index: () => buildIndex(session),
    read: range => readScript(session.config, range),
    patch: edit => session.patch(edit),
    validate: () => session.validate(),
    presentPlan: plan => ctx.reportPlan(plan),
    locate: target => params?.onLocate?.(target)
  }
  sessions.set(workspace, session)
  return workspace
}

/* ==================== 补丁 ==================== */

/** 补丁失败 */
const failPatch = (summary: string): AiPatchResult => ({ ok: false, summary })

/** 值展示（单行化，供差异视图） */
const describeValue = (value: unknown): string => {
  if (value === undefined || value === null) return '(空)'
  if (typeof value === 'string') return value.replace(/\r?\n/g, '⏎') || '(空)'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '(空)'
  return JSON.stringify(value)
}

/** content 解析：优先按 JSON 解析，失败时按原始文本（字符串类配置项可裸写） */
const parseContent = (content?: string): unknown => {
  const text = (content ?? '').trim()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch (_) {
    return content
  }
}

/** 字段值校验结果 */
type Checked = { ok: true; value: unknown } | { ok: false; message: string }

const okValue = (value: unknown): Checked => ({ ok: true, value })
const badValue = (message: string): Checked => ({ ok: false, message })

/** 文本字段 */
const checkText = (raw: unknown, label: string, allowEmpty = false): Checked => {
  if (typeof raw !== 'string') return badValue(`${label}必须是字符串`)
  const text = raw.trim()
  if (!text && !allowEmpty) return badValue(`${label}不能为空`)
  return okValue(text)
}

/** 名称清单（数组或逗号/空白分隔字符串） */
const toNameList = (raw: unknown): string[] | null => {
  if (Array.isArray(raw)) return raw.map(item => String(item ?? '').trim()).filter(Boolean)
  if (typeof raw === 'string') return raw.split(/[,，、\s]+/).map(item => item.trim()).filter(Boolean)
  return null
}

/** 按配置项校验取值 */
const checkFieldValue = (field: EditableField, raw: unknown): Checked => {
  switch (field) {
    case 'name':
      return checkText(raw, '名称')
    case 'path':
      return checkText(raw, '路径')
    case 'remark':
      return checkText(raw, '备注', true)
    case 'dsName':
      return checkText(raw, '数据源', true)
    case 'tableName':
      return checkText(raw, '表名')
    case 'tenantColumn':
      return checkText(raw, '租户列', true)
    case 'methods': {
      const list = toNameList(raw)
      if (!list || !list.length) return badValue('请求方法至少选择一个')
      const methods = [...new Set(list.map(item => item.toUpperCase()))]
      const invalid = methods.filter(item => !HTTP_METHODS.includes(item))
      if (invalid.length) {
        return badValue(`不支持的请求方法：${invalid.join('、')}（可选 ${HTTP_METHODS.join('/')}）`)
      }
      return okValue(methods)
    }
    case 'perms': {
      const list = toNameList(raw)
      if (list === null) return badValue('权限必须是字符串数组或逗号分隔文本')
      return okValue([...new Set(list)])
    }
    case 'apiType': {
      const text = String(raw ?? '').trim().toUpperCase() as DyApiType
      if (!API_TYPES.includes(text)) return badValue(`接口类型只能是 ${API_TYPES.join(' / ')}`)
      return okValue(text)
    }
    case 'crudType': {
      const text = String(raw ?? '').trim().toUpperCase() as DyApiCrudType
      if (!CRUD_TYPES.includes(text)) return badValue(`操作类型只能是 ${CRUD_TYPES.join(' / ')}`)
      return okValue(text)
    }
    case 'timeout': {
      if (raw === null || raw === undefined || raw === '') return okValue(undefined)
      const num = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(num) || num <= 0) return badValue('执行超时必须为正数（秒）')
      return okValue(Math.round(num))
    }
    case 'anonymous': {
      if (typeof raw === 'boolean') return okValue(raw)
      if (raw === 'true' || raw === 'false') return okValue(raw === 'true')
      return badValue('允许匿名访问必须是布尔值')
    }
    case 'asyncEnabled': {
      if (typeof raw === 'boolean') return okValue(raw)
      if (raw === 'true' || raw === 'false') return okValue(raw === 'true')
      return badValue('异步执行必须是布尔值')
    }
    default:
      return badValue(`不支持修改配置项「${field}」`)
  }
}

/** 脚本是否仍是模板/骨架（类型切换时才允许自动替换，用户已写的内容不动） */
const isTemplateScript = (script: string): boolean => {
  const text = (script || '').trim()
  if (!text) return true
  if (text === SCRIPT_SKELETON.trim()) return true
  return Object.values(DY_API_DEFAULT_SCRIPTS).some(item => item.trim() === text)
}

/** 接口类型变更后的脚本联动（返回追加说明） */
const syncScriptWithType = (session: DyApiSession, previous?: DyApiType): string => {
  const next = session.config.apiType || 'SCRIPT'
  if (previous === next) return ''
  if (next === 'TABLE' || next === 'DATA_FLOW') {
    if (isTemplateScript(session.config.script)) {
      session.config.script = ''
    }
    return next === 'TABLE' ? '；表绑定类不使用脚本，模板内容已清空' : '；数据处理流类不使用脚本，模板内容已清空'
  }
  const template = next === 'SCRIPT' ? SCRIPT_SKELETON : DY_API_DEFAULT_SCRIPTS[next]
  if (isTemplateScript(session.config.script) && (session.config.script || '').trim() !== template.trim()) {
    session.config.script = template
    return `；已填入「${DY_API_TYPE_LABEL[next]}」模板，请继续完善后再校验`
  }
  return ''
}

/** 读取配置项当前值 */
const readField = (config: DynamicApi, field: EditableField): unknown => (config as unknown as Record<string, unknown>)[field]

/** 写入配置项当前值 */
const writeField = (config: DynamicApi, field: EditableField, value: unknown): void => {
  ;(config as unknown as Record<string, unknown>)[field] = value
}

/** field:<名称> 补丁 */
const patchField = (session: DyApiSession, edit: AiPatchOperation, rawName: string): AiPatchResult => {
  const fieldName = rawName.trim()
  if (!(EDITABLE_FIELDS as readonly string[]).includes(fieldName)) {
    return failPatch(`不支持修改配置项「${fieldName}」；可改：${EDITABLE_FIELDS.join('、')}`)
  }
  const field = fieldName as EditableField
  const before = readField(session.config, field)
  if (edit.op === 'delete') {
    if (REQUIRED_FIELDS.includes(field)) {
      return failPatch(`「${field}」是必填配置，不能清空`)
    }
    const cleared = field === 'perms' ? [] : undefined
    writeField(session.config, field, cleared)
    return {
      ok: true,
      summary: `已清空配置项「${field}」`,
      diff: [buildDiffHunk(`配置项 ${field}`, describeValue(before), describeValue(cleared))]
    }
  }
  if (edit.op !== 'replace') {
    return failPatch('field 只支持 replace / delete')
  }
  const raw = parseContent(edit.content)
  if (raw === undefined) {
    return failPatch('缺少 content（值为 JSON，字符串可裸写）')
  }
  const checked = checkFieldValue(field, raw)
  if (!checked.ok) {
    return failPatch(checked.message)
  }
  writeField(session.config, field, checked.value)
  let summary = `已修改配置项「${field}」`
  if (field === 'apiType') {
    summary += syncScriptWithType(session, before as DyApiType | undefined)
  }
  return {
    ok: true,
    summary,
    diff: [buildDiffHunk(`配置项 ${field}`, describeValue(before), describeValue(checked.value))]
  }
}

/** script 补丁：整体替换（不做行区间局部替换，避免模型误删上下文） */
const patchScript = (session: DyApiSession, edit: AiPatchOperation): AiPatchResult => {
  if (edit.op !== 'replace') {
    return failPatch('script 只支持 replace（content 为完整代码文本）')
  }
  if (typeof edit.content !== 'string') {
    return failPatch('script 需要提供 content（完整代码文本）')
  }
  const before = session.config.script || ''
  if (before === edit.content) {
    return { ok: true, summary: '脚本内容未变化' }
  }
  session.config.script = edit.content
  return {
    ok: true,
    summary: `已替换脚本（${before.split(/\r?\n/).length} 行 → ${edit.content.split(/\r?\n/).length} 行）`,
    diff: [buildDiffHunk('脚本', before, edit.content)]
  }
}

/** 响应字段清单的文本形态（差异视图用） */
const formatFieldList = (fields: DyApiField[]): string => {
  if (!fields.length) return '(空)'
  return fields
    .map(field => `${field.name}${field.type ? `｜${field.type}` : ''}${field.comment ? `｜${field.comment}` : ''}`)
    .join('\n')
}

/** fields 补丁：表绑定勾选清单 / 手写 SQL 响应字段整体替换（去重，忽略大小写） */
const patchFields = (session: DyApiSession, edit: AiPatchOperation): AiPatchResult => {
  if (edit.op !== 'replace') {
    return failPatch('fields 只支持 replace（content 为完整的响应字段 JSON 数组）')
  }
  const raw = parseContent(edit.content)
  if (raw === undefined) {
    return failPatch('缺少 content（响应字段 JSON 数组）')
  }
  if (!Array.isArray(raw)) {
    return failPatch('响应字段必须是 JSON 数组，如 [{"name":"id"},{"name":"user_name"}]')
  }
  const fields: DyApiField[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const name =
      typeof item === 'string' ? item.trim() : item && typeof item === 'object' ? String((item as DyApiField).name ?? '').trim() : ''
    if (!name) {
      return failPatch('响应字段每一项都需要 name')
    }
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    fields.push(item && typeof item === 'object' ? { ...(item as DyApiField), name } : { name })
  }
  const before = session.config.responseFields || []
  session.config.responseFields = fields
  return {
    ok: true,
    summary: `已设置响应字段 ${fields.length} 个`,
    diff: [buildDiffHunk('响应字段', formatFieldList(before), formatFieldList(fields))]
  }
}

/* ==================== 数据处理流补丁 ==================== */

/** JSON 文本形态（差异视图用） */
const formatJson = (value: unknown): string => {
  if (value === undefined || value === null) return '(空)'
  return JSON.stringify(value, null, 2)
}

/** 当前流程定义（缺失时按空图） */
const readFlow = (config: DynamicApi): DfDefinition => normalizeFlow(config.flow)

/** flow 补丁：整体替换流程定义 */
const patchFlow = (session: DyApiSession, edit: AiPatchOperation): AiPatchResult => {
  if (edit.op !== 'replace') {
    return failPatch('flow 只支持 replace（content 为完整定义 JSON，含 nodes 与 edges）')
  }
  const raw = parseContent(edit.content)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return failPatch('flow 需要提供 content（完整定义 JSON 对象）')
  }
  const next = normalizeFlow(raw)
  if (!next.nodes.length) {
    return failPatch('流程定义至少需要一个节点')
  }
  const before = readFlow(session.config)
  session.config.flow = next
  return {
    ok: true,
    summary: `已替换流程定义（节点 ${before.nodes.length} → ${next.nodes.length}，连线 ${before.edges.length} → ${next.edges.length}）`,
    diff: [buildDiffHunk('流程定义', formatJson(before), formatJson(next))]
  }
}

/** flow/node:<节点ID> 补丁：新增 / 替换 / 删除单个节点（删除节点同时移除其连线） */
const patchFlowNode = (session: DyApiSession, edit: AiPatchOperation, rawId: string): AiPatchResult => {
  const nodeId = rawId.trim()
  if (!nodeId) return failPatch('flow/node:<节点ID> 缺少节点ID')
  const flow = readFlow(session.config)
  const index = flow.nodes.findIndex(node => node.id === nodeId)
  if (edit.op === 'delete') {
    if (index < 0) return failPatch(`流程中不存在节点「${nodeId}」`)
    const before = flow.nodes[index]
    const removed = flow.edges.filter(edge => edge.source === nodeId || edge.target === nodeId).length
    session.config.flow = {
      ...flow,
      nodes: flow.nodes.filter(node => node.id !== nodeId),
      edges: flow.edges.filter(edge => edge.source !== nodeId && edge.target !== nodeId)
    }
    return {
      ok: true,
      summary: `已删除节点「${nodeId}」及其 ${removed} 条连线`,
      diff: [buildDiffHunk(`节点 ${nodeId}`, formatJson(before), '(空)')]
    }
  }
  if (edit.op !== 'insert' && edit.op !== 'replace') {
    return failPatch('flow/node:<节点ID> 只支持 insert / replace / delete')
  }
  const raw = parseContent(edit.content)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return failPatch('节点需要提供 content（节点 JSON 对象，含 type）')
  }
  const node: DfNodeSpec = { ...(raw as DfNodeSpec), id: nodeId }
  if (!node.type) return failPatch('节点必须提供 type（节点类型，如 builtin:dbRead）')
  if (edit.op === 'insert') {
    if (index >= 0) return failPatch(`流程中已存在节点「${nodeId}」，请用 replace 覆盖`)
    session.config.flow = { ...flow, nodes: [...flow.nodes, node] }
    return {
      ok: true,
      summary: `已新增节点「${nodeId}」（${node.type}）`,
      diff: [buildDiffHunk(`节点 ${nodeId}`, '(空)', formatJson(node))]
    }
  }
  if (index < 0) return failPatch(`流程中不存在节点「${nodeId}」，请用 insert 新增`)
  const before = flow.nodes[index]
  const nodes = [...flow.nodes]
  nodes[index] = node
  session.config.flow = { ...flow, nodes }
  return {
    ok: true,
    summary: `已替换节点「${nodeId}」（${node.type}）`,
    diff: [buildDiffHunk(`节点 ${nodeId}`, formatJson(before), formatJson(node))]
  }
}

/** edge:<连线ID> 补丁：新增 / 替换 / 删除单条连线 */
const patchFlowEdge = (session: DyApiSession, edit: AiPatchOperation, rawId: string): AiPatchResult => {
  const edgeId = rawId.trim()
  if (!edgeId) return failPatch('edge:<连线ID> 缺少连线ID')
  const flow = readFlow(session.config)
  const index = flow.edges.findIndex(edge => edge.id === edgeId)
  if (edit.op === 'delete') {
    if (index < 0) return failPatch(`流程中不存在连线「${edgeId}」`)
    const before = flow.edges[index]
    session.config.flow = { ...flow, edges: flow.edges.filter(edge => edge.id !== edgeId) }
    return {
      ok: true,
      summary: `已删除连线「${edgeId}」`,
      diff: [buildDiffHunk(`连线 ${edgeId}`, formatJson(before), '(空)')]
    }
  }
  if (edit.op !== 'insert' && edit.op !== 'replace') {
    return failPatch('edge:<连线ID> 只支持 insert / replace / delete')
  }
  const raw = parseContent(edit.content)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return failPatch('连线需要提供 content（连线 JSON 对象，含 source 与 target）')
  }
  const edge: DfEdgeSpec = { ...(raw as DfEdgeSpec), id: edgeId }
  if (!edge.source || !edge.target) return failPatch('连线必须提供 source 与 target（节点ID）')
  if (edit.op === 'insert') {
    if (index >= 0) return failPatch(`流程中已存在连线「${edgeId}」，请用 replace 覆盖`)
    session.config.flow = { ...flow, edges: [...flow.edges, edge] }
    return {
      ok: true,
      summary: `已新增连线「${edgeId}」（${edge.source} → ${edge.target}）`,
      diff: [buildDiffHunk(`连线 ${edgeId}`, '(空)', formatJson(edge))]
    }
  }
  if (index < 0) return failPatch(`流程中不存在连线「${edgeId}」，请用 insert 新增`)
  const before = flow.edges[index]
  const edges = [...flow.edges]
  edges[index] = edge
  session.config.flow = { ...flow, edges }
  return {
    ok: true,
    summary: `已替换连线「${edgeId}」（${edge.source} → ${edge.target}）`,
    diff: [buildDiffHunk(`连线 ${edgeId}`, formatJson(before), formatJson(edge))]
  }
}

/** 补丁入口：成功后标记可应用并通知宿主 */
const applyPatch = (session: DyApiSession, edit: AiPatchOperation): AiPatchResult => {
  const target = String(edit.target ?? '').trim()
  if (!target) {
    return failPatch('缺少补丁定位 target；可用：field:<配置项>、script、fields、flow、flow/node:<节点ID>、edge:<连线ID>')
  }
  let result: AiPatchResult
  if (target.startsWith('field:')) {
    result = patchField(session, edit, target.slice('field:'.length))
  } else if (target === 'script') {
    result = patchScript(session, edit)
  } else if (target === 'fields') {
    result = patchFields(session, edit)
  } else if (target === 'flow') {
    result = patchFlow(session, edit)
  } else if (target.startsWith('flow/node:')) {
    result = patchFlowNode(session, edit, target.slice('flow/node:'.length))
  } else if (target.startsWith('edge:')) {
    result = patchFlowEdge(session, edit, target.slice('edge:'.length))
  } else {
    return failPatch(
      `未知的补丁定位「${target}」；可用：field:<配置项>、script、fields、flow、flow/node:<节点ID>、edge:<连线ID>`
    )
  }
  if (result.ok) {
    session.patched = true
    session.snapshot()
  }
  return result
}

/* ==================== 读取 ==================== */

/** 结构索引：先给概览与可编辑项，避免模型直接读全文 */
const buildIndex = (session: DyApiSession): string => {
  const config = session.config
  const apiType = (config.apiType || 'SCRIPT') as DyApiType
  const lines: string[] = [`当前接口配置（类型：${DY_API_TYPE_LABEL[apiType]}）`]
  lines.push(`名称：${config.name || '(未填写)'}`)
  lines.push(`路径：${config.path || '(未填写)'}`)
  lines.push(`请求方法：${(config.methods || []).join(', ') || '(未选择)'}`)
  lines.push(
    `权限码：${(config.perms || []).length ? (config.perms || []).join(', ') : '(未配置：登录即可访问；开启匿名后匿名可读)'}`
  )
  lines.push(`启用：${config.enable === false ? '否' : '是'}`)
  lines.push(`允许匿名：${config.anonymous ? '是' : '否'}`)
  if (apiType === 'TABLE') {
    const fields = config.responseFields || []
    const names = fields.map(field => field.name)
    lines.push(`数据源：${dsLabel(normalizeDsName(config.dsName))}`)
    lines.push(`绑定表：${config.tableName || '(未选择)'}`)
    lines.push(`操作类型：${config.crudType ? DY_API_CRUD_LABEL[config.crudType] || config.crudType : '(未选择)'}`)
    lines.push(`租户列：${config.tenantColumn || '(未配置)'}`)
    lines.push(
      `响应字段：${fields.length} 个${fields.length ? `（${names.slice(0, 20).join('、')}${names.length > 20 ? ' 等' : ''}）` : ''}`
    )
  } else if (apiType === 'DATA_FLOW') {
    const flow = readFlow(config)
    lines.push(`数据处理流：节点 ${flow.nodes.length} 个，连线 ${flow.edges.length} 条`)
    lines.push(`异步执行：${config.asyncEnabled ? '是（触发后立即返回受理标识，结果查看运行记录）' : '否'}`)
    lines.push('流程结构与可用节点类型请用 readFlowMeta 查看；节点类型与属性以平台下发为准，禁止凭记忆编造')
  } else {
    if (apiType === 'SQL') {
      lines.push(`数据源：${dsLabel(normalizeDsName(config.dsName))}`)
    }
    const script = config.script || ''
    const scriptLines = script.split(/\r?\n/)
    lines.push(`代码：${script.trim() ? `${scriptLines.length} 行` : '(空)'}`)
    const firstLine = scriptLines.find(line => line.trim())?.trim()
    if (firstLine) {
      lines.push(`首行：${firstLine.length > 120 ? `${firstLine.slice(0, 120)}…` : firstLine}`)
    }
    lines.push(`执行超时：${config.timeout ? `${config.timeout} 秒` : '默认'}`)
  }
  lines.push('')
  lines.push(`可编辑配置项（target=field:<名称>）：${EDITABLE_FIELDS.join('、')}`)
  lines.push(
    '补丁定位：field:<配置项>（replace/delete）、script（replace，content 为完整代码）、fields（replace，content 为响应字段 JSON 数组）、flow（replace，content 为完整定义 JSON）、flow/node:<节点ID>（insert/replace/delete）、edge:<连线ID>（insert/replace/delete）'
  )
  lines.push('读取代码：readConfig section=script，from/to 为 1 起始闭区间行号；按需分段读取，不要一次读全文')
  lines.push('表结构：表绑定/手写 SQL 必须先调 readTableMeta 查真实表名与列名，禁止凭记忆编造')
  if (apiType === 'DATA_FLOW') {
    lines.push('流程结构：readFlowMeta kind=flow 看当前节点与连线，kind=nodeTypes 看可用节点类型及其属性')
  }
  return lines.join('\n')
}

/** 读取代码（缺失时给出下一步指引） */
const readScript = (config: DynamicApi, range?: AiReadRange): string => {
  const script = config.script || ''
  if (!script.trim()) {
    return config.apiType === 'DATA_FLOW'
      ? '当前是数据处理流类型，不使用脚本：请用 readFlowMeta 查看流程结构，用 applyPatch target=flow / flow/node:<节点ID> / edge:<连线ID> 修改。'
      : '当前没有代码内容：表绑定类不使用脚本；脚本/手写 SQL 类请用 applyPatch target=script 写入完整内容。'
  }
  const result = withLineNumbers(script, range)
  return `${result.text}\n（第 ${result.from}-${result.to} 行，共 ${result.total} 行）`
}
