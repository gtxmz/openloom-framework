import type {
  AiPatchOperation,
  AiPatchResult,
  AiPlan,
  AiReadRange,
  AiScene,
  AiSceneContext,
  AiTool,
  AiToolContext,
  AiToolResult,
  AiValidateResult,
  AiWorkspace
} from '@/ai/core/types'
import { registerScene } from '@/ai/core/registry'
import { COMPONENT_CATALOG } from '@/components/designer/online/componentsCatalog'
import { META_TOP_LEVEL_KEYS } from '@/components/designer/online/metaSchema'
import { buildDiffHunk } from '@/ai/core/diff'
import { formatValidateItems } from '@/ai/scenes/shared/text'
import { applySourcePatch } from './patch'
import { validateOnlineComp } from './validate'

/** 在线组件场景键（须与后端 sys_ai_scene.sceneKey 一致） */
export const ONLINE_COMP_SCENE_KEY = 'onlineComp'

/** 场景提示词版本：升级后由面板自动把旧配置刷新为最新提示词 */
export const ONLINE_COMP_PROMPT_VERSION = 3

/** 可应用快照（写入草稿时由挂载方消费） */
export interface OnlineCompSnapshot {
  source: string
  meta: string
}

/** 在线组件场景参数（由编辑页注入） */
export interface OnlineCompSceneParams {
  /** 读取当前 PC 端 SFC 源码（工作副本初值） */
  getSource(): string
  /** 读取当前元数据 JSON 文本（工作副本初值） */
  getMeta(): string
  /** 组件编码（编译需要，与草稿保存时的 code 一致） */
  getCode(): string
  /** 每次改动后通知挂载方最新工作副本（用户点「应用」时写回并即时落库） */
  onSnapshot?(snapshot: OnlineCompSnapshot): void
  /** 定位校验问题（path 形如 line:<行>[:<列>]，挂载方据此跳转编辑器） */
  onLocate?(path: string): void
}

/** 一次运行的场景会话（工作副本 + 参数），工具通过工作区回取 */
interface OnlineCompSession {
  params: OnlineCompSceneParams
  source: string
  meta: string
  patched: boolean
  patch(edit: AiPatchOperation): Promise<AiPatchResult>
  readMeta(): string
  validate(): Promise<AiValidateResult>
  snapshot(): OnlineCompSnapshot
  recordPlan(plan: AiPlan): void
}

/** 会话表：工具执行时按工作区回取，避免污染通用接口 */
const sessions = new WeakMap<AiWorkspace, OnlineCompSession>()

/** 取会话（工作区必然先创建，缺失时按空副本兜底以免中断运行） */
function sessionOf(ctx: AiToolContext): OnlineCompSession {
  return sessions.get(ctx.workspace) ?? createSession(undefined)
}

/** 从场景参数创建会话（复制一份源码与元数据作为工作副本） */
function createSession(raw: Partial<OnlineCompSceneParams> | undefined): OnlineCompSession {
  const params: OnlineCompSceneParams = {
    getSource: () => raw?.getSource?.() ?? '',
    getMeta: () => raw?.getMeta?.() ?? '',
    getCode: () => raw?.getCode?.() ?? '',
    ...(raw?.onSnapshot ? { onSnapshot: raw.onSnapshot } : {}),
    ...(raw?.onLocate ? { onLocate: raw.onLocate } : {})
  }
  const session: OnlineCompSession = {
    params,
    source: params.getSource(),
    meta: params.getMeta(),
    patched: false,
    snapshot() {
      return { source: session.source, meta: session.meta }
    },
    async patch(edit) {
      const target = (edit.target ?? '').trim()
      if (target === 'meta' || target.startsWith('meta:')) {
        return patchMeta(session, edit, target)
      }
      const outcome = applySourcePatch(session.source, edit)
      if (!outcome.ok) {
        return { ok: false, summary: outcome.summary }
      }
      session.source = outcome.source
      session.patched = true
      params.onSnapshot?.(session.snapshot())
      return { ok: true, summary: outcome.summary, ...(outcome.diff ? { diff: outcome.diff } : {}) }
    },
    readMeta() {
      return session.meta
    },
    async validate() {
      const outcome = await validateOnlineComp({ source: session.source, meta: session.meta, code: params.getCode() })
      return outcome.result
    },
    recordPlan() {
      // 计划由计划工具步骤的载荷承载，这里只保留契约入口
    }
  }
  return session
}

