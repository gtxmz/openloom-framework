/**
 * Schema 场景通用工具（dyPage / formPage 共用）
 * 读取、定位补丁、四档校验与结构计划四个工具只依赖工作区契约与共享会话，与场景无关。
 */
import type { AiPatchOperation, AiPlan, AiReadRange, AiTool, AiToolResult } from '@/ai/core/types'
import { formatOptionResult, queryComponentOptions } from './bizOptions'
import type { FieldUsage, OptionKind } from './bizOptions'
import { queryDesignerCatalog } from './catalog'
import { buildComponentDetail, formatComponentDetail } from './componentMeta'
import { formatValidateItems } from './text'
import { schemaSessionOf } from './schemaWorkspace'

/** 通用工具配置：仅校验工具的描述与标题随场景档位不同 */
export interface SchemaToolsOptions {
  /** 校验工具标题（默认「四档校验」） */
  validateTitle?: string
  /** 校验工具描述（默认 L1 结构 → L2 组件与属性 → L3 引用完整性 → L4 渲染冒烟） */
  validateDescription?: string
}

/** 工具：读取页面 Schema / 组件目录 / 结构索引 / 单组件详情 */
function createReadSchemaTool(): AiTool {
  return {
    id: 'readSchema',
    title: '读取页面',
    description:
      'target=schema（默认）返回带行号的格式化页面 JSON，可用 from/to 限定行区间；target=index 返回组件结构索引；target=catalog 返回当前平台可用组件列表（用于选型）；target=component 返回单个组件的完整详情（属性名/类型/默认值/候选值来源/联动/事件/方法/默认子组件），写组件前必须查询。',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          enum: ['schema', 'index', 'catalog', 'component'],
          description: '读取目标：schema（默认）/ index（结构索引）/ catalog（组件列表）/ component（单组件详情）'
        },
        type: { type: 'string', description: '组件类型，仅 target=component 必填（如 bizTable）' },
        include: {
          type: 'string',
          description: '仅 target=component 有效：逗号分隔的分段，可选 default,props,events,methods,linkage,notes；省略返回全部'
        },
        from: { type: 'number', description: '起始行（1 起始，含），仅 target=schema 有效' },
        to: { type: 'number', description: '结束行（含），仅 target=schema 有效' },
        keyword: { type: 'string', description: '组件名关键字（如 table、select），仅 target=catalog 有效' },
        limit: { type: 'number', description: '目录返回条数上限（默认 30，最大 80）' }
      }
    },
    async execute(args, ctx): Promise<AiToolResult> {
      const session = schemaSessionOf(ctx)
      if (args.target === 'index') {
        const content = await ctx.workspace.index()
        return {
          content,
          summary: `组件结构索引（${content.split(/\r?\n/).filter(Boolean).length} 行）`,
          payload: { target: 'index' }
        }
      }
      if (args.target === 'component') {
        const type = String(args.type ?? '').trim()
        if (!type) {
          return { content: 'target=component 需要提供组件类型 type', summary: '缺少组件类型', isError: true }
        }
        const detail = buildComponentDetail(type, session.platform)
        if (!detail) {
          return {
            content: `组件「${type}」在当前平台（${session.platform}）未注册。请先用 readSchema target=catalog 确认类型。`,
            summary: `未找到组件 ${type}`,
            isError: true
          }
        }
        const sections = parseDetailSections(args.include)
        return {
          content: formatComponentDetail(detail, sections ? { sections } : {}),
          summary: `组件 ${type} 详情：${detail.props.length} 个属性${detail.defaultSchema.childArrays.length ? `、${detail.defaultSchema.childArrays.map(item => `${item.key} ${item.count} 个默认子组件`).join('、')}` : ''}`,
          payload: detail
        }
      }
      if (args.target === 'catalog') {
        const rawLimit = Number(args.limit)
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(80, rawLimit)) : 30
        const result = queryDesignerCatalog(session.platform, String(args.keyword ?? ''), limit)
        return {
          content: result.text,
          summary: `组件目录命中 ${result.total} 项，返回 ${result.shown} 项`,
          payload: { total: result.total, shown: result.shown }
        }
      }
      const range: AiReadRange = {}
      if (typeof args.from === 'number') range.from = args.from
      if (typeof args.to === 'number') range.to = args.to
      const content = await ctx.workspace.read(range)
      const lines = JSON.stringify(session.schema, null, 2).split(/\r?\n/)
      const total = lines.length || 1
      const from = Math.max(1, Math.min(range.from ?? 1, total))
      const to = Math.max(from, Math.min(range.to ?? total, total))
      return {
        content,
        summary: `读取第 ${from}-${to} 行（共 ${total} 行）`,
        payload: { from, to }
      }
    }
  }
}

