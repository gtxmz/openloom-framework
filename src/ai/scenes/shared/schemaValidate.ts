/**
 * 页面 Schema 通用校验（dyPage / formPage 共用）
 * L1 结构合法性、L2 组件与属性白名单、L4 离屏渲染冒烟与场景无关，统一放在共享层；
 * L3 引用/数据绑定由各场景按自身语义实现。
 */
import { createApp, h } from 'vue'
import type { App, Component } from 'vue'
import type { AiValidateItem } from '@/ai/core/types'
import type { ComponentSchema, DesignerPlatform, PageSchema } from '@/components/designer/types'
import { componentRegistry } from '@/components/designer/components/registry'
import { isOnlineComponentType } from '@/components/designer/online/constants'
import { resolveOptions } from '@/components/designer/panels/propEditors/utils/propUtils'
import { collectChildArrays, getSlotChildren } from '@/components/designer/utils/componentSlots'
import { validateSchemaPlatform } from '@/components/designer/utils/platformValidator'
import { collectPropValidationIssues } from '@/components/designer/utils/propValidation'

/** 每档最多展开的问题条数（超出只给计数，避免时间线过长） */
export const MAX_DETAILS = 8

/** 单条问题：path 为页面 Schema 内的 JSON 路径，供面板定位；severity 缺省为 error */
export interface Issue {
  message: string
  path?: string
  code?: string
  hint?: string
  severity?: 'error' | 'warn'
}

/** 取错误文本 */
export function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : String(error)
}

/** 组件 id → 组件在页面 Schema 中的 JSON 路径（重复 id 保留首次出现的位置） */
export function buildComponentPaths(schema: PageSchema): Map<string, string> {
  const map = new Map<string, string>()
  const walk = (comps: unknown[], base: string) => {
    comps.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
      const comp = raw as ComponentSchema
      const self = `${base}[${index}]`
      if (typeof comp.id === 'string' && comp.id && !map.has(comp.id)) {
        map.set(comp.id, self)
      }
      for (const { key, children } of collectChildArrays(comp)) {
        walk(children, childBase(self, key))
      }
    })
  }
  if (Array.isArray(schema?.components)) walk(schema.components, 'components')
  return map
}

/** 子数组在 JSON 路径中的段：通用槽为 slots.<槽键> */
export function childBase(self: string, key: string): string {
  return key.startsWith('slots.') ? `${self}.slots.${key.slice('slots.'.length)}` : `${self}.${key}`
}

/** 组件问题路径：有属性名时定位到 props.<属性>，否则定位组件本身 */
export function componentPath(paths: Map<string, string>, componentId: string, propName?: string): string | undefined {
  const base = paths.get(componentId)
  if (!base) return undefined
  return propName ? `${base}.props.${propName}` : base
}

/** 单条失败项 */
export function failItem(level: string, title: string, issue: Issue): AiValidateItem {
  return {
    level,
    title,
    ok: false,
    message: issue.message,
    ...(issue.severity ? { severity: issue.severity } : {}),
    ...(issue.path ? { path: issue.path } : {}),
    ...(issue.code ? { code: issue.code } : {}),
    ...(issue.hint ? { hint: issue.hint } : {})
  }
}

/** 单条提醒项（不阻断交付：ok=true + severity=warn） */
export function warnItem(level: string, title: string, issue: Issue): AiValidateItem {
  return {
    level,
    title,
    ok: true,
    severity: 'warn',
    message: issue.message,
    ...(issue.path ? { path: issue.path } : {}),
    ...(issue.code ? { code: issue.code } : {}),
    ...(issue.hint ? { hint: issue.hint } : {})
  }
}

/**
 * 一档结论：无问题时单条通过；有问题时展开为逐条明细（超出上限只给计数）
 * 错误与提醒分开展开：提醒条目 ok=true，不影响整档通过判定
 */
