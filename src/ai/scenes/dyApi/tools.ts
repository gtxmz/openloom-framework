/**
 * 动态接口 AI 场景工具集
 * 只提供读取、元数据查询、定位补丁、校验与计划五类能力；
 * 不提供 debug / inferFields 等执行类工具——AI 不得自动真实执行 SQL/脚本，试运行由用户手动完成。
 */
import type { AiPatchOperation, AiPlan, AiTool, AiToolResult } from '@/ai/core/types'
import type { DfNodeTypeMeta } from '@/components/DataFlowEditor/types/meta'
import {
  dsLabel,
  filterTables,
  formatColumnLine,
  formatTableLine,
  getColumnsMeta,
  getTablesMeta,
  normalizeDsName
} from './meta'
import { formatFlowSummary, formatNodeTypeCatalog, getFlowNodeTypes, normalizeFlow } from './flow'
import { formatValidateItems } from '../shared/text'
import { dyApiSessionOf } from './workspace'

/** 表清单返回上限（默认 50，最大 200） */
const DEFAULT_TABLE_LIMIT = 50
const MAX_TABLE_LIMIT = 200

/** 取异常文本 */
const messageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : String(error ?? '')
}

/** 工具：读取当前配置 / 代码 */
const createReadConfigTool = (): AiTool => ({
  id: 'readConfig',
  title: '读取配置',
  description:
    'section=config（默认）返回当前接口配置概览与可编辑配置项；section=script 返回带行号的代码文本，可用 from/to 限定 1 起始闭区间行号。写代码前先读概览，不要一次读全文。',
  parameters: {
    type: 'object',
    properties: {
      section: { type: 'string', enum: ['config', 'script'], description: '读取目标：config（默认）/ script' },
      from: { type: 'number', description: '起始行（1 起始，含），仅 section=script 有效' },
      to: { type: 'number', description: '结束行（含），仅 section=script 有效' }
    }
  },
  async execute(args, ctx): Promise<AiToolResult> {
    if (args.section === 'script') {
      const range: { from?: number; to?: number } = {}
      if (typeof args.from === 'number') range.from = args.from
      if (typeof args.to === 'number') range.to = args.to
      const content = await ctx.workspace.read(range)
      return { content, summary: '读取代码', payload: { section: 'script', ...range } }
    }
    const content = await ctx.workspace.index()
    return { content, summary: '读取配置概览', payload: { section: 'config' } }
  }
})

