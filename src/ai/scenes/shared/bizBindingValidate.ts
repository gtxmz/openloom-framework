/**
 * 业务绑定存在性校验（L3 的一部分）
 *
 * AI 最容易编造的就是业务 / 工作流 / 查询方案 / 视图 / 字段的 id：这些值界面上都是下拉，
 * 模型只看到属性名时无从得知真实取值。本模块在应用前用真实接口核对一遍：
 * - 业务、工作流、查询方案、详情视图不存在 → error（阻断应用）
 * - 字段不存在 → warn（读时计算等字段仍可能保留，不影响页面成立）
 * - 接口失败 / 无权限 → note（网络问题不能卡住生成，降级为说明）
 */
import type { ComponentSchema, PageSchema } from '@/components/designer/types'
import { queryOptionValues, type FieldUsage, type OptionQueryResult } from './bizOptions'
import { walkComponents, type Issue } from './schemaValidate'

/** 候选集合缓存有效期：一轮生成内多次校验复用，过期后重新查 */
const CACHE_TTL = 60_000

/** 一组候选值的判定集合 */
interface CandidateSet {
  values: Set<string>
  /** 失败说明：网络/权限问题时调用方降级为 note，不阻断 */
  error?: string
}

const cache = new Map<string, { at: number; value: Promise<CandidateSet> }>()

/** 清空缓存（单元测试与业务元数据变更后使用） */
export function resetBizBindingCache(): void {
  cache.clear()
}

/**
 * 候选值的比对键
 * <p>视图落库值是 {code, version}：code 才是稳定标识，版本升级不应判成不存在。</p>
 */
function valueKey(value: unknown): string {
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.code === 'string') return record.code
    return JSON.stringify(value)
  }
  return String(value)
}

/** 结果转集合（失败保留错误说明，集合为空） */
function settle(result: OptionQueryResult): CandidateSet {
  if (result.error) return { values: new Set(), error: result.error }
  return { values: new Set(result.items.map(item => valueKey(item.value))) }
}

/** 带 TTL 的批量加载：失败不入缓存，允许下一轮重试 */
function cached(key: string, load: () => Promise<CandidateSet>): Promise<CandidateSet> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value
  const value = load().then(result => {
    if (result.error) cache.delete(key)
    return result
  })
  cache.set(key, { at: Date.now(), value })
  return value
}

const loadBusinessSet = () =>
  cached('business', async () => settle(await queryOptionValues({ kind: 'business' })))

const loadWorkflowSet = (businessId: string) =>
  cached(`workflow:${businessId}`, async () => settle(await queryOptionValues({ kind: 'workflow', businessId })))

const loadPlanSet = (businessId: string, scene: string) =>
  cached(`plan:${businessId}:${scene}`, async () =>
    settle(await queryOptionValues({ kind: 'queryPlan', businessId, scene }))
  )

const loadViewSet = (businessId: string) =>
  cached(`view:${businessId}`, async () => settle(await queryOptionValues({ kind: 'view', businessId })))

const loadFieldSet = (businessId: string, usage: FieldUsage) =>
  cached(`field:${businessId}:${usage}`, async () =>
    settle(await queryOptionValues({ kind: 'field', businessId, fieldUsage: usage }))
  )

/** 工作流类属性（值为工作流 id） */
const WORKFLOW_PROPS = ['workflowId', 'editWorkflowId', 'deleteWorkflowId'] as const

/** 查询方案类属性（值为方案 id，按用途区分场景） */
const PLAN_PROPS: Array<{ prop: string; scene: string; multiple: boolean }> = [
  { prop: 'queryPlanId', scene: 'LIST', multiple: false },
  { prop: 'exportPlanIds', scene: 'EXPORT', multiple: true }
]

/** 单个组件的业务绑定引用 */
interface BindingRef {
  componentId: string
  path: string
  businessId: string
  workflows: Array<{ prop: string; value: string }>
  plans: Array<{ prop: string; value: string; scene: string }>
  views: Array<{ prop: string; code: string }>
  fields: Array<{ prop: string; value: string; usage: FieldUsage }>
}

/** 收集单个组件的业务绑定（没有 businessId 的组件不参与：候选全部依赖所属业务） */
function collectBinding(comp: ComponentSchema, path: string): BindingRef | null {
  const props = comp.props
  if (!props || typeof props !== 'object' || Array.isArray(props)) return null
  const businessId = typeof props.businessId === 'string' ? props.businessId.trim() : ''
  if (!businessId) return null
  const binding: BindingRef = {
    componentId: comp.id || comp.type || '未命名',
    path,
    businessId,
    workflows: [],
    plans: [],
    views: [],
    fields: []
  }
  for (const prop of WORKFLOW_PROPS) {
    const value = props[prop]
    if (typeof value === 'string' && value.trim()) binding.workflows.push({ prop, value: value.trim() })
  }
  for (const { prop, scene, multiple } of PLAN_PROPS) {
    const raw = props[prop]
    const values = multiple ? (Array.isArray(raw) ? raw : []) : [raw]
    values.forEach(value => {
      if (typeof value === 'string' && value.trim()) binding.plans.push({ prop, value: value.trim(), scene })
    })
  }
  const view = props.detailView
  if (view && typeof view === 'object' && typeof (view as { code?: unknown }).code === 'string') {
    const code = (view as { code: string }).code
    if (code) binding.views.push({ prop: 'detailView', code })
  }
  const pushColumns = (prop: string, usage: FieldUsage) => {
    const list = props[prop]
    if (!Array.isArray(list)) return
    list.forEach((item, index) => {
      if (!item || typeof item !== 'object') return
      const field = (item as { field?: unknown }).field
      if (typeof field === 'string' && field.trim()) {
        binding.fields.push({ prop: `${prop}[${index}].field`, value: field.trim(), usage })
      }
    })
  }
  pushColumns('columns', 'column')
  pushColumns('searchFields', 'search')
  const relationField = props.relationField
  if (typeof relationField === 'string' && relationField.trim()) {
    binding.fields.push({ prop: 'relationField', value: relationField.trim(), usage: 'relation' })
  }
  return binding
}