export function toItems(level: string, title: string, issues: Issue[], passMessage: string): AiValidateItem[] {
  const errors = issues.filter(issue => issue.severity !== 'warn')
  const warns = issues.filter(issue => issue.severity === 'warn')
  const items: AiValidateItem[] = []
  if (errors.length) {
    items.push(...errors.slice(0, MAX_DETAILS).map(issue => failItem(level, title, issue)))
    if (errors.length > MAX_DETAILS) {
      items.push(failItem(level, title, { message: `其余 ${errors.length - MAX_DETAILS} 条同类问题`, code: `${level}_MORE` }))
    }
  }
  if (warns.length) {
    items.push(...warns.slice(0, MAX_DETAILS).map(issue => warnItem(level, title, issue)))
    if (warns.length > MAX_DETAILS) {
      items.push(warnItem(level, title, { message: `其余 ${warns.length - MAX_DETAILS} 条同类提醒`, code: `${level}_MORE_WARN` }))
    }
  }
  if (!items.length) return [{ level, title, ok: true, message: passMessage }]
  // 只有提醒时补一条通过结论，避免整档看起来失败
  if (!errors.length) items.push({ level, title, ok: true, message: `通过（${warns.length} 条提醒）` })
  return items
}

/** L1：页面 Schema 结构合法性 */
export function checkStructure(schema: PageSchema): AiValidateItem[] {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return [failItem('L1', '结构合法性', { message: '页面 Schema 必须是 JSON 对象' })]
  }
  const issues: Issue[] = []
  if (typeof schema.pageName !== 'string' || !schema.pageName.trim()) {
    issues.push({ path: 'pageName', message: 'pageName 不能为空', code: 'L1_PAGE_NAME', hint: '填写页面名称' })
  }
  if (!Array.isArray(schema.components)) {
    issues.push({ path: 'components', message: 'components 必须是数组', code: 'L1_COMPONENTS', hint: '把 components 改为数组' })
  } else {
    inspectComponents(schema.components, issues, 'components')
  }
  return toItems('L1', '结构合法性', issues, '页面结构合法')
}

/** 递归检查组件最小形状与子数组类型 */
function inspectComponents(components: unknown[], issues: Issue[], base: string): void {
  components.forEach((raw, index) => {
    const self = `${base}[${index}]`
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      issues.push({ path: self, message: `${self} 不是对象`, code: 'L1_NODE_SHAPE', hint: '组件必须是 JSON 对象' })
      return
    }
    const comp = raw as ComponentSchema
    const name = comp.id || comp.type || '未命名'
    if (typeof comp.type !== 'string' || !comp.type.trim()) {
      issues.push({ path: `${self}.type`, message: `${self} 缺少组件类型 type`, code: 'L1_NODE_TYPE', hint: 'type 取组件目录中的类型名' })
    }
    if (typeof comp.id !== 'string' || !comp.id.trim()) {
      issues.push({ path: `${self}.id`, message: `${self} 缺少组件 id`, code: 'L1_NODE_ID', hint: 'id 在页面内必须唯一' })
    }
    if (comp.props !== undefined && (typeof comp.props !== 'object' || comp.props === null || Array.isArray(comp.props))) {
      issues.push({ path: `${self}.props`, message: `${self}（${name}）的 props 必须是对象`, code: 'L1_PROPS' })
    }
    for (const key of ['children', 'labelChildren', 'headerChildren', 'headerRightChildren', 'footerChildren'] as const) {
      const value = comp[key]
      if (value !== undefined && !Array.isArray(value)) {
        issues.push({ path: `${self}.${key}`, message: `${self}（${name}）的 ${key} 必须是数组`, code: 'L1_CHILDREN' })
      } else if (Array.isArray(value)) {
        inspectComponents(value, issues, `${self}.${key}`)
      }
    }
    if (comp.slots !== undefined) {
      if (!comp.slots || typeof comp.slots !== 'object' || Array.isArray(comp.slots)) {
        issues.push({ path: `${self}.slots`, message: `${self}（${name}）的 slots 必须是对象`, code: 'L1_SLOTS' })
      } else {
        for (const [slotKey, value] of Object.entries(comp.slots)) {
          if (!Array.isArray(value)) {
            issues.push({ path: `${self}.slots.${slotKey}`, message: `${self}.slots.${slotKey} 必须是数组`, code: 'L1_SLOTS' })
          } else {
            inspectComponents(value, issues, `${self}.slots.${slotKey}`)
          }
        }
      }
    }
  })
}