/** 工具：查询数据库表/视图与列明细（AI 的数据库知识来源，必须以此为准） */
const createReadTableMetaTool = (): AiTool => ({
  id: 'readTableMeta',
  title: '查询表结构',
  description:
    '查询数据源的表/视图清单与列明细：kind=tables 返回表清单（表名｜表注释｜TABLE/VIEW，可按 keyword 按表名或表注释过滤）；kind=columns 返回指定表/多表的列明细（字段名｜物理类型｜语义类型｜注释｜系统维护标记）；kind=all 同时返回表清单与指定表列明细。表结构以本工具返回为准，禁止凭记忆编造表名、列名、类型或注释。',
  parameters: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['tables', 'columns', 'all'], description: '查询类型（默认 tables）' },
      dsName: { type: 'string', description: '数据源名称；缺省用当前接口配置的数据源，空串表示默认数据源' },
      keyword: { type: 'string', description: '表名或表注释关键字（仅 kind=tables/all 有效）' },
      table: { type: 'string', description: '单表名（kind=columns/all）' },
      tables: {
        type: 'array',
        description: '多表名（kind=columns/all，生成 JOIN SQL 时一次取齐）',
        items: { type: 'string' }
      },
      limit: { type: 'number', description: `表清单返回上限（默认 ${DEFAULT_TABLE_LIMIT}，最大 ${MAX_TABLE_LIMIT}）` }
    }
  },
  async execute(args, ctx): Promise<AiToolResult> {
    const session = dyApiSessionOf(ctx)
    const kindRaw = String(args.kind ?? 'tables').trim()
    const kind = kindRaw === 'columns' || kindRaw === 'all' ? kindRaw : 'tables'
    const dsName = args.dsName !== undefined ? normalizeDsName(args.dsName) : normalizeDsName(session.config.dsName)
    const keyword = String(args.keyword ?? '').trim()
    const rawLimit = Number(args.limit)
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(MAX_TABLE_LIMIT, Math.round(rawLimit)))
      : DEFAULT_TABLE_LIMIT
    const targets = collectTargetTables(args)
    if (kind !== 'tables' && !targets.length) {
      return {
        content: 'kind=columns/all 需要提供 table 或 tables（表名）',
        summary: '缺少表名',
        isError: true
      }
    }

    const sections: string[] = []
    let tables: DyApiTableMeta[] = []
    if (kind === 'tables' || kind === 'all') {
      try {
        tables = await getTablesMeta(session.meta, dsName)
      } catch (error) {
        return {
          content: `读取${dsLabel(dsName)}的表清单失败：${messageOf(error) || '未知错误'}`,
          summary: '表清单查询失败',
          isError: true
        }
      }
      const matched = filterTables(tables, keyword)
      const shown = matched.slice(0, limit)
      const header = `数据源：${dsLabel(dsName)}；表清单共 ${tables.length} 张${
        keyword ? `，关键字「${keyword}」命中 ${matched.length} 张` : ''
      }：`
      const lines = [header, ...shown.map(formatTableLine)]
      if (matched.length > shown.length) {
        lines.push(
          `（按 limit 仅显示前 ${shown.length} 张，共 ${matched.length} 张；请用 keyword 缩小范围，不要假定未返回的表存在）`
        )
      }
      sections.push(lines.join('\n'))
    }

    if (kind === 'columns' || kind === 'all') {
      if (!tables.length) {
        try {
          tables = await getTablesMeta(session.meta, dsName)
        } catch (error) {
          return {
            content: `读取${dsLabel(dsName)}的表清单失败：${messageOf(error) || '未知错误'}`,
            summary: '表清单查询失败',
            isError: true
          }
        }
      }
      const known = new Map(tables.map(item => [item.name.toLowerCase(), item]))
      for (const target of targets) {
        const table = known.get(target.toLowerCase())
        if (!table) {
          sections.push(`表 ${target}：在${dsLabel(dsName)}中不存在，请先用 kind=tables 确认表名`)
          continue
        }
        try {
          const columns = await getColumnsMeta(session.meta, dsName, table.name)
          if (!columns.length) {
            sections.push(`表 ${table.name}（${table.comment || '无注释'}，${table.tableType || 'TABLE'}）：未取到列清单`)
            continue
          }
          sections.push(
            [
              `表 ${table.name}（${table.comment || '无注释'}，${table.tableType || 'TABLE'}，${columns.length} 列）：`,
              ...columns.map(formatColumnLine)
            ].join('\n')
          )
        } catch (error) {
          sections.push(`表 ${table.name}：读取列清单失败（${messageOf(error) || '未知错误'}）`)
        }
      }
    }

    const content = sections.join('\n\n')
    return {
      content,
      summary: kind === 'tables' ? `表清单（${tables.length} 张）` : `表结构查询（${targets.length} 张）`,
      payload: { kind, dsName, keyword, tables: targets }
    }
  }
})

