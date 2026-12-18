/**
 * 动态接口 AI 场景校验（四档）
 * L1 元信息（前端纯函数，与编辑页 rules 同口径）→ L2 类型校验（后端 /dyApi/validateDraft，复用发布校验）
 * → L3 表/列引用核对（/dyApi/metaTables、/dyApi/metaColumns）或流程结构核对（与画布校验同源）
 * → L4 提示人工试运行。
 * AI 不执行 SQL/脚本/数据处理流：试运行一律留给用户手动完成。
 */
import type { AiValidateItem, AiValidateResult } from '@/ai/core/types'
import { dyApi } from '@/api/modules/system/dyApi'
import type { DfNodeTypeMeta } from '@/components/DataFlowEditor/types/meta'
import type { DyApiMetaCache } from './meta'
import { dsLabel, getColumnsMeta, getTablesMeta, normalizeDsName } from './meta'
import type { DyApiFlowCache } from './flow'
import {
  collectFlowIssues,
  collectFlowWarnings,
  createFlowCache,
  getFlowNodeTypes,
  normalizeFlow
} from './flow'

/** 每档最多展开的问题条数（超出只给计数，避免时间线过长） */
const MAX_DETAILS = 8

/** 单条问题 */
interface Issue {
  message: string
  field?: string
  hint?: string
  severity?: 'error' | 'warn'
}

/** 校验输入：工作副本配置 + 本次运行的元数据缓存 */
export interface DyApiValidateInput {
  config: DynamicApi
  meta: DyApiMetaCache
  /** 数据处理流元数据缓存（缺省时本次校验内新建） */
  flow?: DyApiFlowCache
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE']
const API_TYPES: DyApiType[] = ['SCRIPT', 'TABLE', 'SQL', 'DATA_FLOW']
const CRUD_TYPES: DyApiCrudType[] = ['LIST', 'DETAIL', 'ADD', 'UPDATE', 'DELETE']

/** 取异常文本 */
const messageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : String(error ?? '')
}

/** 失败项 */
const failItem = (level: string, title: string, issue: Issue): AiValidateItem => ({
  level,
  title,
  ok: false,
  message: issue.field ? `[${issue.field}] ${issue.message}` : issue.message,
  ...(issue.field ? { path: issue.field } : {}),
  ...(issue.hint ? { hint: issue.hint } : {})
})

/** 提醒项（不影响整档通过） */
const warnItem = (level: string, title: string, issue: Issue): AiValidateItem => ({
  level,
  title,
  ok: true,
  severity: 'warn',
  message: issue.field ? `[${issue.field}] ${issue.message}` : issue.message,
  ...(issue.field ? { path: issue.field } : {}),
  ...(issue.hint ? { hint: issue.hint } : {})
})

/** 一档结论：无问题给通过，有问题展开逐条明细 */
const pushLevel = (
  items: AiValidateItem[],
  level: string,
  title: string,
  issues: Issue[],
  passMessage: string
): void => {
  const errors = issues.filter(issue => issue.severity !== 'warn')
  const warns = issues.filter(issue => issue.severity === 'warn')
  if (errors.length) {
    items.push(...errors.slice(0, MAX_DETAILS).map(issue => failItem(level, title, issue)))
    if (errors.length > MAX_DETAILS) {
      items.push(failItem(level, title, { message: `其余 ${errors.length - MAX_DETAILS} 条同类问题` }))
    }
  }
  if (warns.length) {
    items.push(...warns.slice(0, MAX_DETAILS).map(issue => warnItem(level, title, issue)))
    if (warns.length > MAX_DETAILS) {
      items.push(warnItem(level, title, { message: `其余 ${warns.length - MAX_DETAILS} 条同类提醒` }))
    }
  }
  if (!errors.length) {
    items.push({ level, title, ok: true, message: warns.length ? `通过（${warns.length} 条提醒）` : passMessage })
  }
}