/** 元数据补丁：meta 整体替换或 meta:<顶层键> 字段替换 */
function patchMeta(session: OnlineCompSession, edit: AiPatchOperation, target: string): AiPatchResult {
  const key = target === 'meta' ? '' : target.slice('meta:'.length).trim()
  if (key && !META_TOP_LEVEL_KEYS.includes(key)) {
    return { ok: false, summary: `未知元数据字段「${key}」，可用：${META_TOP_LEVEL_KEYS.join('、')}` }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(edit.content ?? '')
  } catch {
    return { ok: false, summary: '元数据内容不是合法 JSON' }
  }
  let next: Record<string, unknown>
  if (!key) {
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, summary: '整体替换元数据时 content 必须是 JSON 对象' }
    }
    next = parsed as Record<string, unknown>
  } else {
    let current: Record<string, unknown>
    try {
      const parsedMeta: unknown = JSON.parse(session.meta || '{}')
      current =
        parsedMeta && typeof parsedMeta === 'object' && !Array.isArray(parsedMeta)
          ? (parsedMeta as Record<string, unknown>)
          : {}
    } catch {
      return { ok: false, summary: '当前元数据不是合法 JSON，请先用 meta 整体替换修正' }
    }
    next = { ...current }
    if (edit.op === 'delete') {
      delete next[key]
    } else {
      next[key] = parsed
    }
  }
  const before = session.meta
  const after = JSON.stringify(next, null, 2)
  session.meta = after
  session.patched = true
  session.params.onSnapshot?.(session.snapshot())
  const diff = buildDiffHunk(`元数据 · ${key || '整体'}`, before, after)
  return { ok: true, summary: `已更新元数据 ${key || '整体'}：+${diff.added} -${diff.removed}`, diff: [diff] }
}

/** 行号化文本（1 起始闭区间） */
function withLineNumbers(source: string, range?: AiReadRange): { text: string; from: number; to: number; total: number } {
  const lines = source.split(/\r?\n/)
  const total = lines.length
  const from = Math.max(1, Math.min(range?.from ?? 1, total || 1))
  const to = Math.max(from, Math.min(range?.to ?? (total || 1), total || 1))
  const text = lines
    .slice(from - 1, to)
    .map((line, index) => `${from + index} | ${line}`)
    .join('\n')
  return { text, from, to, total }
}

/** 按顶层标签定位源码块（给模型的结构索引） */
function locateBlocks(source: string): Array<{ label: string; from: number; to: number }> {
  const lines = source.split(/\r?\n/)
  const patterns: Array<{ label: 'template' | 'script' | 'style'; open: RegExp; close: RegExp }> = [
    { label: 'template', open: /^\s*<template[\s>]/, close: /^\s*<\/template>/ },
    { label: 'script', open: /^\s*<script[\s>]/, close: /^\s*<\/script>/ },
    { label: 'style', open: /^\s*<style[\s>]/, close: /^\s*<\/style>/ }
  ]
  const blocks: Array<{ label: string; from: number; to: number }> = []
  for (const pattern of patterns) {
    const from = lines.findIndex(line => pattern.open.test(line))
    if (from < 0) continue
    const closeOffset = lines.slice(from).findIndex(line => pattern.close.test(line))
    const to = closeOffset < 0 ? lines.length : from + closeOffset + 1
    blocks.push({ label: pattern.label, from: from + 1, to })
  }
  return blocks
}