/** 收集目标表名（table + tables，忽略大小写去重） */
const collectTargetTables = (args: Record<string, unknown>): string[] => {
  const names: string[] = []
  if (typeof args.table === 'string' && args.table.trim()) names.push(args.table.trim())
  if (Array.isArray(args.tables)) {
    args.tables.forEach(item => {
      if (typeof item === 'string' && item.trim()) names.push(item.trim())
    })
  }
  const seen = new Set<string>()
  return names.filter(name => {
    const key = name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** 工具：查询数据处理流结构与可用节点类型（DATA_FLOW 类的知识来源，必须以此为准） */
const createReadFlowMetaTool = (): AiTool => ({
  id: 'readFlowMeta',
  title: '查询流程结构',
  description:
    '查询数据处理流的结构与可用节点类型：kind=flow（默认）返回当前流程的节点与连线；kind=nodeTypes 返回平台下发的节点类型清单（类型｜名称｜入出边数｜属性，* 表示必填）；kind=all 同时返回。节点类型、属性名与入出边数一律以本工具返回为准，禁止凭记忆编造。',
  parameters: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['flow', 'nodeTypes', 'all'], description: '查询类型（默认 flow）' },
      type: { type: 'string', description: '按节点类型过滤（仅 kind=nodeTypes/all 有效，如 builtin:dbRead）' }
    }
  },
  async execute(args, ctx): Promise<AiToolResult> {
    const session = dyApiSessionOf(ctx)
    const kindRaw = String(args.kind ?? 'flow').trim()
    const kind = kindRaw === 'nodeTypes' || kindRaw === 'all' ? kindRaw : 'flow'
    let nodeTypes: DfNodeTypeMeta[] = []
    try {
      nodeTypes = await getFlowNodeTypes(session.flow)
    } catch (error) {
      if (kind !== 'flow') {
        return {
          content: `读取节点类型元数据失败：${messageOf(error) || '未知错误'}`,
          summary: '节点类型查询失败',
          isError: true
        }
      }
    }
    const sections: string[] = []
    if (kind === 'flow' || kind === 'all') {
      sections.push(formatFlowSummary(normalizeFlow(session.config.flow), nodeTypes))
    }
    if (kind === 'nodeTypes' || kind === 'all') {
      const filter = String(args.type ?? '').trim()
      const list = filter ? nodeTypes.filter(meta => meta.type === filter) : nodeTypes
      sections.push(
        filter ? `节点类型「${filter}」：` : `可用节点类型共 ${list.length} 个：`,
        formatNodeTypeCatalog(list)
      )
    }
    return {
      content: sections.join('\n\n'),
      summary: kind === 'flow' ? '流程结构' : `节点类型（${nodeTypes.length} 个）`,
      payload: { kind, ...(kind === 'flow' ? {} : { types: nodeTypes.map(meta => meta.type) }) }
    }
  }
})

/** 工具：定位补丁（成功后标记可应用） */
const createApplyPatchTool = (): AiTool => ({
  id: 'applyPatch',
  title: '应用补丁',
  description:
    '修改工作副本中的接口配置：target=field:<配置项>（name/path/methods/perms/remark/apiType/dsName/tableName/crudType/tenantColumn/timeout/anonymous/asyncEnabled，replace 时 content 为 JSON 值，delete 清空可选配置）；target=script（replace，content 为完整代码文本）；target=fields（replace，content 为响应字段 JSON 数组）；target=flow（replace，content 为完整流程定义 JSON）；target=flow/node:<节点ID>（insert/replace/delete，content 为节点 JSON，delete 同时移除该节点的连线）；target=edge:<连线ID>（insert/replace/delete，content 为连线 JSON）。改动只在 AI 工作副本，用户确认后才会回填表单。',
  parameters: {
    type: 'object',
    properties: {
      op: {
        type: 'string',
        enum: ['replace', 'insert', 'delete'],
        description: '操作类型（field 支持 replace/delete；script/fields/flow 仅 replace；flow/node 与 edge 支持 insert/replace/delete）'
      },
      target: {
        type: 'string',
        description: '定位：field:<配置项>、script、fields、flow、flow/node:<节点ID>、edge:<连线ID>'
      },
      content: {
        type: 'string',
        description: '内容：配置项为 JSON 值；script 为完整代码；fields 为 JSON 数组；flow/node/edge 为对应 JSON 对象'
      },
      reason: { type: 'string', description: '本次改动原因（展示用）' }
    },
    required: ['op', 'target']
  },
  async execute(args, ctx): Promise<AiToolResult> {
    const op = args.op
    if (op !== 'replace' && op !== 'insert' && op !== 'delete') {
      return { content: 'op 只能是 replace / insert / delete', summary: '参数不合法', isError: true }
    }
    const edit: AiPatchOperation = {
      op,
      target: String(args.target ?? ''),
      ...(typeof args.content === 'string' ? { content: args.content } : {}),
      ...(typeof args.reason === 'string' ? { reason: args.reason } : {})
    }
    const result = await ctx.workspace.patch(edit)
    if (!result.ok) {
      return { content: `补丁未应用：${result.summary}`, summary: result.summary, isError: true }
    }
    return {
      content: `${result.summary}\n（改动在 AI 工作副本中，用户确认后才会回填表单）`,
      summary: result.summary,
      payload: {
        ...(result.diff ? { diff: result.diff } : {}),
        applyable: true
      }
    }
  }
})