/** L2：组件类型在当前平台是否可用，属性配置是否满足组件声明 */
export function checkComponentAndProps(
  schema: PageSchema,
  platform: DesignerPlatform,
  paths: Map<string, string>
): AiValidateItem[] {
  const issues: Issue[] = []
  for (const error of validateSchemaPlatform(schema, platform)) {
    issues.push({
      ...(error.componentId ? { path: componentPath(paths, error.componentId, error.propName) } : {}),
      message: error.message,
      code: 'L2_PLATFORM',
      hint: '改用当前平台支持的组件或属性'
    })
  }
  for (const issue of collectPropValidationIssues(schema, platform)) {
    issues.push({
      path: componentPath(paths, issue.componentId, issue.propName),
      message: `组件「${issue.componentLabel || issue.componentType}」的属性「${issue.propLabel || issue.propName}」：${issue.message}`,
      code: 'L2_PROP'
    })
  }
  issues.push(...checkPropCandidates(schema, platform))
  issues.push(...checkDefaultChildren(schema, platform))
  return toItems('L2', '组件与属性白名单', issues, '组件类型与属性配置均通过')
}

/** 属性取值与候选项的比对键（对象值按 JSON 比对，如视图 {code, version}） */
function valueKey(value: unknown): string {
  if (value && typeof value === 'object') return JSON.stringify(value)
  return `${typeof value}:${String(value)}`
}

/**
 * 属性取值校验：枚举越界报错（阻断），未声明属性名只提醒
 *
 * 越界判定只在候选可枚举时进行：函数式候选求值抛错或结果为空时跳过（动态候选可能依然合法）。
 * 未声明属性名忽略运行时/透传私有键（__ / _ / $ 开头）与在线组件，避免误伤。
 */
export function checkPropCandidates(schema: PageSchema, platform: DesignerPlatform): Issue[] {
  const issues: Issue[] = []
  walkComponents(schema, (comp, path) => {
    const config = componentRegistry.findVariant(comp.type, platform)
    if (!config) return
    const props = comp.props && typeof comp.props === 'object' && !Array.isArray(comp.props) ? comp.props : {}
    const propConfigs = config.propConfigs ?? []
    for (const item of propConfigs) {
      if (!item.options) continue
      const value = props[item.name]
      if (value === undefined || value === null || value === '') continue
      let options: ReturnType<typeof resolveOptions>
      try {
        options = resolveOptions(item, props, platform)
      } catch {
        // 函数式候选依赖尚未确定的兄弟属性，无法判定
        continue
      }
      const usable = options.filter(option => !option.disabled)
      // 候选为空时跳过：动态候选可能来自业务数据
      if (!usable.length) continue
      const allowed = new Set(usable.map(option => valueKey(option.value)))
      const values = Array.isArray(value) ? value : [value]
      const invalid = values.filter(entry => !allowed.has(valueKey(entry)))
      if (!invalid.length) continue
      issues.push({
        path: `${path}.props.${item.name}`,
        message: `组件「${comp.id}」的属性「${item.label || item.name}」取值不在候选中：${invalid.map(entry => JSON.stringify(entry)).join('、')}`,
        code: 'L2_ENUM',
        hint: `可选值：${usable.slice(0, 8).map(option => JSON.stringify(option.value)).join('、')}${usable.length > 8 ? ` 等 ${usable.length} 项` : ''}`
      })
    }
    if (isOnlineComponentType(comp.type)) return
    const declared = new Set(propConfigs.map(item => item.name))
    const unknown = Object.keys(props).filter(key => !declared.has(key) && !/^[_$]/.test(key))
    if (unknown.length) {
      issues.push({
        path,
        message: `组件「${comp.id}」(${comp.type}) 存在未声明的属性：${unknown.slice(0, 5).join('、')}${unknown.length > 5 ? ` 等 ${unknown.length} 项` : ''}`,
        code: 'L2_UNKNOWN_PROP',
        severity: 'warn',
        hint: '确认属性名拼写；平台透传属性可保留'
      })
    }
  })
  return issues
}