/** 元数据摘要（index 用，不展开全文） */
function summarizeMeta(metaText: string): string {
  try {
    const parsed: unknown = JSON.parse(metaText || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '元数据不是 JSON 对象'
    const meta = parsed as Record<string, unknown>
    const keys = Object.keys(meta)
    if (!keys.length) return '元数据为空'
    const counts = keys
      .map(key => {
        const value = meta[key]
        return Array.isArray(value)
          ? `${key}: ${value.length} 项`
          : `${key}: ${value === undefined ? '未设置' : '已设置'}`
      })
      .join('，')
    return `元数据：${counts}`
  } catch {
    return '元数据不是合法 JSON'
  }
}

/** 创建在线组件工作区 */
function createOnlineCompWorkspace(ctx: AiSceneContext): AiWorkspace {
  const session = createSession(ctx.params as Partial<OnlineCompSceneParams> | undefined)
  const workspace: AiWorkspace = {
    index() {
      const { total } = withLineNumbers(session.source)
      const blocks = locateBlocks(session.source)
      const blockText = blocks.length
        ? blocks.map(block => `- <${block.label}> 第 ${block.from}-${block.to} 行`).join('\n')
        : '- 未识别到 template/script/style 结构'
      return [`源码总行数：${total}`, '源码结构：', blockText, summarizeMeta(session.meta)].join('\n')
    },
    read(range?: AiReadRange) {
      return withLineNumbers(session.source, range).text
    },
    patch(edit) {
      return session.patch(edit)
    },
    validate() {
      return session.validate()
    },
    locate(path: string) {
      session.params.onLocate?.(path)
    },
    presentPlan(plan) {
      session.recordPlan(plan)
    }
  }
  sessions.set(workspace, session)
  return workspace
}

/** 工具：读取源码或元数据 */
const readSourceTool: AiTool = {
  id: 'readSource',
  title: '读取源码',
  description:
    '读取工作副本的 SFC 源码指定行区间（from/to 为 1 起始闭区间，均省略时返回全文），返回内容带行号；target=meta 时返回当前元数据 JSON',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', enum: ['source', 'meta'], description: '读取目标：source（默认）或 meta' },
      from: { type: 'number', description: '起始行（1 起始，含），仅 target=source 有效' },
      to: { type: 'number', description: '结束行（含），仅 target=source 有效' }
    }
  },
  async execute(args, ctx): Promise<AiToolResult> {
    const session = sessionOf(ctx)
    if (args.target === 'meta') {
      const meta = session.readMeta()
      const limit = 6000
      const truncated = meta.length > limit
      return {
        content: truncated ? `${meta.slice(0, limit)}\n…（元数据过长已截断）` : meta,
        summary: `元数据 ${meta.length} 字${truncated ? '（已截断）' : ''}`
      }
    }
    const range: AiReadRange = {}
    if (typeof args.from === 'number') range.from = args.from
    if (typeof args.to === 'number') range.to = args.to
    const { from, to, total } = withLineNumbers(session.source, range)
    return {
      content: String(await ctx.workspace.read(range)),
      summary: `读取第 ${from}-${to} 行（共 ${total} 行）`,
      payload: { from, to }
    }
  }
}

/** 工具：定位替换（源码块/行区间/元数据字段），源码改动后立即做一次编译检查 */
const applyPatchTool: AiTool = {
  id: 'applyPatch',
  title: '应用补丁',
  description:
    '对工作副本做定位替换，不返回全文。源码定位：block:template|script|style（整块替换，content 必须含标签行）、lines:起-止（1 起始闭区间）、afterLine:行号（仅 insert）；元数据定位：meta（整体替换）或 meta:<顶层字段>（如 meta:propConfigs）。成功后立即做一次编译检查',
  parameters: {
    type: 'object',
    properties: {
      op: { type: 'string', enum: ['replace', 'insert', 'delete'], description: '操作类型' },
      target: {
        type: 'string',
        description: '定位表达式：block:template|script|style、lines:12-20、afterLine:12、meta、meta:propConfigs'
      },
      content: { type: 'string', description: '替换/插入的内容（delete 时可省略）；元数据修正时必须是合法 JSON' },
      reason: { type: 'string', description: '本次改动原因（展示用）' }
    },
    required: ['op', 'target']
  },
  async execute(args, ctx): Promise<AiToolResult> {
    const session = sessionOf(ctx)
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
    const result = await session.patch(edit)
    if (!result.ok) {
      return { content: `补丁未应用：${result.summary}`, summary: result.summary, isError: true }
    }
    const isMeta = edit.target.trim() === 'meta' || edit.target.trim().startsWith('meta:')
    let compileNote = ''
    let compileOk: boolean | undefined
    if (!isMeta) {
      const outcome = await validateOnlineComp({
        source: session.source,
        meta: session.meta,
        code: session.params.getCode()
      })
      const l1Items = outcome.result.items.filter(item => item.level === 'L1')
      const l1Failed = l1Items.filter(item => !item.ok)
      compileOk = l1Failed.length === 0
      compileNote = `\nL1 编译：${
        compileOk
          ? '通过'
          : l1Failed
              .slice(0, 3)
              .map(item => `${item.path ? `[${item.path}] ` : ''}${item.message ?? '未通过'}`)
              .join('；')
      }`
    }
    return {
      content: `${result.summary}${compileNote}\n（改动在 AI 工作副本中，用户确认后才会写入草稿）`,
      summary: result.summary,
      payload: {
        ...(result.diff ? { diff: result.diff } : {}),
        applyable: true,
        ...(compileOk !== undefined ? { compileOk } : {})
      }
    }
  }
}