/** 工具：四档校验 */
const createValidateTool = (): AiTool => ({
  id: 'validate',
  title: '四档校验',
  description:
    '对当前工作副本执行 L1 元信息 → L2 类型校验（后端编译/静态校验）→ L3 表与字段引用核对 → L4 试运行提示，返回逐档结论。任何改动后都必须执行，未通过不得结束。',
  parameters: { type: 'object', properties: {} },
  kind: 'VALIDATE',
  async execute(_args, ctx): Promise<AiToolResult> {
    const session = dyApiSessionOf(ctx)
    const result = await ctx.workspace.validate()
    // 表绑定类后端会清洗响应字段，校验后同步给宿主快照
    session.snapshot()
    const failed = result.items.filter(item => !item.ok)
    return {
      content: formatValidateItems(result.items),
      summary: result.ok ? '四档校验全部通过' : `未通过：${[...new Set(failed.map(item => item.level))].join('、')}`,
      payload: { items: result.items },
      isError: !result.ok
    }
  }
})

/** 工具：提交结构计划 */
const createPresentPlanTool = (): AiTool => ({
  id: 'presentPlan',
  title: '结构计划',
  description: '开始改动前先提交结构计划（标题 + 有序步骤），让用户看到将要做什么；随后按计划执行',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: '计划标题' },
      items: {
        type: 'array',
        description: '计划步骤',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: '步骤标题' },
            detail: { type: 'string', description: '补充说明' }
          },
          required: ['title']
        }
      },
      note: { type: 'string', description: '风险或前提说明' }
    },
    required: ['title', 'items']
  },
  kind: 'PLAN',
  async execute(args, ctx): Promise<AiToolResult> {
    const rawItems = Array.isArray(args.items) ? args.items : []
    const items = rawItems
      .map(item => (item && typeof item === 'object' ? (item as { title?: unknown; detail?: unknown }) : {}))
      .filter(item => typeof item.title === 'string' && item.title.trim())
      .map(item => ({
        title: String(item.title).trim(),
        ...(typeof item.detail === 'string' && item.detail.trim() ? { detail: item.detail.trim() } : {})
      }))
    if (!items.length) {
      return { content: '计划至少需要一个步骤', summary: '计划为空', isError: true }
    }
    const plan: AiPlan = {
      title: String(args.title ?? '').trim() || '实施计划',
      items,
      ...(typeof args.note === 'string' && args.note.trim() ? { note: args.note.trim() } : {})
    }
    await ctx.workspace.presentPlan(plan)
    return { content: `计划已登记（${items.length} 项），请按计划执行`, summary: plan.title, payload: plan }
  }
})

/** 创建动态接口场景工具集 */
export function createDyApiTools(): AiTool[] {
  return [
    createReadConfigTool(),
    createReadTableMetaTool(),
    createReadFlowMetaTool(),
    createApplyPatchTool(),
    createValidateTool(),
    createPresentPlanTool()
  ]
}
