/**
 * PC → 移动端派生（dyPage 通用）
 * 把 PC 平台页面 Schema 转成移动端版本：常用组件按映射表换型，移动端已注册的组件原样保留，
 * 无法映射的组件显式记入 unsupported 并原样保留（不静默丢弃），由人工复核。
 */
import type { ComponentSchema, PageSchema } from '@/components/designer/types'
import { collectChildArrays } from '@/components/designer/utils/componentSlots'
import { isKnownComponent } from './catalog'

/** 映射方式：convert 换组件类型，keep 平台通用原样保留 */
export type MobileDeriveMode = 'convert' | 'keep'

/** 单条 PC → 移动端映射规则 */
export interface MobileDeriveRule {
  /** PC 组件类型 */
  pcType: string
  /** 移动端组件类型 */
  mobileType: string
  /** 映射方式 */
  mode: MobileDeriveMode
  /** 人工复核提示 */
  note?: string
}

/**
 * 常用 12 类 PC → 移动端映射
 * 只有需要换型或需要显式确认的组件列在这里；其余组件按移动端注册表判断是否通用。
 */
export const MOBILE_DERIVE_RULES: readonly MobileDeriveRule[] = [
  { pcType: 'input', mobileType: 'input', mode: 'keep' },
  { pcType: 'select', mobileType: 'select', mode: 'keep' },
  { pcType: 'datePicker', mobileType: 'datePicker', mode: 'keep' },
  { pcType: 'switch', mobileType: 'switch', mode: 'keep' },
  { pcType: 'button', mobileType: 'button', mode: 'keep' },
  {
    pcType: 'proTable',
    mobileType: 'cell',
    mode: 'convert',
    note: '表格列已转为单元格项，数据绑定与操作列需人工复核'
  },
  {
    pcType: 'card',
    mobileType: 'cell',
    mode: 'convert',
    note: '卡片内的子组件原样保留在 children 中，需人工移入移动端容器'
  },
  { pcType: 'tabs', mobileType: 'tabs', mode: 'keep' },
  { pcType: 'upload', mobileType: 'upload', mode: 'keep' },
  { pcType: 'cascader', mobileType: 'cascader', mode: 'keep' },
  { pcType: 'treeSelect', mobileType: 'treeSelect', mode: 'keep' },
  { pcType: 'richText', mobileType: 'richText', mode: 'keep', note: '富文本编辑器在移动端为占位实现，建议改为长文本' }
]

/** 一条命中记录 */
export interface MobileDeriveHit {
  id: string
  label: string
  from: string
  to: string
  /** 命中方式：convert（换型）、keep（映射表保留）、keep-platform（移动端通用） */
  mode: MobileDeriveMode | 'keep-platform'
  note?: string
}

/** 无法映射的组件（原样保留） */
export interface MobileDeriveUnsupported {
  id: string
  label: string
  type: string
  /** 组件在页面 Schema 中的 JSON 路径 */
  path: string
}

/** 派生结果 */
export interface MobileDeriveResult {
  /** 派生出的移动端页面 Schema */
  schema: PageSchema
  /** 命中的组件（换型或确认通用） */
  hits: MobileDeriveHit[]
  /** 无法映射、原样保留的组件 */
  unsupported: MobileDeriveUnsupported[]
}

/** 按 PC 类型查映射规则 */
function findRule(type: string): MobileDeriveRule | undefined {
  return MOBILE_DERIVE_RULES.find(rule => rule.pcType === type)
}

/** 表格 → 单元格：列定义转为单元格项（仅保留标题，值留空待人工绑定） */
function toCellProps(comp: ComponentSchema, items: Array<Record<string, unknown>>): Record<string, unknown> {
  return {
    ...comp.props,
    title: comp.label ?? comp.props?.title ?? '',
    border: true,
    inset: true,
    items
  }
}

/** 换型时重写属性 */
function convertProps(comp: ComponentSchema, rule: MobileDeriveRule): void {
  if (rule.pcType === 'proTable') {
    const columns = Array.isArray(comp.props?.columns) ? (comp.props?.columns as Array<Record<string, unknown>>) : []
    comp.props = toCellProps(
      comp,
      columns.map(column => ({
        title: String(column.label ?? column.prop ?? ''),
        value: ''
      }))
    )
    return
  }
  if (rule.pcType === 'card') {
    comp.props = toCellProps(comp, [])
  }
}

/** 递归改写组件树（就地修改传入的副本） */
function walk(components: ComponentSchema[], base: string, result: MobileDeriveResult): void {
  components.forEach((comp, index) => {
    if (!comp || typeof comp !== 'object' || typeof comp.type !== 'string') return
    const path = `${base}[${index}]`
    const label = comp.label || comp.type
    const rule = findRule(comp.type)
    if (rule) {
      if (rule.mode === 'convert') {
        comp.type = rule.mobileType
        convertProps(comp, rule)
      }
      result.hits.push({
        id: comp.id,
        label,
        from: rule.pcType,
        to: rule.mobileType,
        mode: rule.mode,
        ...(rule.note ? { note: rule.note } : {})
      })
    } else if (isKnownComponent(comp.type, 'mobile')) {
      result.hits.push({ id: comp.id, label, from: comp.type, to: comp.type, mode: 'keep-platform' })
    } else {
      result.unsupported.push({ id: comp.id, label, type: comp.type, path })
    }
    for (const { key, children } of collectChildArrays(comp)) {
      const segment = key.startsWith('slots.') ? `${path}.slots.${key.slice('slots.'.length)}` : `${path}.${key}`
      walk(children, segment, result)
    }
  })
}

/**
 * 派生移动端页面
 *
 * @param schema 当前（PC）页面 Schema
 * @returns 移动端 Schema、命中记录与无法映射的组件（二者均为深拷贝，不改动入参）
 */
export function deriveMobileSchema(schema: PageSchema): MobileDeriveResult {
  const cloned = JSON.parse(JSON.stringify(schema)) as PageSchema
  const result: MobileDeriveResult = { schema: cloned, hits: [], unsupported: [] }
  if (Array.isArray(cloned.components)) walk(cloned.components, 'components', result)
  return result
}

/** 派生结论文案（工具回传给模型） */
export function formatDeriveSummary(result: MobileDeriveResult): string {
  const converted = result.hits.filter(hit => hit.mode === 'convert')
  const unsupported = result.unsupported
  const lines = [
    `派生完成：换型 ${converted.length} 个，平台通用 ${result.hits.length - converted.length} 个，无法映射 ${unsupported.length} 个。`
  ]
  for (const hit of converted) {
    lines.push(`- ${hit.label}：${hit.from} → ${hit.to}${hit.note ? `（${hit.note}）` : ''}`)
  }
  for (const item of unsupported.slice(0, 10)) {
    lines.push(`- 无法映射（原样保留）：${item.label}（${item.type}）@ ${item.path}`)
  }
  if (unsupported.length > 10) lines.push(`- 其余 ${unsupported.length - 10} 个无法映射组件略`)
  lines.push('结果已写入 AI 工作副本，请在时间线查看差异，人工复核后应用。')
  return lines.join('\n')
}