/** 工具：查询可用的设计器组件目录 */
const queryCatalogTool: AiTool = {
  id: 'queryCatalog',
  title: '查询组件目录',
  description:
    '查询模板中可直接使用的组件（名称、kebab 写法、分类、精选属性）。keyword 按名称模糊匹配，category 过滤分类或来源，不传则返回前若干项',
  parameters: {
    type: 'object',
    properties: {
      keyword: { type: 'string', description: '组件名关键字（如 button、select）' },
      category: { type: 'string', description: '分类或来源（element-plus / vant / framework 或具体分类名）' },
      limit: { type: 'number', description: '返回条数上限（默认 30，最大 80）' }
    }
  },
  execute(args): AiToolResult {
    const keyword = String(args.keyword ?? '').trim().toLowerCase()
    const category = String(args.category ?? '').trim()
    const rawLimit = Number(args.limit)
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(80, rawLimit)) : 30
    const matched = COMPONENT_CATALOG.filter(item => item.usage !== 'avoid')
      .filter(item => !category || item.category === category || item.source === category)
      .filter(
        item =>
          !keyword ||
          item.name.toLowerCase().includes(keyword) ||
          (item.kebab ?? '').toLowerCase().includes(keyword) ||
          item.title.toLowerCase().includes(keyword)
      )
    const shown = matched.slice(0, limit)
    const text = shown
      .map(item => {
        const kebab = item.kebab && item.kebab !== item.name ? `（${item.kebab}）` : ''
        const props = item.props?.length ? `｜属性：${item.props.slice(0, 10).join(',')}` : ''
        return `- ${item.name}${kebab}｜${item.category}${props}`
      })
      .join('\n')
    return {
      content: text || '没有匹配的组件',
      summary: `目录命中 ${matched.length} 项，返回 ${shown.length} 项`,
      payload: { total: matched.length, shown: shown.length }
    }
  }
}

/** 工具：四档校验（合并为一个校验步骤，档位是其属性） */
const validateTool: AiTool = {
  id: 'validate',
  title: '四档校验',
  description: '对当前工作副本执行 L1 编译 → L2 组件与 SDK 白名单 → L3 元数据一致性 → L4 挂载冒烟，返回逐档结论',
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

/** 工具：提交结构计划（落到时间线计划卡） */
const presentPlanTool: AiTool = {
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

/** 在线组件场景定义 */
export const onlineCompScene: AiScene = {
  key: ONLINE_COMP_SCENE_KEY,
  title: '在线组件',
  promptVersion: ONLINE_COMP_PROMPT_VERSION,
  tools: [readSourceTool, applyPatchTool, queryCatalogTool, validateTool, presentPlanTool],
  createWorkspace: createOnlineCompWorkspace,
  //交付前必须校验通过；校验失败时最多自动修复 3 轮
  validatePolicy: { requirePass: true, maxSelfHealRounds: 3 },
  describe() {
    return [
      `【onlineComp@${ONLINE_COMP_PROMPT_VERSION}】当前场景是在线组件：产物是 PC 端 Vue 3 SFC 源码与元数据 JSON，两者都必须通过校验。`,
      '工作顺序：1) 先看结构索引并分段读取；2) 涉及整体改动时先提交结构计划；3) 用 applyPatch 做定位修改；4) 修改后执行 validate，直到四档全部通过；5) 回复用户只说明改了什么与校验结论。',
      '源码定位：block:template|script|style 整块替换（content 必须包含开闭标签行）、lines:起-止 行区间替换、afterLine:行号 仅用于 insert。',
      '元数据定位：meta 整体替换，或 meta:propConfigs / meta:eventConfigs / meta:methods / meta:slots / meta:defaultSchema 等顶层字段替换，content 必须是该字段的完整 JSON 值。',
      '编辑原则：只改必要部分，不要为展示而重写整份源码；首次创建组件或用户明确要求整理时才整块替换。',
      '平台约束：仅 PC 端；模板只能使用 queryCatalog 返回的组件，import 仅允许 vue 与 @open-loom.com/sdk；不要直接 import Element Plus。',
      '元数据要求：组件对外的属性、事件、方法、插槽必须与 defineProps/defineEmits/defineExpose/<slot> 一致，否则 L3 会失败。',
      '元数据完整性（L3 逐项校验，缺字段即失败）：propConfigs/styleConfigs 每项必须同时有 name、label、type——name 与 defineProps 的属性名一致，type 取内置控件类型（如 input、number、select、switch、color、textarea），示例 { "name": "value", "label": "值", "type": "input" }，只写 label 不写 name 会失败；eventConfigs/methods 每项必须有 name、label，name 分别与 defineEmits/defineExpose 一致；slots 每项必须有 key、label，key 与 <slot name> 一致（默认插槽用 "default"）；dropZones 每项必须有 key，与模板 <SchemaDropZone zone="..."> 一致。',
      'defaultSchema 必须是对象；defaultSchema.props/slots 为对象；ownedTable=true 时必须在 defaultSchema.props.columns 声明列（[{ "field": "字段", "label": "标签" }]）。'
    ].join('\n')
  }
}

registerScene(onlineCompScene)
