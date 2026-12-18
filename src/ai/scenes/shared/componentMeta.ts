/**
 * 设计器组件元数据详情（供 AI 工具 readSchema target=component 使用）
 *
 * 属性面板里的候选值、联动依赖与默认子组件是「设计器内才看得见」的知识，
 * 模型只拿到属性名时只能编造（业务 id、流程 id、枚举值）。本模块把这些信息
 * 结构化后下发给模型，并复用属性面板同一套候选解析（resolveOptions），避免两套口径。
 */
import type {
  ComponentConfigModel,
  ComponentSchema,
  DesignerPlatform,
  PlatformType,
  PropConfigItem
} from '@/components/designer/types'
import { componentRegistry } from '@/components/designer/components/registry'
import { resolveOptions } from '@/components/designer/panels/propEditors/utils/propUtils'
import { collectChildArrays } from '@/components/designer/utils/componentSlots'

/** 候选来源类型 */
export type CandidateKind = 'static' | 'options' | 'remote' | 'composite' | 'freeText'

/** 远程候选的数据源（对应 queryOptions 工具的 kind） */
export type CandidateSource = 'business' | 'model' | 'queryPlan' | 'workflow' | 'view' | 'dict' | 'field' | 'dept' | 'post'

/** 单个候选值 */
export interface CandidateItem {
  label: string
  value: unknown
  disabled?: boolean
}

/** 属性候选声明 */
export interface CandidateMeta {
  kind: CandidateKind
  /** 可枚举的候选（static 数组或已求值的函数式 options） */
  items?: CandidateItem[]
  /** 远程候选来源 */
  source?: CandidateSource
  /** 查询参数（businessId 等由模型按需补充） */
  query?: Record<string, unknown>
  /** 必须先写/先确定的兄弟属性 */
  dependsOn?: string[]
  multiple?: boolean
  /** 自由文本的语法或取值说明 */
  syntax?: string
  note?: string
}

/** 单个属性的元数据 */
export interface PropMeta {
  name: string
  label: string
  type: string
  defaultValue?: unknown
  /** 由 validate(undefined, props) 反推：未填即报错视为必填 */
  required: boolean
  tips?: string
  platform?: Array<PlatformType>
  /** 按默认 props 求值后该属性当前是否生效 */
  shown: boolean
  hiddenBy?: string
  candidate: CandidateMeta
}

/** 默认 schema 中某个子数组的摘要 */
export interface DefaultChildArray {
  key: string
  count: number
  children: Array<{
    type: string
    label?: string
    text?: string
    hasEvents: boolean
    hasLifecycleEvents: boolean
  }>
}

/** 默认 schema 摘要（不含大段事件代码，只说明「有什么」） */
export interface DefaultSchemaSummary {
  /** 标量默认属性 */
  props: Record<string, unknown>
  childArrays: DefaultChildArray[]
  hasEvents: boolean
  hasLifecycleEvents: boolean
}

/** 组件详情 */
export interface ComponentDetail {
  type: string
  label: string
  groupName: string
  platforms: Array<PlatformType>
  container: {
    isContainer: boolean
    slots: Array<{ key: string; label: string; default?: boolean }>
    dropZones: Array<{ key: string; label?: string; kind?: string; multiple?: boolean }>
    childArrayKeys: string[]
  }
  defaultSchema: DefaultSchemaSummary
  props: PropMeta[]
  events: Array<{ name: string; label: string; description?: string; params?: Array<{ name: string; type: string }> }>
  methods: Array<{ name: string; label: string; description?: string; returns?: string }>
  linkage: string[]
  notes: string[]
}

/** 远程候选控件 → 查询来源（与属性面板各控件的数据源一一对应） */
const REMOTE_CANDIDATES: Record<
  string,
  { source: CandidateSource; dependsOn?: string[]; note?: string }
