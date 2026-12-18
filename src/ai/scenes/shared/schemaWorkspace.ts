/**
 * Schema 工作区（dyPage / formPage 共用）
 * 承载「JSON 树工作副本 + node/children/path 定位 + 差异 + 快照回灌」的通用实现；
 * 场景只提供读取、回灌、校验与定位四个钩子，不关心补丁引擎细节。
 */
import type {
  AiPatchOperation,
  AiPatchResult,
  AiPlan,
  AiReadRange,
  AiSceneContext,
  AiValidateResult,
  AiWorkspace
} from '@/ai/core/types'
import type { ComponentSchema, DesignerPlatform, PageSchema } from '@/components/designer/types'
import { collectChildArrays, getSlotChildren, isLegacyChildKey, setSlotChildren } from '@/components/designer/utils/componentSlots'
import { buildDiffHunk } from '@/ai/core/diff'
import { deleteByPath, formatJsonPath, parseJsonPath, setByPath } from './jsonPath'
import { withLineNumbers } from './text'

/** 节点归一化结果（由场景注入的 hydrator 返回） */
export interface NodeHydrateOutcome {
  node: ComponentSchema
  /** 自动补齐的默认子数组 */
  appliedDefaults: Array<{ key: string; count: number }>
  /** 模型显式清空的默认子数组 */
  omittedDefaults: string[]
  /** 提示（未注册组件、id 重分配等），写入 patch 摘要 */
  notes: string[]
}

/**
 * 节点归一化钩子：AI 写入组件节点时补默认属性/默认子组件并处理 id 冲突
 * 只在「落点确实是组件节点/子数组」时触发，写标量与整体替换不触发
 */
export interface NodeHydrator {
  hydrate(
    raw: ComponentSchema,
    context: { forcedRootId?: string; reservedIds?: string[] }
  ): NodeHydrateOutcome
}

/** 场景工作区配置：只暴露场景需要关心的四个钩子与索引摘要 */
export interface SchemaWorkspaceOptions {
  /** 读取当前编辑内容（对象或 JSON 文本） */
  readRoot(): PageSchema | string | undefined
  /** 读取当前编辑平台（缺省 pc） */
  readPlatform?(): DesignerPlatform
  /** 每次改动后通知挂载方最新工作副本（用户点「应用」时回灌并保存） */
  apply(schema: PageSchema): void
  /** 场景校验（L1–L4 由场景自行组装） */
  validate(schema: PageSchema, platform: DesignerPlatform): Promise<AiValidateResult> | AiValidateResult
  /** 按校验条目路径定位到组件（缺省不定位） */
  locate?(componentId: string, path: string): void
  /** 索引头部摘要行（场景自定：页面名称、平台、接口数等） */
  indexHeader?(schema: PageSchema, platform: DesignerPlatform): string[]
  /** 组件节点归一化（缺省不补默认值，保持原样写入） */
  hydrator?: NodeHydrator
}

/** 一次运行的场景会话（工作副本 + 平台） */
export interface SchemaSession {
  platform: DesignerPlatform
  schema: PageSchema
  patched: boolean
  snapshot(): PageSchema
  patch(edit: AiPatchOperation): AiPatchResult
  /** 整体替换工作副本（派生 / 批量换算等场景），成功后回灌并生成差异 */
  replace(next: PageSchema): AiPatchResult
  validate(): Promise<AiValidateResult>
}

/** 会话表：工具执行时按工作区回取 */
const sessions = new WeakMap<AiWorkspace, SchemaSession>()

/** 取会话（工作区必然先创建；缺失时返回空页面会话，避免工具执行中断） */
export function schemaSessionOf(ctx: { workspace: AiWorkspace }): SchemaSession {
  const session = sessions.get(ctx.workspace)
  if (session) return session
  return createEmptySession()
}

/** 空页面会话：仅用于工作区尚未创建时的兜底，不参与正常流程 */
function createEmptySession(): SchemaSession {
  const empty: PageSchema = { pageName: '', components: [] }
  return {
    platform: 'pc',
    schema: empty,
    patched: false,
    snapshot: () => cloneSchema(empty),
    patch: () => ({ ok: false, summary: '工作区未初始化，无法执行补丁' }),
    replace: () => ({ ok: false, summary: '工作区未初始化，无法替换内容' }),
    validate: async () => ({ ok: true, items: [] })
  }
}

