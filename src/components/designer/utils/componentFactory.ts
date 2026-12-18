/**
 * 组件实例化与 AI 节点归一化
 *
 * 拖拽建组件的默认值来自物料注册表的 defaultSchema（ComponentPanel.cloneComponent）；
 * AI 写节点过去绕过这条链路，导致业务列表工具栏为空。本模块把「按 defaultSchema 造节点」
 * 收敛成公共工厂，并提供 AI 场景专用的归一化：默认属性打底、缺省子数组补齐、id 冲突重分配。
 */
import type { ComponentConfigModel, ComponentSchema, DesignerPlatform } from '../types'
import { componentRegistry } from '../components/registry'
import { collectChildArrays, getSlotChildren, setSlotChildren } from './componentSlots'

/** JSON 深拷贝（schema 为纯数据） */
function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/**
 * 生成组件 id（与设计器 generateId 同算法）
 *
 * 独立成纯函数：AI 工作区在 setup 之外补节点，不能走 useDesigner()（依赖 inject）。
 */
export function generateComponentId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8)
}

/** 随机字段后缀（与拖拽建组件保持一致） */
function randomFieldSuffix(): string {
  return '_' + Math.random().toString(36).substring(2, 8)
}

/** 实例化参数 */
export interface InstantiateOptions {
  /** 生成组件 id */
  idFactory(): string
  /** 顶层组件 field 是否追加随机后缀（拖拽=true；AI 写入的是真实字段路径，传 false） */
  suffixTopField?: boolean
  /** 设计器当前设备：用于合并物料 platformDefaults 中对应端的默认属性 */
  device?: "pc" | "mobile"
  /** 创建后的加工钩子（如 calendarChart 生成初始数据） */
  onCreated?(node: ComponentSchema): void
}

/** 合并物料按设备声明的默认属性（props 浅合并，设备未声明时保持原样） */
function applyPlatformDefaults(
  config: ComponentConfigModel,
  node: ComponentSchema,
  device?: "pc" | "mobile"
): void {
  const overrides = device ? config.platformDefaults?.[device] : undefined
  if (!overrides) return
  node.props = { ...(node.props ?? {}), ...deepClone(overrides) }
}

/** 递归为子组件分配 id（可选追加字段后缀） */
function assignChildIds(child: ComponentSchema, options: InstantiateOptions, suffixField: boolean): ComponentSchema {
  const next = { ...deepClone(child), id: options.idFactory() }
  if (suffixField && next.field) next.field = next.field + randomFieldSuffix()
  for (const { key, children } of collectChildArrays(next)) {
    setSlotChildren(
      next,
      key,
      children.map(item => assignChildIds(item, options, suffixField))
    )
  }
  return next
}

/**
 * 按物料默认值实例化组件（等价拖拽建组件）
 *
 * @param config  物料配置（取 defaultSchema）
 * @param options id 生成与字段后缀策略
 * @returns 新组件（含默认子组件，id 已重分配）
 */
export function instantiateComponent(config: ComponentConfigModel, options: InstantiateOptions): ComponentSchema {
  const node = {
    ...deepClone(config.defaultSchema as ComponentSchema),
    id: options.idFactory()
  }
  applyPlatformDefaults(config, node, options.device)
  if (options.suffixTopField && node.field) node.field = node.field + randomFieldSuffix()
  for (const { key, children } of collectChildArrays(node)) {
    setSlotChildren(
      node,
      key,
      children.map(child => assignChildIds(child, options, options.suffixTopField === true))
    )
  }
  options.onCreated?.(node)
  return node
}

/** 归一化结果 */
export interface HydrateResult {
  node: ComponentSchema
  /** 自动补齐的默认子数组（键 → 数量） */
  appliedDefaults: Array<{ key: string; count: number }>
  /** 模型显式清空的默认子数组（尊重 `[]`，只读列表场景） */
  omittedDefaults: string[]
  /** id 重映射（旧 → 新），供提示与引用修复追溯 */
  idRemap: Record<string, string>
  /** 提示信息（未注册组件、引用修复说明等），不阻断写入 */
  notes: string[]
}

/** 归一化参数 */
export interface HydrateOptions {
  platform: DesignerPlatform
  /** 设计器当前设备：缺省按 platform 推断（"all" 不覆盖），用于合并物料 platformDefaults */
  device?: "pc" | "mobile"
  /** 生成 id（与画布同源） */
  idFactory(): string
  /** 页面中已存在的组件 id：新节点命中即重分配，避免唯一性校验失败 */
  reservedIds?: Iterable<string>
  /** node: replace 的目标 id：锁定根节点 id，不参与冲突重分配 */
  forcedRootId?: string
  /** 创建后的加工钩子（默认子树生成后调用，如 calendarChart 初始数据） */
  onCreated?(node: ComponentSchema): void
}

/** 收集子树全部节点 */
function walkNodes(root: ComponentSchema, visit: (node: ComponentSchema) => void): void {
  visit(root)
  for (const { children } of collectChildArrays(root)) {
    children.forEach(child => walkNodes(child, visit))
  }
}