/** 单个业务的绑定核对（业务本身已确认存在） */
async function checkBinding(binding: BindingRef, issues: Issue[], notes: string[]): Promise<void> {
  const { componentId, path, businessId } = binding

  if (binding.workflows.length) {
    const set = await loadWorkflowSet(businessId)
    if (set.error) {
      notes.push(`业务 ${businessId} 的工作流候选不可用，已跳过工作流校验：${set.error}`)
    } else {
      for (const ref of binding.workflows) {
        if (set.values.has(ref.value)) continue
        issues.push({
          path: `${path}.props.${ref.prop}`,
          message: `组件「${componentId}」绑定的工作流 ${ref.value} 不在业务 ${businessId} 下`,
          code: 'L3_BIZ_WORKFLOW',
          hint: '用 queryOptions{kind:"workflow",businessId} 取真实工作流 id；该操作不需要流程时留空'
        })
      }
    }
  }

  for (const { prop, scene } of PLAN_PROPS) {
    const refs = binding.plans.filter(ref => ref.prop === prop)
    if (!refs.length) continue
    const set = await loadPlanSet(businessId, scene)
    if (set.error) {
      const label = scene === 'EXPORT' ? '导出' : '列表'
      notes.push(`业务 ${businessId} 的${label}查询方案不可用，已跳过校验：${set.error}`)
      continue
    }
    for (const ref of refs) {
      if (set.values.has(ref.value)) continue
      issues.push({
        path: `${path}.props.${prop}`,
        message: `组件「${componentId}」绑定的查询方案 ${ref.value} 不存在（业务 ${businessId} 的 ${scene} 场景）`,
        code: 'L3_BIZ_PLAN',
        hint: `用 queryOptions{kind:"queryPlan",businessId,scene:"${scene}"} 取真实方案 id；留空按模型默认查询`
      })
    }
  }

  if (binding.views.length) {
    const set = await loadViewSet(businessId)
    if (set.error) {
      notes.push(`业务 ${businessId} 的视图候选不可用，已跳过视图校验：${set.error}`)
    } else {
      for (const ref of binding.views) {
        if (set.values.has(ref.code)) continue
        issues.push({
          path: `${path}.props.${ref.prop}`,
          message: `组件「${componentId}」绑定的视图 ${ref.code} 不存在（业务 ${businessId}）`,
          code: 'L3_BIZ_VIEW',
          hint: '用 queryOptions{kind:"view",businessId} 取真实视图，值取候选项的 {code,version}'
        })
      }
    }
  }

  const usages = [...new Set(binding.fields.map(ref => ref.usage))]
  for (const usage of usages) {
    const set = await loadFieldSet(businessId, usage)
    if (set.error) {
      notes.push(`业务 ${businessId} 的字段元数据不可用，已跳过字段校验：${set.error}`)
      continue
    }
    for (const ref of binding.fields.filter(item => item.usage === usage)) {
      if (set.values.has(ref.value)) continue
      issues.push({
        severity: 'warn',
        path: `${path}.props.${ref.prop}`,
        message: `组件「${componentId}」使用的字段 ${ref.value} 不在业务 ${businessId} 的字段清单中`,
        code: 'L3_BIZ_FIELD',
        hint: `用 queryOptions{kind:"field",businessId,fieldUsage:"${usage}"} 核对；读时计算字段可保留`
      })
    }
  }
}

/**
 * 业务绑定存在性校验
 *
 * @param schema 待校验页面 Schema
 * @returns issues 为 error/warn 问题清单；notes 为无法核对时的降级说明（不阻断）
 */
export async function checkBizBindings(schema: PageSchema): Promise<{ issues: Issue[]; notes: string[] }> {
  const issues: Issue[] = []
  const notes: string[] = []
  const bindings: BindingRef[] = []
  walkComponents(schema, (comp, path) => {
    const binding = collectBinding(comp, path)
    if (binding) bindings.push(binding)
  })
  if (!bindings.length) return { issues, notes }

  const businesses = await loadBusinessSet()
  if (businesses.error) {
    notes.push(`业务候选不可用，已跳过业务绑定校验：${businesses.error}`)
  } else {
    for (const binding of bindings) {
      if (businesses.values.has(binding.businessId)) continue
      issues.push({
        path: `${binding.path}.props.businessId`,
        message: `组件「${binding.componentId}」绑定的业务 ${binding.businessId} 不存在`,
        code: 'L3_BIZ_BUSINESS',
        hint: '用 queryOptions{kind:"business"} 取真实业务 id'
      })
    }
  }

  for (const binding of bindings) {
    // 业务本身就不存在时，下游候选的结论没有意义
    if (!businesses.error && !businesses.values.has(binding.businessId)) continue
    await checkBinding(binding, issues, notes)
  }
  return { issues, notes }
}