> = {
  'biz-select': { source: 'business', note: '值为业务 id（字符串）' },
  'biz-model-select': { source: 'model', dependsOn: ['businessId'], note: '值为数据模型 id' },
  'biz-workflow-select': { source: 'workflow', dependsOn: ['businessId'], note: '值为工作流 id；留空表示该操作不支持' },
  'biz-view-select': { source: 'view', dependsOn: ['businessId'], note: '值为 {code, version}，直接取候选项的 value，不要手拼' },
  'biz-query-plan-select': { source: 'queryPlan', dependsOn: ['businessId'], note: '单选时须同时写 queryPlanModelId=queryOptions 返回的 snapshot.modelId；多选值为方案 id 数组' },
  'dict-select': { source: 'dict', note: '值为数据字典 id' },
  selectDept: { source: 'dept', note: '部门候选需在设计器中人工选择，AI 侧暂不提供' },
  selectPost: { source: 'post', note: '岗位候选需在设计器中人工选择，AI 侧暂不提供' }
}

/** 聚合型控件的说明（候选来自多个字段或业务模型，不能靠枚举） */
const COMPOSITE_CANDIDATES: Record<string, string> = {
  'biz-columns': '列配置；留空由平台按业务模型自动推导。要写时每项 field 取 queryOptions{kind:"field",fieldUsage:"column"}',
  'biz-search-fields': '查询字段配置；留空由平台按列自动推导。要写时每项 field 取 queryOptions{kind:"field",fieldUsage:"search"}',
  'biz-relation-field': '关联主表字段；候选取 queryOptions{kind:"field",fieldUsage:"relation"}',
  'column-config': '列配置；字段键需与组件绑定字段一致',
  'field-config': '字段选择；候选取决于数据源类型',
  'toolbar-buttons': '按钮清单；每项需 type/text/icon 等完整配置',
  list: '条目清单',
  tabbar: '标签页清单',
  'api-select': '接口候选来自页面 apis 定义，先确认 apis 中已有目标接口',
  'data-field': '数据字段候选来自组件绑定的接口返回结构'
}

/** 取组件生效属性：默认 schema 打底 + 各属性 defaultValue 回退（与属性面板口径一致） */
function buildEffectiveProps(config: ComponentConfigModel): Record<string, any> {
  const defaults = (config.defaultSchema.props ?? {}) as Record<string, any>
  const props: Record<string, any> = { ...defaults }
  for (const item of config.propConfigs ?? []) {
    if (props[item.name] === undefined && item.defaultValue !== undefined) {
      props[item.name] = item.defaultValue
    }
  }
  return props
}

/** 反推必填：属性未填时 validate 是否报错 */
function isRequired(item: PropConfigItem, props: Record<string, any>): boolean {
  if (!item.validate) return false
  try {
    const message = item.validate(undefined, props)
    return typeof message === 'string' && message.length > 0
  } catch {
    return false
  }
}

/** 求值单项候选 */
function resolveCandidate(
  item: PropConfigItem,
  props: Record<string, any>,
  platform: DesignerPlatform
): CandidateMeta {
  const remote = REMOTE_CANDIDATES[item.type]
  if (remote) {
    return {
      kind: 'remote',
      source: remote.source,
      dependsOn: remote.dependsOn,
      ...(item.multiple ? { multiple: true } : {}),
      query: {
        kind: remote.source,
        ...(item.queryPlanScene ? { scene: item.queryPlanScene } : {}),
        ...(item.multiple ? { multiple: true } : {})
      },
      ...(remote.note ? { note: remote.note } : {})
    }
  }
  if (item.type === 'field-config' && item.fieldSource === 'bizTable') {
    return {
      kind: 'remote',
      source: 'field',
      dependsOn: ['businessId'],
      query: { kind: 'field', fieldUsage: 'column' },
      note: '候选为当前业务的字段键'
    }
  }
  if (item.type === 'biz-create-form-title') {
    return {
      kind: 'freeText',
      syntax: '可用变量 {businessName} / {userName} / {userRealName} / 日期格式（如 {yyyyMMdd}）',
      note: '留空由平台生成默认标题'
    }
  }
  const compositeNote = COMPOSITE_CANDIDATES[item.type]
  if (compositeNote) return { kind: 'composite', note: compositeNote }

  if (item.options) {
    try {
      const items = resolveOptions(item, props, platform).map(option => ({
        label: option.label,
        value: option.value,
        ...(option.disabled ? { disabled: true } : {})
      }))
      return { kind: typeof item.options === 'function' ? 'options' : 'static', items }
    } catch {
      // 函数式候选依赖尚未确定的属性，求值失败时不臆造候选
      return { kind: 'options', note: '候选随其它属性动态变化，请先确定依赖属性' }
    }
  }
  if (item.type === 'select' || item.type === 'radio' || item.type === 'checkbox') {
    return { kind: 'static', items: [] }
  }
  return { kind: 'freeText' }
}