/** JSON 深拷贝（schema 为纯数据，可安全序列化） */
export function cloneSchema<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** 把入参归一化为 PageSchema（解析失败返回空页面，交由 L1 报错） */
export function normalizeSchema(raw: PageSchema | string | undefined): PageSchema {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = null
    }
  }
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return cloneSchema(parsed as PageSchema)
  }
  return { pageName: '', components: [] }
}

/** 创建场景会话 */
export function createSchemaSession(options: SchemaWorkspaceOptions): SchemaSession {
  const platform = options.readPlatform?.() ?? 'pc'
  const session: SchemaSession = {
    platform,
    schema: normalizeSchema(options.readRoot()),
    patched: false,
    snapshot() {
      return cloneSchema(session.schema)
    },
    patch(edit) {
      return applySchemaPatch(session, options, edit)
    },
    replace(next) {
      return applySchemaReplace(session, options, next)
    },
    async validate() {
      return options.validate(session.schema, session.platform)
    }
  }
  return session
}

/** 节点定位结果：节点自身、父节点、所在子数组键与下标 */
interface NodeLocation {
  node: ComponentSchema
  parent: ComponentSchema | null
  arrayKey: string
  index: number
}

/** 在全树中按 id 定位节点（根 components 优先） */
function locateNode(schema: PageSchema, id: string): NodeLocation | null {
  const rootIndex = schema.components.findIndex(item => item.id === id)
  if (rootIndex >= 0) {
    return { node: schema.components[rootIndex], parent: null, arrayKey: 'components', index: rootIndex }
  }
  let found: NodeLocation | null = null
  const walk = (comp: ComponentSchema) => {
    if (found) return
    for (const { key, children } of collectChildArrays(comp)) {
      const index = children.findIndex(item => item.id === id)
      if (index >= 0) {
        found = { node: children[index], parent: comp, arrayKey: key, index }
        return
      }
      for (const child of children) {
        walk(child)
        if (found) return
      }
    }
  }
  for (const comp of schema.components) {
    walk(comp)
    if (found) return found
  }
  return found
}

/** 从父容器移除已定位节点 */
function removeLocated(schema: PageSchema, located: NodeLocation): void {
  if (!located.parent) {
    schema.components.splice(located.index, 1)
    return
  }
  getSlotChildren(located.parent, located.arrayKey)?.splice(located.index, 1)
}

/** 收集全树 id（用于唯一性校验与 patch 后的冲突检测） */
function collectIds(schema: PageSchema): string[] {
  const ids: string[] = []
  const walk = (comps: ComponentSchema[]) => {
    for (const comp of comps) {
      ids.push(comp.id)
      collectChildArrays(comp).forEach(({ children }) => walk(children))
    }
  }
  walk(Array.isArray(schema.components) ? schema.components : [])
  return ids
}

