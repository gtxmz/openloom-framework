import { componentRegistry } from '@/components/designer/components/registry'
import type { ComponentConfigModel, ComponentSchema, DesignerPlatform } from '@/components/designer/types'
import { collectChildArrays } from '@/components/designer/utils/componentSlots'

/** 组件目录查询结果 */
export interface CatalogQueryResult {
  text: string
  total: number
  shown: number
}

/** 单个组件的简要描述（类型 / 中文名 / 分组 / 容器能力 / 属性名 / 默认子组件） */
function describeComponent(config: ComponentConfigModel): string {
  const parts = [`- ${config.type}｜${config.label}｜分组：${config.groupName}`]
  if (config.isContainer) {
    const slotKeys = (config.slots ?? []).map(slot => slot.key)
    parts.push(slotKeys.length ? `容器（插槽：${slotKeys.join('/')}）` : '容器（children）')
  }
  if (config.dropZones?.length) {
    parts.push(`落区：${config.dropZones.map(zone => zone.key).join('/')}`)
  }
  if (config.helperOnly) parts.push('辅助组件')
  const props = (config.propConfigs ?? []).map(item => item.name).filter(Boolean)
  if (props.length) {
    const head = props.slice(0, 20).join(',')
    parts.push(`属性：${props.length > 20 ? `${head},…共${props.length}项` : head}`)
  }
  // 工具栏等默认子组件是「拖拽即有、AI 直写会丢」的关键信息，列表态也要透出
  const defaultChildren = collectChildArrays({
    ...(config.defaultSchema as Omit<ComponentSchema, 'id'>),
    id: '__catalog__'
  })
    .map(item => `${item.key}(${item.children.length})`)
    .join('/')
  if (defaultChildren) parts.push(`默认子组件：${defaultChildren}（省略该键即自动补齐，详见 readSchema target=component）`)
  parts.push('属性候选值与联动用 readSchema target=component 查询')
  return parts.join('｜')
}

/**
 * 查询设计器组件目录（按平台过滤，keyword 模糊匹配 type 与中文名）
 * 供场景工具回传给模型，避免其凭空猜测组件类型与属性名
 */
export function queryDesignerCatalog(platform: DesignerPlatform, keyword = '', limit = 30): CatalogQueryResult {
  const normalized = keyword.trim().toLowerCase()
  const all = componentRegistry
    .getByPlatform(platform)
    .filter(item => !normalized || item.type.toLowerCase().includes(normalized) || item.label.toLowerCase().includes(normalized))
  const shown = all.slice(0, Math.max(1, Math.min(80, limit)))
  return {
    text: shown.map(describeComponent).join('\n') || '没有匹配的组件',
    total: all.length,
    shown: shown.length
  }
}

/** 判断组件类型在当前平台是否已注册（未知类型在 L2 会失败） */
export function isKnownComponent(type: string, platform: DesignerPlatform): boolean {
  return componentRegistry.getByPlatform(platform).some(item => item.type === type)
}