/** 物料默认子组件被漏写（如业务列表工具栏按钮）：提醒而不阻断 */
export function checkDefaultChildren(schema: PageSchema, platform: DesignerPlatform): Issue[] {
  const issues: Issue[] = []
  walkComponents(schema, (comp, path) => {
    const config = componentRegistry.findVariant(comp.type, platform)
    if (!config) return
    const defaults = collectChildArrays({ ...(config.defaultSchema as ComponentSchema), id: '__default__' })
    for (const { key, children } of defaults) {
      const current = getSlotChildren(comp, key)
      if (current && current.length) continue
      // 显式关闭行为开关时不提醒（如业务列表关掉工具栏）
      if (key === 'headerChildren' && comp.props?.showToolbar === false) continue
      const names = children
        .map(child => (typeof child.props?.text === 'string' && child.props.text ? child.props.text : child.label || child.type))
        .join('/')
      issues.push({
        path,
        message: `组件「${comp.id}」的 ${key} 为空；该物料默认带 ${children.length} 个子组件（${names}）`,
        code: 'L2_DEFAULT_CHILDREN',
        severity: 'warn',
        hint: `AI 新建时省略该键即自动补齐；确实不需要请显式写 "${key}": []`
      })
    }
  })
  return issues
}

/** 遍历全树组件（含插槽子组件），回调带上组件在 Schema 中的 JSON 路径 */
export function walkComponents(schema: PageSchema, visit: (comp: ComponentSchema, path: string) => void): void {
  const walk = (comps: unknown[], base: string) => {
    comps.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') return
      const comp = raw as ComponentSchema
      const self = `${base}[${index}]`
      visit(comp, self)
      for (const { key, children } of collectChildArrays(comp)) walk(children, childBase(self, key))
    })
  }
  if (Array.isArray(schema.components)) walk(schema.components, 'components')
}

/** 冒烟前剥离会触发真实请求的配置（接口定义、生命周期事件、数据源引用） */
function sanitizeForSmoke(schema: PageSchema): PageSchema {
  const cloned = JSON.parse(JSON.stringify(schema)) as PageSchema
  delete cloned.apis
  delete cloned.pageLifecycleEvents
  const walk = (comps: unknown[]) => {
    comps.forEach(raw => {
      if (!raw || typeof raw !== 'object') return
      const comp = raw as ComponentSchema
      delete comp.lifecycleEvents
      if (comp.props && typeof comp.props === 'object') {
        delete comp.props.apiId
        delete comp.props.apiIds
      }
      for (const { children } of collectChildArrays(comp)) walk(children)
    })
  }
  if (Array.isArray(cloned.components)) walk(cloned.components)
  return cloned
}

/** L4：离屏挂载 PageRenderer，捕获首次渲染期间的同步错误（异步错误不覆盖） */
export async function checkRender(schema: PageSchema, platform: DesignerPlatform): Promise<AiValidateItem[]> {
  if (typeof document === 'undefined') {
    return [failItem('L4', '渲染冒烟', { message: '当前环境不支持离屏渲染（缺少 document）' })]
  }
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:800px;height:600px;overflow:hidden;pointer-events:none'
  document.body.appendChild(host)
  const errors: string[] = []
  let app: App | undefined
  try {
    // 动态引入渲染器：仅在有 document 的环境加载（单元测试与 SSR 不触发整条渲染依赖链）
    const [{ default: PageRenderer }, { installUploadContextDefault }] = await Promise.all([
      import('@/components/designer/renderer/PageRenderer.vue'),
      import('@/components/designer/hooks/useUploadContext')
    ])
    const sanitized = sanitizeForSmoke(schema)
    app = createApp({ render: () => h(PageRenderer as Component, { schema: sanitized, device: platform === 'mobile' ? 'mobile' : 'pc' }) })
    installUploadContextDefault(app)
    app.config.errorHandler = (error: unknown) => {
      errors.push(messageOf(error))
    }
    app.config.warnHandler = () => {
      // 离屏冒烟不关心未注册组件等告警，只捕获真实渲染错误
    }
    app.mount(host)
    await new Promise(resolve => setTimeout(resolve, 60))
    return errors.length
      ? [failItem('L4', '渲染冒烟', { message: `渲染期间报错：${errors.slice(0, 3).join('；')}` })]
      : [{ level: 'L4', title: '渲染冒烟', ok: true, message: '离屏渲染与首次渲染通过' }]
  } catch (error) {
    return [failItem('L4', '渲染冒烟', { message: messageOf(error) })]
  } finally {
    try {
      app?.unmount()
    } catch {
      // 卸载异常不影响结论
    }
    host.remove()
  }
}

/** L4 前置未执行时的占位结论 */
export function skippedRenderItem(): AiValidateItem {
  return failItem('L4', '渲染冒烟', { message: '未执行：L1 结构校验未通过' })
}