/**
 * 修复子树内对旧 id 的引用：`*ComponentId` 属性精确替换，事件/生命周期参数字符串按子串替换
 * （雪花/随机 id 长度足够，误伤业务文案的概率可忽略）
 */
function rewriteIdReferences(root: ComponentSchema, remap: Record<string, string>): void {
  const oldIds = Object.keys(remap)
  if (!oldIds.length) return
  const replaceText = (text: string) => oldIds.reduce((acc, oldId) => acc.split(oldId).join(remap[oldId]), text)
  const containsOldId = (text: string) => oldIds.some(oldId => text.includes(oldId))

  walkNodes(root, node => {
    if (node.props && typeof node.props === 'object') {
      for (const [key, value] of Object.entries(node.props)) {
        if (typeof value !== 'string') continue
        if (/ComponentId$/.test(key) && remap[value]) {
          node.props[key] = remap[value]
        } else if (containsOldId(value)) {
          node.props[key] = replaceText(value)
        }
      }
    }
    for (const actions of [node.events, node.lifecycleEvents]) {
      if (!actions) continue
      for (const action of Object.values(actions)) {
        if (!action?.params) continue
        for (const [key, value] of Object.entries(action.params)) {
          if (typeof value === 'string' && containsOldId(value)) {
            action.params[key] = replaceText(value)
          }
        }
      }
    }
  })
}

/**
 * 按物料默认值归一化 AI 写入的节点
 *
 * 合并语义：
 * - props：默认打底 + 模型覆盖（浅合并；null / "" 显式清空有效）
 * - 子数组：键缺省 → 补默认并递归分配 id；键存在（含 `[]`）→ 整体以模型为准
 * - field：保留模型值（AI 写的是真实字段路径，不加随机后缀）
 * - id：forcedRootId 锁定根 id；与页面已有 id 或同批重复时重分配，并修复子树内引用
 * - 未注册 type / 当前平台无变体：不补默认，原样返回并在 notes 说明（交给 L2 报错）
 */
export function hydrateComponent(raw: ComponentSchema, options: HydrateOptions): HydrateResult {
  const appliedDefaults: HydrateResult['appliedDefaults'] = []
  const omittedDefaults: string[] = []
  const idRemap: Record<string, string> = {}
  const notes: string[] = []
  const config = componentRegistry.findVariant(raw.type, options.platform)
  if (!config) {
    notes.push(`组件类型「${raw.type}」未注册到 ${options.platform} 平台，未补默认值`)
    return { node: deepClone(raw), appliedDefaults, omittedDefaults, idRemap, notes }
  }

  const defaults = deepClone(config.defaultSchema as ComponentSchema)
  const device = options.device ?? (options.platform === "all" ? undefined : options.platform)
  applyPlatformDefaults(config, defaults, device)
  const rawProps = raw.props && typeof raw.props === 'object' && !Array.isArray(raw.props) ? raw.props : undefined
  const mergedProps = { ...(defaults.props ?? {}), ...(rawProps ?? {}) }
  const node: ComponentSchema = {
    ...defaults,
    ...deepClone(raw),
    ...(Object.keys(mergedProps).length ? { props: mergedProps } : {}),
    id: options.forcedRootId ?? raw.id
  }
  // 默认子数组：模型没写该键才补；写了（含空数组）一律以模型为准
  for (const { key, children } of collectChildArrays(defaults)) {
    const rawChildren = getSlotChildren(raw, key)
    if (rawChildren !== undefined) {
      if (rawChildren.length === 0) omittedDefaults.push(key)
      continue
    }
    const assigned = children.map(child => assignChildIds(child, { idFactory: options.idFactory }, false))
    setSlotChildren(node, key, assigned)
    appliedDefaults.push({ key, count: assigned.length })
  }

  // id 归一化：根 id 由调用方锁定；其余与页面已有 id / 同批重复时重分配
  const reserved = new Set(options.reservedIds ?? [])
  const used = new Set<string>()
  walkNodes(node, current => {
    const isRoot = current === node
    const locked = isRoot && !!options.forcedRootId
    const duplicated = !current.id || used.has(current.id) || (reserved.has(current.id) && !locked)
    if (isRoot && locked) {
      used.add(current.id)
      return
    }
    if (duplicated) {
      const nextId = options.idFactory()
      if (current.id) idRemap[current.id] = nextId
      current.id = nextId
    }
    used.add(current.id)
  })
  if (Object.keys(idRemap).length) {
    rewriteIdReferences(node, idRemap)
    notes.push(`id 冲突已重分配：${Object.entries(idRemap).map(([oldId, nextId]) => `${oldId}→${nextId}`).join('、')}`)
  }
  options.onCreated?.(node)
  return { node, appliedDefaults, omittedDefaults, idRemap, notes }
}

/** 归一化结果的一句摘要（写入 patch summary） */
export function describeHydration(result: HydrateResult): string[] {
  const parts: string[] = []
  if (result.appliedDefaults.length) {
    parts.push(
      `已补默认子组件：${result.appliedDefaults.map(item => `${item.key} ${item.count} 个`).join('、')}`
    )
  }
  if (result.omittedDefaults.length) {
    parts.push(`已按显式空数组跳过默认子组件：${result.omittedDefaults.join('、')}`)
  }
  return parts
}