/** L1：元信息（与编辑页表单 rules 同口径，不依赖表单实例） */
const collectMetaIssues = (config: DynamicApi): Issue[] => {
  const issues: Issue[] = []
  const apiType = config.apiType || 'SCRIPT'
  if (!API_TYPES.includes(apiType)) {
    issues.push({ field: 'apiType', message: `接口类型只能是 ${API_TYPES.join(' / ')}`, severity: 'warn' })
  }
  if (!config.name || !config.name.trim()) {
    issues.push({ field: 'name', message: '接口名称不能为空' })
  }
  const path = (config.path || '').trim()
  if (!path) {
    issues.push({ field: 'path', message: '接口路径不能为空' })
  } else if (!path.startsWith('/')) {
    issues.push({ field: 'path', message: '接口路径必须以 / 开头' })
  } else if (path.endsWith('/')) {
    issues.push({ field: 'path', message: '接口路径不能以 / 结尾' })
  } else if (/\s/.test(path)) {
    issues.push({ field: 'path', message: '接口路径不能包含空白字符' })
  }
  const methods = (config.methods || []).map(item => String(item || '').trim().toUpperCase())
  if (!methods.length) {
    issues.push({ field: 'methods', message: '至少选择一个请求方法' })
  } else {
    const invalid = methods.filter(item => !HTTP_METHODS.includes(item))
    if (invalid.length) {
      issues.push({ field: 'methods', message: `不支持的请求方法：${invalid.join('、')}（可选 ${HTTP_METHODS.join('/')}）` })
    }
  }
  if (config.enable === undefined || config.enable === null) {
    issues.push({ field: 'enable', message: '请选择是否启用' })
  }
  if ((config.perms || []).some(item => !item || !String(item).trim())) {
    issues.push({ field: 'perms', message: '权限列表中不能有空值' })
  }
  if (config.timeout !== undefined && config.timeout !== null) {
    if (typeof config.timeout !== 'number' || !Number.isFinite(config.timeout) || config.timeout <= 0) {
      issues.push({ field: 'timeout', message: '执行超时必须为正数（秒）' })
    }
  }
  if (apiType === 'TABLE') {
    if (config.dsName === undefined || config.dsName === null) {
      issues.push({ field: 'dsName', message: '表绑定类必须选择数据源（默认数据源传空串）' })
    }
    if (!config.tableName || !config.tableName.trim()) {
      issues.push({ field: 'tableName', message: '表绑定类必须选择数据库表/视图' })
    }
    if (!config.crudType || !CRUD_TYPES.includes(config.crudType)) {
      issues.push({ field: 'crudType', message: `操作类型只能是 ${CRUD_TYPES.join(' / ')}` })
    }
  } else if (apiType === 'DATA_FLOW') {
    if (!normalizeFlow(config.flow).nodes.length) {
      issues.push({ field: 'flow', message: '数据处理流为空：请用 applyPatch target=flow 写入完整定义' })
    }
  } else {
    if (!config.script || !config.script.trim()) {
      issues.push({
        field: 'script',
        message: apiType === 'SQL' ? 'SQL 不能为空' : '脚本不能为空',
        severity: 'error'
      })
    }
  }
  return issues
}

/** L2：后端类型校验（编译脚本 / 校验 SQL / 清洗表绑定字段），结果写回表绑定响应字段 */
const checkByBackend = async (input: DyApiValidateInput, issues: Issue[], notes: Issue[]): Promise<boolean> => {
  let result: DyApiValidateResult
  try {
    result = (await dyApi().validateDraft(input.config)).data
  } catch (error) {
    issues.push({
      message: `后端校验接口调用失败：${messageOf(error) || '未知错误'}`,
      hint: '接口不可用时无法确认配置可发布，请先确认平台服务正常'
    })
    return false
  }
  if (!result) {
    issues.push({ message: '后端校验未返回结果' })
    return false
  }
  const list = Array.isArray(result.issues) ? result.issues : []
  list.forEach(issue => {
    const message = issue.message || '校验未通过'
    // 数据处理流问题定位到节点：flow/node:<节点ID>；其余按配置项
    const field = issue.nodeId ? `flow/node:${issue.nodeId}` : issue.field
    if (issue.level === 'ERROR') {
      issues.push({ message, ...(field ? { field } : {}) })
    } else {
      notes.push({ message, ...(field ? { field } : {}), severity: 'warn' })
    }
  })
  if (!result.ok && !list.some(issue => issue.level === 'ERROR')) {
    issues.push({ message: '后端校验未通过（未返回具体原因）' })
  }
  // 表绑定/数据处理流：后端会清洗或派生启用字段，直接写回工作副本
  if ((result.apiType === 'TABLE' || result.apiType === 'DATA_FLOW') && Array.isArray(result.responseFields)) {
    input.config.responseFields = result.responseFields
  }
  return true
}