/** 组件详情的分段参数（非法值忽略；全部非法/未传时返回 undefined 表示输出全部） */
function parseDetailSections(raw: unknown): Array<'props' | 'events' | 'methods' | 'default' | 'linkage' | 'notes'> | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  const allowed = ['props', 'events', 'methods', 'default', 'linkage', 'notes'] as const
  const parsed = raw
    .split(',')
    .map(item => item.trim())
    .filter((item): item is (typeof allowed)[number] => (allowed as readonly string[]).includes(item))
  return parsed.length ? parsed : undefined
}

/** 工具：查询属性的真实候选值（业务绑定类属性写值前必须先查） */
function createQueryOptionsTool(): AiTool {
  return {
    id: 'queryOptions',
    title: '查询候选值',
    description:
      '查询业务绑定类属性的真实候选值：business（业务）/ model（数据模型，需 businessId）/ queryPlan（查询方案，需 businessId，返回 snapshot.modelId 须一并写入 queryPlanModelId）/ workflow（工作流，需 businessId）/ view（详情视图，需 businessId，值为 {code,version}）/ dict（数据字典）/ dictItem（字典项，需 dictId）/ field（业务字段，需 businessId）。返回的 value 必须原样写入组件属性，禁止改写或拼接；查询失败时请留空该属性并向用户说明，不要编造。',
    parameters: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['business', 'model', 'queryPlan', 'workflow', 'view', 'dict', 'dictItem', 'field'],
          description: '候选类型'
        },
        businessId: { type: 'string', description: '业务 id（model/queryPlan/workflow/view/field 需要）' },
        modelId: { type: 'string', description: '模型 id（仅 queryPlan，缺省按业务主模型）' },
        scene: { type: 'string', description: '查询方案的读场景过滤（可选，如 LOOKUP / LIST）' },
        dictId: { type: 'string', description: '字典 id（仅 dictItem）' },
        dictShape: { type: 'string', enum: ['tree', 'flat'], description: '字典形态过滤（仅 dict）' },
        fieldUsage: {
          type: 'string',
          enum: ['column', 'search', 'relation'],
          description: '字段用途（仅 field，默认 column）：列配置 / 查询字段 / 关联主表字段'
        },
        keyword: { type: 'string', description: '名称关键字过滤' },
        limit: { type: 'number', description: '返回条数上限（默认 50，最大 200）' }
      },
      required: ['kind']
    },
    async execute(args, ctx): Promise<AiToolResult> {
      const allowed: OptionKind[] = ['business', 'model', 'queryPlan', 'workflow', 'view', 'dict', 'dictItem', 'field']
      const kind = String(args.kind ?? '').trim() as OptionKind
      if (!allowed.includes(kind)) {
        return {
          content: `kind 只能取：${allowed.join(' / ')}`,
          summary: 'kind 不合法',
          isError: true
        }
      }
      const usageValues: FieldUsage[] = ['column', 'search', 'relation']
      const usageRaw = String(args.fieldUsage ?? '').trim() as FieldUsage
      // 面板预选的业务作为缺省范围（模型未显式给 businessId 时生效）
      const scopedBusinessId = typeof ctx.params?.scopeBusinessId === 'string' ? ctx.params.scopeBusinessId : ''
      const businessId = String(args.businessId ?? '').trim() || scopedBusinessId
      const result = await queryComponentOptions({
        kind,
        ...(businessId ? { businessId } : {}),
        ...(String(args.modelId ?? '').trim() ? { modelId: String(args.modelId).trim() } : {}),
        ...(String(args.scene ?? '').trim() ? { scene: String(args.scene).trim() } : {}),
        ...(String(args.dictId ?? '').trim() ? { dictId: String(args.dictId).trim() } : {}),
        ...(args.dictShape === 'tree' || args.dictShape === 'flat' ? { dictShape: args.dictShape } : {}),
        ...(usageValues.includes(usageRaw) ? { fieldUsage: usageRaw } : {}),
        ...(String(args.keyword ?? '').trim() ? { keyword: String(args.keyword).trim() } : {}),
        ...(typeof args.limit === 'number' ? { limit: args.limit } : {}),
        platform: schemaSessionOf(ctx).platform
      })
      return {
        content: formatOptionResult(result),
        summary: result.error ? `候选查询失败：${kind}` : `${kind} 候选 ${result.items.length} 项`,
        payload: result,
        isError: !!result.error
      }
    }
  }
}