/** 单个属性的完整元数据 */
function buildPropMeta(
  item: PropConfigItem,
  props: Record<string, any>,
  platform: DesignerPlatform
): PropMeta {
  let shown = true
  if (item.show) {
    try {
      shown = item.show(props)
    } catch {
      shown = true
    }
  }
  return {
    name: item.name,
    label: item.label,
    type: item.type,
    ...(item.defaultValue !== undefined ? { defaultValue: item.defaultValue } : {}),
    required: isRequired(item, props),
    ...(item.tips ? { tips: item.tips } : {}),
    ...(item.platform ? { platform: item.platform } : {}),
    shown,
    ...(shown ? {} : { hiddenBy: '当前默认属性下该配置不生效' }),
    candidate: resolveCandidate(item, props, platform)
  }
}

/** 默认 schema 摘要：标量属性 + 各子数组的子节点构成（不展开事件代码） */
function summarizeDefaultSchema(config: ComponentConfigModel): DefaultSchemaSummary {
  const schema = { ...(config.defaultSchema as ComponentSchema), id: '__default__' }
  const props = (schema.props ?? {}) as Record<string, unknown>
  const scalars: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(props)) {
    const type = typeof value
    if (value === null || type === 'string' || type === 'number' || type === 'boolean') {
      scalars[key] = value
    }
  }
  const childArrays = collectChildArrays(schema).map(({ key, children }) => ({
    key,
    count: children.length,
    children: children.map(child => ({
      type: child.type,
      ...(child.label ? { label: child.label } : {}),
      ...(typeof child.props?.text === 'string' && child.props.text ? { text: child.props.text as string } : {}),
      hasEvents: !!child.events && Object.keys(child.events).length > 0,
      hasLifecycleEvents: !!child.lifecycleEvents && Object.keys(child.lifecycleEvents).length > 0
    }))
  }))
  return {
    props: scalars,
    childArrays,
    hasEvents: !!schema.events && Object.keys(schema.events).length > 0,
    hasLifecycleEvents: !!schema.lifecycleEvents && Object.keys(schema.lifecycleEvents).length > 0
  }
}

/** 生成联动说明（从候选依赖自动推导，避免逐组件手写） */
function buildLinkage(config: ComponentConfigModel, propMetas: PropMeta[], defaults: DefaultSchemaSummary): string[] {
  const lines: string[] = []
  const businessDependent = propMetas
    .filter(meta => meta.candidate.dependsOn?.includes('businessId'))
    .map(meta => meta.name)
  if (businessDependent.length) {
    lines.push(
      `修改 businessId 时必须清空并重新取值：${businessDependent.join('、')}（这些属性的候选项属于原业务，跨业务沿用会指向不存在的配置）`
    )
  }
  if (propMetas.some(meta => meta.name === 'queryPlanId')) {
    lines.push('写 queryPlanId 时必须同时写 queryPlanModelId（运行期查询需要回传归属模型）')
  }
  for (const array of defaults.childArrays) {
    lines.push(
      `新建该组件时省略 ${array.key} 即自动补齐默认子组件（${array.count} 个）；确认不要时显式写 "${array.key}": []`
    )
  }
  if (config.type === 'bizTable') {
    lines.push('业务列表的工具栏只能写 headerChildren；写进 children 不会渲染')
    lines.push('columns / searchFields 留空即按业务模型自动推导，用户未点名列或查询项时不要写')
  }
  return lines
}