/** 校验单个节点的最小形状（type/id 必填） */
function assertNodeShape(value: unknown, label: string): ComponentSchema {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}必须是 JSON 对象`)
  }
  const node = value as ComponentSchema
  if (typeof node.type !== 'string' || !node.type.trim()) throw new Error(`${label}缺少组件类型 type`)
  if (typeof node.id !== 'string' || !node.id.trim()) throw new Error(`${label}缺少组件 id`)
  return node
}

/** 解析 content 为 JSON（空内容报错） */
function parseContent(edit: AiPatchOperation, label: string): unknown {
  const text = edit.content ?? ''
  if (!text.trim()) throw new Error(`${label}需要提供 content（JSON 值）`)
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new Error(`${label}的 content 不是合法 JSON：${(error as Error).message}`)
  }
}

/** 解析子数组键：children:<id>:<key>，缺省 children */
const CHILDREN_TARGET = /^children:([^:]+)(?::(.+))?$/

/** 收集若干子树内的全部 id */
function collectSubtreeIds(nodes: ComponentSchema[]): string[] {
  const ids: string[] = []
  const walk = (list: ComponentSchema[]) => {
    list.forEach(node => {
      ids.push(node.id)
      for (const { children } of collectChildArrays(node)) walk(children)
    })
  }
  walk(nodes)
  return ids
}

/** 是否像组件节点（有 type 的对象；id 可缺，归一化时补） */
function isComponentLike(value: unknown): value is ComponentSchema {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const node = value as ComponentSchema
  return typeof node.type === 'string' && !!node.type.trim()
}

/** 归一化节点（无 hydrator 时原样返回），补充说明聚合到 notes */
function hydrateNode(
  options: SchemaWorkspaceOptions,
  raw: ComponentSchema,
  context: { forcedRootId?: string; reservedIds?: string[] },
  notes: string[]
): ComponentSchema {
  const hydrator = options.hydrator
  if (!hydrator) return raw
  try {
    const outcome = hydrator.hydrate(raw, context)
    if (outcome.appliedDefaults.length) {
      notes.push(
        `已补默认子组件：${outcome.appliedDefaults.map(item => `${item.key} ${item.count} 个`).join('、')}`
      )
    }
    if (outcome.omittedDefaults.length) {
      notes.push(`按显式空数组跳过默认子组件：${outcome.omittedDefaults.join('、')}`)
    }
    notes.push(...outcome.notes)
    return outcome.node
  } catch (error) {
    // 归一化失败不阻断写入：保留原节点，交给四档校验报错
    notes.push(`默认值补齐失败（已保留原节点）：${(error as Error).message}`)
    return raw
  }
}

/** path 落点归一化：只有组件对象 / 组件数组才补默认，写标量或普通配置数组原样返回 */
function hydratePathValue(value: unknown, hydrate: (raw: ComponentSchema) => ComponentSchema): unknown {
  if (Array.isArray(value)) {
    if (!value.length || !value.every(item => isComponentLike(item))) return value
    return value.map(item => hydrate(item as ComponentSchema))
  }
  if (isComponentLike(value)) return hydrate(value)
  return value
}

/** 扫描存活节点中对已删除 id 的引用（*ComponentId 属性与事件参数），返回提示文案 */
function collectDanglingReferences(schema: PageSchema, removedIds: string[]): string[] {
  if (!removedIds.length) return []
  const hits: string[] = []
  const walk = (nodes: ComponentSchema[]) => {
    nodes.forEach(node => {
      for (const [key, value] of Object.entries(node.props ?? {})) {
        if (/ComponentId$/.test(key) && typeof value === 'string' && removedIds.includes(value)) {
          hits.push(`${node.id}.props.${key} → ${value}`)
        }
      }
      for (const actions of [node.events, node.lifecycleEvents]) {
        if (!actions) continue
        for (const action of Object.values(actions)) {
          for (const [key, value] of Object.entries(action?.params ?? {})) {
            if (typeof value !== 'string') continue
            const hitId = removedIds.find(id => value.includes(id))
            if (hitId) hits.push(`${node.id}.事件参数 ${key} → ${hitId}`)
          }
        }
      }
      for (const { children } of collectChildArrays(node)) walk(children)
    })
  }
  walk(Array.isArray(schema.components) ? schema.components : [])
  if (!hits.length) return []
  const head = hits.slice(0, 5).join('、')
  return [`发现 ${hits.length} 处仍引用已删除组件：${head}${hits.length > 5 ? ' 等' : ''}（未自动修改，请检查）`]
}

/** 执行定位替换（深拷贝成功后提交，保证原子性） */
function applySchemaPatch(session: SchemaSession, options: SchemaWorkspaceOptions, edit: AiPatchOperation): AiPatchResult {
  const target = (edit.target ?? '').trim()
  if (!target) return { ok: false, summary: '补丁未指定定位表达式' }
  const next = cloneSchema(session.schema)
  const before = JSON.stringify(session.schema, null, 2)
  let label = target
  /** 归一化说明（补默认值、id 重分配等），追加到 summary */
  const notes: string[] = []
  /** 本次被删除的 id（用于悬空引用扫描） */
  const removedIds: string[] = []

  try {
    if (target.startsWith('node:')) {
      const id = target.slice('node:'.length).trim()
      if (!id) throw new Error('node 定位缺少组件 id')
      const located = locateNode(next, id)
      if (!located) throw new Error(`未找到组件 id「${id}」`)
      if (edit.op === 'replace') {
        const rawNode = assertNodeShape(parseContent(edit, '替换节点'), `节点 ${id} `)
        if (rawNode.id !== id) {
          throw new Error(
            `node 替换不能修改组件 id（目标「${id}」，内容「${rawNode.id}」）；如需更换 id 请先用 children: 删除再插入`
          )
        }
        const reserved = collectIds(next).filter(item => item !== id)
        const node = hydrateNode(options, rawNode, { forcedRootId: id, reservedIds: reserved }, notes)
        if (!located.parent) next.components[located.index] = node
        else {
          const children = getSlotChildren(located.parent, located.arrayKey)
          if (!children) throw new Error(`组件「${located.parent.id}」的子数组「${located.arrayKey}」不存在`)
          children[located.index] = node
        }
      } else if (edit.op === 'delete') {
        removedIds.push(...collectSubtreeIds([located.node]))
        removeLocated(next, located)
      } else {
        throw new Error('node 定位不支持 insert，请用 children:<id> 追加子节点')
      }
      label = `节点 ${id}`
    } else if (CHILDREN_TARGET.test(target)) {
      const matched = CHILDREN_TARGET.exec(target) as RegExpExecArray
      const id = matched[1].trim()
      const rawKey = (matched[2] ?? 'children').trim()
      if (!isLegacyChildKey(rawKey) && !rawKey.startsWith('slots.')) {
        throw new Error(`子数组键只能是 ${['children', 'labelChildren', 'headerChildren', 'headerRightChildren', 'footerChildren', 'slots.<槽名>'].join(' / ')}`)
      }
      const located = locateNode(next, id)
      if (!located) throw new Error(`未找到组件 id「${id}」`)
      const parent = located.node
      if (edit.op === 'replace') {
        const parsed = parseContent(edit, '替换子数组')
        if (!Array.isArray(parsed)) throw new Error('替换子数组时 content 必须是 JSON 数组')
        const shaped = parsed.map((item, index) => assertNodeShape(item, `第 ${index + 1} 项`))
        // 被替换的子树将移除，其 id 可复用，不参与冲突判定
        const replacing = new Set(collectSubtreeIds(getSlotChildren(parent, rawKey) ?? []))
        const reserved = collectIds(next).filter(item => !replacing.has(item))
        setSlotChildren(
          parent,
          rawKey,
          shaped.map(item => hydrateNode(options, item, { reservedIds: reserved }, notes))
        )
      } else if (edit.op === 'insert') {
        const parsed = parseContent(edit, '插入子节点')
        const reserved = collectIds(next)
        const list = (Array.isArray(parsed) ? parsed : [parsed])
          .map((item, index) => assertNodeShape(item, `第 ${index + 1} 项`))
          .map(item => hydrateNode(options, item, { reservedIds: reserved }, notes))
        const children = getSlotChildren(parent, rawKey) ?? []
        setSlotChildren(parent, rawKey, [...children, ...list])
      } else {
        const children = getSlotChildren(parent, rawKey) ?? []
        const removeIds = (edit.content ?? '')
          .split(',')
          .map(item => item.trim())
          .filter(Boolean)
        if (removeIds.length) {
          removedIds.push(...collectSubtreeIds(children.filter(child => removeIds.includes(child.id))))
          const remaining = children.filter(child => !removeIds.includes(child.id))
          if (remaining.length === children.length) throw new Error(`子数组中没有 id 为 ${removeIds.join('、')} 的节点`)
          setSlotChildren(parent, rawKey, remaining)
        } else {
          removedIds.push(...collectSubtreeIds(children))
          setSlotChildren(parent, rawKey, [])
        }
      }
      label = `组件 ${id} 的 ${rawKey}`
    } else if (target.startsWith('path:')) {
      const tokens = parseJsonPath(target.slice('path:'.length))
      label = formatJsonPath(tokens)
      if (edit.op === 'replace') {
        const reserved = collectIds(next)
        const value = hydratePathValue(parseContent(edit, '路径赋值'), item =>
          hydrateNode(options, item, { reservedIds: reserved }, notes)
        )
        setByPath(next, tokens, value)
      } else if (edit.op === 'delete') deleteByPath(next, tokens)
      else throw new Error('path 定位不支持 insert，请用 replace 赋值或 children:<id> 追加')
    } else {
      throw new Error(`无法识别的定位表达式「${target}」，可用：node:<id>、children:<id>[:<键>]、path:<a.b[0].c>`)
    }

    const ids = collectIds(next)
    const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index)
    if (duplicated.length) throw new Error(`改动后组件 id 重复：${[...new Set(duplicated)].join('、')}`)
  } catch (error) {
    return { ok: false, summary: `补丁未应用：${(error as Error).message}` }
  }

  session.schema = next
  session.patched = true
  options.apply(cloneSchema(next))
  const after = JSON.stringify(next, null, 2)
  const diff = buildDiffHunk(`页面结构 · ${label}`, before, after)
  const extra = [...notes, ...collectDanglingReferences(next, removedIds)]
  const suffix = extra.length ? `（${extra.join('；')}）` : ''
  return { ok: true, summary: `已更新${label}：+${diff.added} -${diff.removed}${suffix}`, diff: [diff] }
}

/** 整体替换工作副本（深拷贝成功后提交，保证原子性） */
function applySchemaReplace(session: SchemaSession, options: SchemaWorkspaceOptions, next: PageSchema): AiPatchResult {
  if (!next || typeof next !== 'object' || !Array.isArray(next.components)) {
    return { ok: false, summary: '替换内容必须是包含 components 数组的页面 Schema' }
  }
  const cloned = cloneSchema(next)
  const ids = collectIds(cloned)
  const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index)
  if (duplicated.length) {
    return { ok: false, summary: `替换内容组件 id 重复：${[...new Set(duplicated)].join('、')}` }
  }
  const before = JSON.stringify(session.schema, null, 2)
  session.schema = cloned
  session.patched = true
  options.apply(cloneSchema(cloned))
  const diff = buildDiffHunk('页面结构 · 整体替换', before, JSON.stringify(cloned, null, 2))
  return { ok: true, summary: `已整体替换页面内容：+${diff.added} -${diff.removed}`, diff: [diff] }
}

/** 组件索引（层级缩进，含子数组键提示） */
function buildComponentIndex(schema: PageSchema): string {
  const lines: string[] = []
  const LIMIT = 300
  let count = 0
  const walk = (comps: ComponentSchema[], depth: number, fromKey?: string) => {
    for (const comp of comps) {
      if (count >= LIMIT) return
      count += 1
      const indent = '  '.repeat(depth)
      const field = comp.field ? `｜字段：${comp.field}` : ''
      const where = fromKey ? `（${fromKey}）` : ''
      const label = comp.label ? `｜${comp.label}` : ''
      lines.push(`${indent}- ${comp.id}｜${comp.type}${label}${field}${where}`)
      for (const { key, children } of collectChildArrays(comp)) {
        walk(children, depth + 1, key)
      }
    }
  }
  walk(Array.isArray(schema.components) ? schema.components : [], 0)
  if (count >= LIMIT) lines.push(`… 组件过多，索引已截断至 ${LIMIT} 项`)
  return lines.join('\n') || '- 暂无组件'
}

/** 按校验条目的 JSON 路径找最具体的组件（路径形如 components[0].children[1].props.label） */
export function locateComponentId(schema: PageSchema, path: string): string | null {
  let matchedId: string | null = null
  let matchedLength = -1
  const walk = (comps: unknown[], base: string) => {
    comps.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') return
      const comp = raw as ComponentSchema
      const self = `${base}[${index}]`
      const hit = path === self || path.startsWith(`${self}.`) || path.startsWith(`${self}[`)
      if (hit && self.length > matchedLength && typeof comp.id === 'string' && comp.id) {
        matchedId = comp.id
        matchedLength = self.length
      }
      for (const { key, children } of collectChildArrays(comp)) {
        const segment = key.startsWith('slots.') ? `${self}.slots.${key.slice('slots.'.length)}` : `${self}.${key}`
        walk(children, segment)
      }
    })
  }
  if (Array.isArray(schema.components)) walk(schema.components, 'components')
  return matchedId
}

/** 创建 Schema 工作区（会话同步登记，供工具按工作区回取） */
export function createSchemaWorkspace(ctx: AiSceneContext, options: SchemaWorkspaceOptions): AiWorkspace {
  const session = createSchemaSession(options)
  const workspace: AiWorkspace = {
    index() {
      const header = options.indexHeader?.(session.schema, session.platform) ?? []
      return [...header, '组件索引：', buildComponentIndex(session.schema)].join('\n')
    },
    read(range?: AiReadRange) {
      return withLineNumbers(JSON.stringify(session.schema, null, 2), range).text
    },
    patch(edit) {
      return session.patch(edit)
    },
    validate() {
      return session.validate()
    },
    presentPlan(plan: AiPlan) {
      // 计划由计划工具步骤的载荷承载，这里只保留契约入口
      void plan
    },
    locate(path: string) {
      const componentId = locateComponentId(session.schema, path)
      if (componentId) options.locate?.(componentId, path)
    }
  }
  sessions.set(workspace, session)
  void ctx
  return workspace
}