/** 工具：定位替换（节点/子数组/JSON 路径），成功后标记可应用 */
function createApplyPatchTool(): AiTool {
  return {
    id: 'applyPatch',
    title: '应用补丁',
    description:
      '对页面 Schema 做定位替换，不返回全文。定位：node:<id>（整节点替换或删除）、children:<id>[:<键>]（子数组替换/追加/删除）、path:<a.b[0].c>（按路径赋值或删除）。成功后改动仅在 AI 工作副本，用户确认后才会回灌画布',
    parameters: {
      type: 'object',
      properties: {
        op: { type: 'string', enum: ['replace', 'insert', 'delete'], description: '操作类型' },
        target: {
          type: 'string',
          description: '定位表达式：node:<id>、children:<id>[:children|labelChildren|headerChildren|headerRightChildren|footerChildren|slots.<槽名>]、path:components[2].props.label'
        },
        content: { type: 'string', description: '替换/插入的 JSON 内容；delete 时 node 不需要、children 可为要删除的子节点 id' },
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
      const result = schemaSessionOf(ctx).patch(edit)
      if (!result.ok) {
        return { content: `补丁未应用：${result.summary}`, summary: result.summary, isError: true }
      }
      return {
        content: `${result.summary}\n（改动在 AI 工作副本中，用户确认后才会回灌画布）`,
        summary: result.summary,
        payload: {
          ...(result.diff ? { diff: result.diff } : {}),
          applyable: true
        }
      }
    }
  }
}

/** 工具：四档校验 */
function createValidateTool(options: SchemaToolsOptions): AiTool {
  return {
    id: 'validate',
    title: options.validateTitle ?? '四档校验',
    description: options.validateDescription ?? '对当前页面 Schema 执行 L1 结构合法性 → L2 组件与属性白名单 → L3 引用完整性 → L4 离屏渲染冒烟，返回逐档结论',
    parameters: { type: 'object', properties: {} },
    kind: 'VALIDATE',
    async execute(_args, ctx): Promise<AiToolResult> {
      const result = await ctx.workspace.validate()
      const failed = result.items.filter(item => !item.ok)
      return {
        content: formatValidateItems(result.items),
        summary: result.ok ? '四档校验全部通过' : `未通过：${[...new Set(failed.map(item => item.level))].join('、')}`,
        payload: { items: result.items },
        isError: !result.ok
      }
    }
  }
}

/** 工具：提交结构计划 */
function createPresentPlanTool(): AiTool {
  return {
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
      return {
        content: `计划已登记（${items.length} 项），请按计划执行`,
        summary: plan.title,
        payload: plan
      }
    }
  }
}

/** 创建 Schema 场景工具集（读取、候选查询、补丁、校验、计划） */
export function createSchemaTools(options: SchemaToolsOptions = {}): AiTool[] {
  return [
    createReadSchemaTool(),
    createQueryOptionsTool(),
    createApplyPatchTool(),
    createValidateTool(options),
    createPresentPlanTool()
  ]
}