/** 构造组件详情（未注册或当前平台无变体时返回 null，由调用方按未知组件处理） */
export function buildComponentDetail(type: string, platform: DesignerPlatform): ComponentDetail | null {
  const config = componentRegistry.findVariant(type, platform)
  if (!config) return null
  const props = buildEffectiveProps(config)
  const propMetas = (config.propConfigs ?? []).map(item => buildPropMeta(item, props, platform))
  // 远程候选与必填属性排前：上下文压缩截断后仍保留最关键的信息
  const priority = (meta: PropMeta) => (meta.required ? 0 : meta.candidate.kind === 'remote' ? 0 : 1)
  propMetas.sort((a, b) => priority(a) - priority(b))
  const defaults = summarizeDefaultSchema(config)
  const childArrayKeys = [
    ...defaults.childArrays.map(array => array.key),
    ...(config.slots ?? []).map(slot => `slots.${slot.key}`)
  ]
  return {
    type: config.type,
    label: config.label,
    groupName: config.groupName,
    platforms: config.platform ?? ['pc'],
    container: {
      isContainer: config.isContainer === true,
      slots: (config.slots ?? []).map(slot => ({
        key: slot.key,
        label: slot.label,
        ...(slot.default ? { default: true } : {})
      })),
      dropZones: (config.dropZones ?? []).map(zone => ({
        key: zone.key,
        ...(zone.label ? { label: zone.label } : {}),
        ...(zone.kind ? { kind: zone.kind } : {}),
        ...(zone.multiple !== undefined ? { multiple: zone.multiple } : {})
      })),
      childArrayKeys: [...new Set(childArrayKeys)]
    },
    defaultSchema: defaults,
    props: propMetas,
    events: (config.eventConfigs ?? []).map(event => ({
      name: event.name,
      label: event.label,
      ...(event.description ? { description: event.description } : {}),
      ...(event.params?.length
        ? { params: event.params.map(param => ({ name: param.name, type: param.type })) }
        : {})
    })),
    methods: (config.methods ?? []).map(method => ({
      name: method.name,
      label: method.label,
      ...(method.description ? { description: method.description } : {}),
      ...(method.returns ? { returns: method.returns } : {})
    })),
    linkage: buildLinkage(config, propMetas, defaults),
    notes: buildNotes(config, defaults, platform)
  }
}

/** 组件级注意事项 */
function buildNotes(config: ComponentConfigModel, defaults: DefaultSchemaSummary, platform: DesignerPlatform): string[] {
  const notes: string[] = []
  const platforms = config.platform ?? ['pc']
  if (!platforms.includes(platform as PlatformType)) {
    notes.push(`该组件未注册到 ${platform} 平台，不能用于当前页面`)
  }
  if (defaults.childArrays.length && config.isContainer !== true) {
    notes.push(
      `该组件没有声明为容器，但默认带子组件（${defaults.childArrays.map(array => array.key).join('、')}）；子内容仍必须放在这些键里`
    )
  }
  if (config.helperOnly) notes.push('辅助组件：不在画布中独立渲染')
  return notes
}