/** 数据处理流：结构与节点属性核对（与画布校验同源）+ 匿名写节点提醒 */
const checkFlowReferences = async (
  config: DynamicApi,
  cache: DyApiFlowCache,
  issues: Issue[],
  notes: Issue[]
): Promise<void> => {
  const flow = normalizeFlow(config.flow)
  let nodeTypes: DfNodeTypeMeta[]
  try {
    nodeTypes = await getFlowNodeTypes(cache)
  } catch (error) {
    notes.push({
      message: `节点类型元数据不可用（${messageOf(error) || '未知错误'}），已跳过流程结构核对`,
      hint: '元数据不可达不影响应用，但请人工到画布执行校验',
      severity: 'warn'
    })
    return
  }
  for (const issue of collectFlowIssues(flow, nodeTypes, 'API')) {
    issues.push({
      message: issue.message,
      field: issue.nodeId ? `flow/node:${issue.nodeId}` : 'flow'
    })
  }
  if (config.anonymous) {
    for (const warn of collectFlowWarnings(flow, nodeTypes)) {
      notes.push({ message: warn.message, field: 'anonymous', severity: 'warn' })
    }
  }
}

/** 表绑定类：表存在性、视图只读、租户列与响应字段集合 */
const checkTableBinding = async (
  config: DynamicApi,
  cache: DyApiMetaCache,
  issues: Issue[],
  notes: Issue[]
): Promise<void> => {
  const dsName = normalizeDsName(config.dsName)
  const tableName = (config.tableName || '').trim()
  if (!tableName) return
  let tables: DyApiTableMeta[]
  try {
    tables = await getTablesMeta(cache, dsName)
  } catch (error) {
    notes.push({
      message: `元数据接口不可用（${messageOf(error) || '未知错误'}），已跳过表/列核对`,
      hint: '元数据不可达不影响应用，但请人工确认表名与字段名'
    })
    return
  }
  const table = tables.find(item => item.name.toLowerCase() === tableName.toLowerCase())
  if (!table) {
    issues.push({
      field: 'tableName',
      message: `${dsLabel(dsName)}中不存在表/视图「${tableName}」，请用 readTableMeta 查真实表名`
    })
    return
  }
  const crudType = config.crudType || 'LIST'
  if (table.tableType === 'VIEW' && crudType !== 'LIST' && crudType !== 'DETAIL') {
    issues.push({
      field: 'crudType',
      message: `「${table.name}」是视图（VIEW），操作类型只能是列表查询或详情查询`
    })
  }
  let columns: DyApiField[]
  try {
    columns = await getColumnsMeta(cache, dsName, table.name)
  } catch (error) {
    notes.push({
      message: `读取「${table.name}」列清单失败（${messageOf(error) || '未知错误'}），已跳过列核对`,
      severity: 'warn'
    })
    return
  }
  if (!columns.length) {
    notes.push({ message: `未取到「${table.name}」的列清单，已跳过列核对`, severity: 'warn' })
    return
  }
  const columnMap = new Map(columns.map(column => [column.name.toLowerCase(), column]))
  const tenantColumn = (config.tenantColumn || '').trim()
  if (tenantColumn && !columnMap.has(tenantColumn.toLowerCase())) {
    issues.push({
      field: 'tenantColumn',
      message: `租户列「${tenantColumn}」不在「${table.name}」的列清单中`
    })
  }
  const fields = config.responseFields || []
  const missing = fields.filter(field => !columnMap.has(field.name.toLowerCase())).map(field => field.name)
  if (missing.length) {
    issues.push({
      field: 'responseFields',
      message: `响应字段中有 ${missing.length} 个不在「${table.name}」的列清单中：${missing.slice(0, 10).join('、')}${missing.length > 10 ? ' 等' : ''}`
    })
  }
  const hasIdColumn = columns.some(column => column.name.toLowerCase() === 'id')
  const pickedId = fields.some(field => field.name.toLowerCase() === 'id')
  if (hasIdColumn && fields.length > 0 && !pickedId) {
    issues.push({ field: 'responseFields', message: '响应字段必须包含 id 列', hint: 'id 由平台强制包含' })
  }
  if (crudType === 'ADD' || crudType === 'UPDATE') {
    const fixed = fields.filter(field => {
      const column = columnMap.get(field.name.toLowerCase())
      if (!column) return false
      if (column.name.toLowerCase() === 'id') return false
      if (column.managed) return true
      return !!tenantColumn && column.name.toLowerCase() === tenantColumn.toLowerCase()
    })
    if (fixed.length) {
      issues.push({
        field: 'responseFields',
        message: `新增/修改类不能包含系统维护列：${fixed.map(field => field.name).join('、')}`,
        hint: '系统维护列由平台自动写入，勾选会被拒绝'
      })
    }
  }
}