/** 候选文本化 */
function formatCandidate(meta: CandidateMeta): string {
  if (meta.kind === 'remote') {
    const query = meta.query ? ` ${JSON.stringify(meta.query)}` : ''
    const depends = meta.dependsOn?.length ? `｜依赖：${meta.dependsOn.join('、')}` : ''
    return `候选：queryOptions${query}${depends}${meta.note ? `｜${meta.note}` : ''}`
  }
  if (meta.kind === 'composite') return meta.note ?? '复合配置'
  if (meta.kind === 'freeText') {
    return `自由文本${meta.syntax ? `（${meta.syntax}）` : ''}${meta.note ? `｜${meta.note}` : ''}`
  }
  if (!meta.items?.length) return meta.note ?? '无固定候选'
  const items = meta.items
    .slice(0, 20)
    .map(item => `${String(item.label)}=${JSON.stringify(item.value)}${item.disabled ? '(禁用)' : ''}`)
    .join(' / ')
  const more = meta.items.length > 20 ? ` …共${meta.items.length}项` : ''
  return `候选：${items}${more}`
}

/**
 * 输出模型可见的紧凑文本
 *
 * @param detail  组件详情
 * @param options sections 指定输出分段（默认全部）；maxChars 超出时截断并标注
 */
export function formatComponentDetail(
  detail: ComponentDetail,
  options: { sections?: Array<'props' | 'events' | 'methods' | 'default' | 'linkage' | 'notes'>; maxChars?: number } = {}
): string {
  const sections = options.sections ?? ['default', 'props', 'events', 'methods', 'linkage', 'notes']
  const lines: string[] = []
  lines.push(
    `【组件 ${detail.type}｜${detail.label}｜${detail.groupName}｜平台：${detail.platforms.join('/')}】`
  )
  if (sections.includes('default')) {
    const arrays = detail.defaultSchema.childArrays
    if (arrays.length) {
      lines.push(
        `默认子组件：${arrays
          .map(array => `${array.key}(${array.count}：${array.children.map(child => child.text || child.label || child.type).join('/')})`)
          .join('；')}`
      )
    }
    const scalarKeys = Object.entries(detail.defaultSchema.props)
    if (scalarKeys.length) {
      lines.push(`默认属性：${scalarKeys.map(([key, value]) => `${key}=${JSON.stringify(value)}`).join(' ')}`)
    }
    if (detail.container.childArrayKeys.length) {
      lines.push(`可用子数组键：${detail.container.childArrayKeys.join('、')}`)
    }
    if (detail.container.dropZones.length) {
      lines.push(`落区：${detail.container.dropZones.map(zone => `${zone.key}${zone.label ? `(${zone.label})` : ''}`).join('、')}`)
    }
  }
  if (sections.includes('props')) {
    lines.push(`属性（${detail.props.length}）：`)
    detail.props.forEach((meta, index) => {
      const flags = [
        meta.required ? '必填' : '',
        meta.defaultValue !== undefined ? `默认=${JSON.stringify(meta.defaultValue)}` : '',
        meta.platform ? `平台=${meta.platform.join('/')}` : '',
        meta.shown ? '' : '当前不生效',
        meta.tips ?? ''
      ].filter(Boolean)
      lines.push(
        `${index + 1}. ${meta.name} ${meta.label}｜${meta.type}${flags.length ? `｜${flags.join('｜')}` : ''}｜${formatCandidate(meta.candidate)}`
      )
    })
  }
  if (sections.includes('events') && detail.events.length) {
    lines.push(`事件：${detail.events.map(event => `${event.name}(${event.label})`).join('、')}`)
  }
  if (sections.includes('methods') && detail.methods.length) {
    lines.push(`方法：${detail.methods.map(method => `${method.name}(方法名) ${method.label}`).join('、')}`)
  }
  if (sections.includes('linkage') && detail.linkage.length) {
    lines.push('联动：')
    detail.linkage.forEach(line => lines.push(`- ${line}`))
  }
  if (sections.includes('notes') && detail.notes.length) {
    lines.push('注意：')
    detail.notes.forEach(line => lines.push(`- ${line}`))
  }
  let text = lines.join('\n')
  const maxChars = options.maxChars ?? 8000
  if (text.length > maxChars) {
    text = `${text.slice(0, maxChars)}\n…（已截断；可用 include 参数分段读取）`
  }
  return text
}