/** 剔除 SQL 注释与 {{ }} 模板段（引用核对只针对真实语句） */
const stripSqlNoise = (sql: string): string =>
  sql
    .replace(/\{\{[\s\S]*?\}\}/g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')

/** FROM/JOIN 后的表引用（跳过子查询；保留别名用于限定列核对） */
interface SqlTableRef {
  name: string
  alias?: string
}

const SQL_CLAUSE_WORDS = [
  'where',
  'on',
  'join',
  'left',
  'right',
  'inner',
  'outer',
  'full',
  'cross',
  'group',
  'order',
  'limit',
  'union',
  'having',
  'set',
  'using'
]

const parseSqlTables = (sql: string): SqlTableRef[] => {
  const clean = stripSqlNoise(sql)
  const refs: SqlTableRef[] = []
  const pattern = /\b(?:from|join)\s+([`"[\]]?[\w$.]+[`"[\]]?)(?:\s+(?:as\s+)?([A-Za-z_][A-Za-z0-9_]*))?/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(clean)) !== null) {
    const raw = match[1]
    if (!raw || raw.startsWith('(')) continue
    const name = raw.replace(/[`"[\]]/g, '')
    if (!name) continue
    const aliasRaw = match[2]
    const alias = aliasRaw && !SQL_CLAUSE_WORDS.includes(aliasRaw.toLowerCase()) ? aliasRaw : undefined
    refs.push({ name, ...(alias ? { alias } : {}) })
  }
  return refs
}

/** 取表名末段（schema.table → table） */
const baseName = (name: string): string => {
  const parts = name.split('.')
  return parts[parts.length - 1]
}

/** 手写 SQL：表存在性（ERROR）与限定列存在性（WARNING，无法可靠解析则跳过） */
const checkSqlReferences = async (
  config: DynamicApi,
  cache: DyApiMetaCache,
  issues: Issue[],
  notes: Issue[]
): Promise<void> => {
  const sql = config.script || ''
  if (!sql.trim()) return
  const dsName = normalizeDsName(config.dsName)
  let tables: DyApiTableMeta[]
  try {
    tables = await getTablesMeta(cache, dsName)
  } catch (error) {
    notes.push({
      message: `元数据接口不可用（${messageOf(error) || '未知错误'}），已跳过表/列核对`,
      hint: '元数据不可达不影响应用，但请人工确认表名与字段名'
    })
    return
  }
  const known = new Map(tables.map(item => [baseName(item.name).toLowerCase(), item]))
  const refs = parseSqlTables(sql)
  if (!refs.length) {
    notes.push({ message: '未能从 SQL 中解析出 FROM/JOIN 表名，已跳过表/列核对', severity: 'warn' })
    return
  }
  const missing = refs.filter(ref => !known.has(baseName(ref.name).toLowerCase()))
  if (missing.length) {
    issues.push({
      field: 'script',
      message: `${dsLabel(dsName)}中不存在以下表/视图：${[...new Set(missing.map(ref => ref.name))].join('、')}`,
      hint: '请用 readTableMeta 查真实表名，不要凭记忆写表名'
    })
    return
  }
  // CTE / 子查询里的作用域无法静态还原，直接跳过列核对并显式说明
  const clean = stripSqlNoise(sql)
  if (/\bwith\b/i.test(clean) || /\(\s*select\b/i.test(clean)) {
    notes.push({ message: 'SQL 含 WITH/子查询，已跳过列名核对（表名已核对）' })
    return
  }
  const aliasToTable = new Map<string, string>()
  refs.forEach(ref => {
    aliasToTable.set(baseName(ref.name).toLowerCase(), baseName(ref.name))
    if (ref.alias) aliasToTable.set(ref.alias.toLowerCase(), baseName(ref.name))
  })
  const columnCache = new Map<string, Map<string, DyApiField>>()
  const loadColumns = async (tableName: string): Promise<Map<string, DyApiField>> => {
    const key = tableName.toLowerCase()
    const cached = columnCache.get(key)
    if (cached) return cached
    let list: DyApiField[] = []
    try {
      list = await getColumnsMeta(cache, dsName, tableName)
    } catch (error) {
      notes.push({
        message: `读取「${tableName}」列清单失败（${messageOf(error) || '未知错误'}），该表已跳过列核对`,
        severity: 'warn'
      })
    }
    const map = new Map(list.map(column => [column.name.toLowerCase(), column]))
    columnCache.set(key, map)
    return map
  }
  const qualified = /\b([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*|\*)\b/g
  const unknownColumns: string[] = []
  let match: RegExpExecArray | null
  while ((match = qualified.exec(clean)) !== null) {
    const qualifier = match[1].toLowerCase()
    const columnName = match[2]
    if (columnName === '*') continue
    const tableName = aliasToTable.get(qualifier)
    if (!tableName) continue
    const columns = await loadColumns(tableName)
    if (columns.size === 0) continue
    if (!columns.has(columnName.toLowerCase())) {
      unknownColumns.push(`${match[1]}.${columnName}`)
    }
  }
  if (unknownColumns.length) {
    notes.push({
      field: 'script',
      message: `以下限定列在对应表中不存在：${[...new Set(unknownColumns)].join('、')}`,
      severity: 'warn',
      hint: '请用 readTableMeta 核对字段名；若为查询别名请忽略本提醒'
    })
  }
}

/**
 * 执行四档校验
 * @param input 工作副本配置与元数据缓存
 * @returns 分档校验结果（ok=false 表示存在必须修复的问题）
 */
export async function validateDyApiConfig(input: DyApiValidateInput): Promise<AiValidateResult> {
  const items: AiValidateItem[] = []
  const config = input.config

  const metaIssues = collectMetaIssues(config)
  pushLevel(items, 'L1', '元信息', metaIssues, '元信息完整')
  if (metaIssues.some(issue => issue.severity !== 'warn')) {
    items.push({
      level: 'L2',
      title: '类型校验',
      ok: true,
      severity: 'warn',
      message: '元信息未通过，已跳过类型校验；请先修正 L1 问题'
    })
    return { ok: false, items }
  }

  const typeIssues: Issue[] = []
  const typeNotes: Issue[] = []
  const backendReached = await checkByBackend(input, typeIssues, typeNotes)
  pushLevel(items, 'L2', '类型校验', [...typeIssues, ...typeNotes], '类型校验通过')
  if (!backendReached) {
    return { ok: false, items }
  }

  const apiType = config.apiType || 'SCRIPT'
  const refIssues: Issue[] = []
  const refNotes: Issue[] = []
  if (apiType === 'TABLE') {
    await checkTableBinding(config, input.meta, refIssues, refNotes)
  } else if (apiType === 'SQL') {
    await checkSqlReferences(config, input.meta, refIssues, refNotes)
  } else if (apiType === 'DATA_FLOW') {
    await checkFlowReferences(config, input.flow ?? createFlowCache(), refIssues, refNotes)
  } else {
    refNotes.push({ message: '脚本类无表结构可核对，沙箱与编译校验已由 L2 完成' })
  }
  pushLevel(items, 'L3', '引用核对', [...refIssues, ...refNotes], '表与字段引用核对通过')

  items.push({
    level: 'L4',
    title: '试运行提示',
    ok: true,
    severity: 'warn',
    message:
      apiType === 'DATA_FLOW'
        ? 'AI 校验不执行数据处理流；应用后可到流程画布「试运行」或「调试」页签手动验证'
        : 'AI 校验不执行 SQL/脚本；应用后可到「调试」页签用示例参数试运行再发布'
  })

  return { ok: items.every(item => item.ok), items }
}
