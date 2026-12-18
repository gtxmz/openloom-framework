/**
 * 真实业务候选查询（AI 工具 queryOptions 的数据层）
 *
 * 为什么需要：业务绑定类属性的候选（业务 / 模型 / 查询方案 / 工作流 / 视图 / 字典 / 字段）
 * 全部来自接口，模型只拿到属性名时只能编造 id。本模块把属性面板同一批接口与缓存收敛成
 * 一个统一入口；任何失败都转成可读说明返回，不向上抛（网络问题不能卡住生成）。
 */
import { bizDesignApi } from '@/api/modules/system/bizDesign'
import { bizQueryPlanApi } from '@/api/modules/system/bizQueryPlan'
import { dyDictApi } from '@/api/modules/system/dict'
import { loadBizWorkflowOptions, loadBusinessList } from '@/components/designer/panels/propEditors/bizSelectShared'
import {
  BIZ_BUILTIN_FIELDS,
  loadBizTableFields,
  UNFILTERABLE_BUILTIN_KEYS
} from '@/components/designer/panels/propEditors/useBizTableFields'
import type { DesignerPlatform, DictShape } from '@/components/designer/types'
import { dictShapeMatches } from '@/components/designer/utils/dictShape'
import { filterViewOptionsByPlatform } from '@/components/designer/utils/viewPlatform'
import { excludeReadTimeCalcFields } from '@/utils/bizCalcConfig'

/** 候选查询类型（与 componentMeta 的 CandidateSource 对应） */
export type OptionKind = 'business' | 'model' | 'queryPlan' | 'workflow' | 'view' | 'dict' | 'dictItem' | 'field'

/** 字段候选用途：列配置 / 查询字段 / 关联主表字段（剔除口径各不同） */
export type FieldUsage = 'column' | 'search' | 'relation'

/** 单条候选 */
export interface OptionItem {
  label: string
  /** 必须原样写入组件属性的值（视图为 {code, version}） */
  value: unknown
  /** 附加信息（模型类型、视图类型、字段类型等），仅用于辅助判断 */
  extra?: Record<string, unknown>
  disabled?: boolean
}

/** 查询结果（失败时 items 为空且带 error） */
export interface OptionQueryResult {
  kind: OptionKind
  items: OptionItem[]
  /** 查询快照：需要随属性一起落进 schema 的派生值（如 queryPlan 的 modelId） */
  snapshot?: Record<string, unknown>
  /** 失败说明（网络/权限/参数缺失），调用方据此提示模型留空而不是编造 */
  error?: string
  /** 截断说明 */
  truncated?: string
}

/** 查询参数 */
export interface OptionQueryParams {
  kind: OptionKind
  /** 业务 id：model / queryPlan / workflow / view / field 的取值前提 */
  businessId?: string
  /** 模型 id：仅 queryPlan 使用（缺省按业务主模型） */
  modelId?: string
  /** 查询方案读场景过滤（如 LOOKUP / LIST） */
  scene?: string
  /** 字典 id：dictItem 必填 */
  dictId?: string
  /** 字典形态过滤（tree / flat） */
  dictShape?: DictShape
  /** 字段用途（默认 column） */
  fieldUsage?: FieldUsage
  /** 设计器平台（视图候选按平台过滤） */
  platform?: DesignerPlatform
  /** 名称关键字过滤 */
  keyword?: string
  /** 返回条数上限（默认 50，最大 200） */
  limit?: number
}

/** 一次返回的错误结果 */
function failure(kind: OptionKind, error: string): OptionQueryResult {
  return { kind, items: [], error }
}

/** 错误文本 */
function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : String(error)
}

/** 统一收口：关键字过滤 + 条数截断 */
function finalize(result: OptionQueryResult, params: OptionQueryParams): OptionQueryResult {
  const keyword = params.keyword?.trim().toLowerCase()
  let items = keyword ? result.items.filter(item => item.label.toLowerCase().includes(keyword)) : result.items
  const rawLimit = Number(params.limit)
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50
  if (items.length > limit) {
    result.truncated = `共 ${items.length} 项，已返回前 ${limit} 项；可用 keyword 缩小范围`
    items = items.slice(0, limit)
  }
  result.items = items
  return result
}

/** 业务候选（value=业务 id） */
async function fetchBusiness(params: OptionQueryParams): Promise<OptionQueryResult> {
  const list = await loadBusinessList()
  return {
    kind: 'business',
    items: list.map(item => ({
      label: item.name,
      value: item.id,
      ...(item.enable === false ? { disabled: true } : {}),
      extra: { moduleId: item.moduleId, enabled: item.enable !== false }
    }))
  }
}

/** 业务下数据模型清单（含模型类型，供查询方案定位主模型） */
async function loadModels(businessId: string): Promise<BizDataModel[]> {
  const { data } = await bizDesignApi().getDataModelList(businessId)
  return data ?? []
}

/** 模型候选（value=模型 id） */
async function fetchModel(params: OptionQueryParams): Promise<OptionQueryResult> {
  if (!params.businessId) return failure('model', '查询模型候选需要先提供 businessId')
  const models = await loadModels(params.businessId)
  return {
    kind: 'model',
    items: models.map(model => ({
      label: `${model.name} (${model.code})`,
      value: model.id,
      extra: { modelType: model.modelType }
    }))
  }
}

/** 工作流候选（value=工作流 id） */
async function fetchWorkflow(params: OptionQueryParams): Promise<OptionQueryResult> {
  if (!params.businessId) return failure('workflow', '查询工作流候选需要先提供 businessId')
  const options = await loadBizWorkflowOptions(params.businessId)
  return { kind: 'workflow', items: options.map(option => ({ label: option.label, value: option.value })) }
}

/** 视图候选：落库值为 {code, version}，与属性面板的 biz-view-select 一致 */
async function fetchView(params: OptionQueryParams): Promise<OptionQueryResult> {
  if (!params.businessId) return failure('view', '查询视图候选需要先提供 businessId')
  const { data } = await bizDesignApi().getViewList(params.businessId)
  // 未指定平台时不做过滤（存在性校验需要全量视图，避免把另一端有效视图判成不存在）
  const all = (data ?? []) as BizView[]
  const views = params.platform ? filterViewOptionsByPlatform(all, params.platform) : all
  return {
    kind: 'view',
    items: views.map(view => ({
      label: `${view.name}（${view.type}）`,
      value: { code: view.code, version: view.version },
      ...(view.enable === false ? { disabled: true } : {}),
      extra: { viewId: view.id, type: view.type, enabled: view.enable !== false }
    }))
  }
}

/** 数据字典候选（value=字典 id） */
async function fetchDict(params: OptionQueryParams): Promise<OptionQueryResult> {
  const { data } = await dyDictApi().getAll()
  const dicts = (data ?? []).filter(dict => dictShapeMatches(params.dictShape, dict.tree))
  return {
    kind: 'dict',
    items: dicts.map(dict => ({
      label: dict.enable === false ? `${dict.name}（已停用）` : dict.name,
      value: dict.id,
      ...(dict.enable === false ? { disabled: true } : {}),
      extra: { code: dict.code, tree: dict.tree }
    }))
  }
}

/** 字典项候选（value=字典项值，value 是字符串而非 id） */
async function fetchDictItem(params: OptionQueryParams): Promise<OptionQueryResult> {
  if (!params.dictId) return failure('dictItem', '查询字典项候选需要先提供 dictId')
  const { data } = await dyDictApi().getItemListById(params.dictId)
  return {
    kind: 'dictItem',
    items: (data ?? []).map(item => ({
      label: item.enable === false ? `${item.name}（已停用）` : item.name,
      value: item.value,
      ...(item.enable === false ? { disabled: true } : {}),
      extra: { itemId: item.id }
    }))
  }
}

/** 字段候选：剔除口径与属性面板各控件保持一致 */
async function fetchField(params: OptionQueryParams): Promise<OptionQueryResult> {
  if (!params.businessId) return failure('field', '查询字段候选需要先提供 businessId')
  const usage = params.fieldUsage ?? 'column'
  const meta = await loadBizTableFields(params.businessId)
  if (!meta) return failure('field', `未能加载业务 ${params.businessId} 的字段元数据`)

  const toItem = (field: BizDataModelField): OptionItem => ({
    label: field.name,
    value: field.fieldKey,
    extra: {
      type: field.type,
      ...(field.dictId ? { dictId: field.dictId } : {}),
      ...(field.builtIn ? { builtIn: true } : {}),
      ...(field.hidden ? { hidden: true } : {})
    }
  })

  if (usage === 'relation') {
    // 关联主表字段：实体内置列（排除伪字段）+ 模型字段（剔除读时计算与 AES 加密），与 BizRelationFieldPropEditor 一致
    const builtinOptions = BIZ_BUILTIN_FIELDS.filter(field => !UNFILTERABLE_BUILTIN_KEYS.has(field.value))
    const builtinKeys = new Set(builtinOptions.map(field => field.value))
    const modelFields = excludeReadTimeCalcFields(meta.fields).filter(
      field =>
        !builtinKeys.has(field.fieldKey) &&
        field.encryptType !== 'AES' &&
        field.platformEncryptType !== 'AES'
    )
    return {
      kind: 'field',
      items: [
        ...builtinOptions.map(field => ({ label: field.label, value: field.value, extra: { builtIn: true } })),
        ...modelFields.map(toItem)
      ]
    }
  }

  const builtinItems: OptionItem[] = BIZ_BUILTIN_FIELDS.map(field => ({
    label: field.label,
    value: field.value,
    extra: { builtIn: true }
  }))
  const modelItems = excludeReadTimeCalcFields(meta.fields).map(toItem)
  // 查询字段不含引用属性（合成键不在后端查询白名单），列配置才包含
  const refAttrItems = usage === 'column' ? meta.refAttrFields.map(toItem) : []
  return { kind: 'field', items: [...builtinItems, ...modelItems, ...refAttrItems] }
}

/** 查询方案读方式文案（与属性面板 planLabel 一致） */
function planModeLabel(mode: BizQueryPlanListDTO['mode']): string {
  return mode === 'SCRIPT' ? '脚本查询' : mode === 'HOOK' ? '钩子加工' : '模型直查'
}

/** 查询方案候选：值写 queryPlanId，同时要用 snapshot.modelId 回填 queryPlanModelId */
async function fetchQueryPlan(params: OptionQueryParams): Promise<OptionQueryResult> {
  let modelId = params.modelId?.trim() ?? ''
  let businessId = params.businessId?.trim() ?? ''
  if (!modelId && !businessId) {
    return failure('queryPlan', '查询查询方案需要提供 businessId（或 modelId）')
  }
  if (businessId) {
    const models = await loadModels(businessId)
    if (modelId) {
      // 显式指定模型时校验归属，避免跨业务沿用旧模型
      if (!models.some(model => model.id === modelId)) {
        return failure('queryPlan', `模型 ${modelId} 不属于业务 ${businessId}，请改用该业务的主模型`)
      }
    } else {
      const mainModel = models.find(model => model.modelType === 'main')
      if (!mainModel) return failure('queryPlan', `业务 ${businessId} 没有主表模型，无法查询方案`)
      modelId = mainModel.id
    }
  }
  const { data } = await bizQueryPlanApi().getModelPlans({ modelId })
  const plans = (data ?? []).filter(plan => !params.scene || plan.scene === params.scene)
  return {
    kind: 'queryPlan',
    items: plans.map(plan => ({
      label: `${plan.name}（${planModeLabel(plan.mode)}${plan.enabled ? '' : '，已停用'}）`,
      value: plan.id,
      ...(plan.enabled ? {} : { disabled: true }),
      extra: { scene: plan.scene, mode: plan.mode, modelId: plan.modelId }
    })),
    snapshot: {
      modelId,
      ...(businessId ? { businessId } : {}),
      note: '写 queryPlanId 时必须同时写 queryPlanModelId = 本快照的 modelId'
    }
  }
}

/** 按 kind 分派到具体查询：失败转成可读说明，不向上抛 */
async function runQuery(params: OptionQueryParams): Promise<OptionQueryResult> {
  const kind = params.kind
  try {
    switch (kind) {
      case 'business':
        return await fetchBusiness(params)
      case 'model':
        return await fetchModel(params)
      case 'queryPlan':
        return await fetchQueryPlan(params)
      case 'workflow':
        return await fetchWorkflow(params)
      case 'view':
        return await fetchView(params)
      case 'dict':
        return await fetchDict(params)
      case 'dictItem':
        return await fetchDictItem(params)
      case 'field':
        return await fetchField(params)
      default:
        return failure(kind, `不支持的候选类型 ${String(kind)}`)
    }
  } catch (error) {
    const label: Record<OptionKind, string> = {
      business: '业务',
      model: '数据模型',
      queryPlan: '查询方案',
      workflow: '工作流',
      view: '视图',
      dict: '数据字典',
      dictItem: '字典项',
      field: '字段'
    }
    return failure(kind, `查询${label[kind] ?? kind}候选失败：${messageOf(error)}`)
  }
}

/** 统一入口：按 kind 查询候选，失败转成可读说明（按 keyword/limit 收口后给模型看） */
export async function queryComponentOptions(params: OptionQueryParams): Promise<OptionQueryResult> {
  const result = await runQuery(params)
  return result.error ? result : finalize(result, params)
}

/** 全量候选：不做关键字过滤与条数截断（存在性校验需要完整集合，避免截断误判） */
export async function queryOptionValues(params: OptionQueryParams): Promise<OptionQueryResult> {
  return runQuery(params)
}

/** 候选结果转模型可见文本 */
export function formatOptionResult(result: OptionQueryResult): string {
  if (result.error) {
    return `候选不可用：${result.error}。请把该属性留空并在回复中说明原因，不要编造 id 或名称。`
  }
  if (!result.items.length) {
    return `候选为空（kind=${result.kind}）。可能该业务还没有配置对应数据；请留空该属性并在回复中说明，不要编造。`
  }
  const lines = [`kind=${result.kind}｜${result.items.length} 项（value 必须原样使用，不要改写）`]
  result.items.forEach((item, index) => {
    const extra = item.extra && Object.keys(item.extra).length ? ` ${JSON.stringify(item.extra)}` : ''
    lines.push(`${index + 1}. ${item.label} => ${JSON.stringify(item.value)}${item.disabled ? '（已停用）' : ''}${extra}`)
  })
  if (result.truncated) lines.push(result.truncated)
  if (result.snapshot) lines.push(`快照：${JSON.stringify(result.snapshot)}`)
  return lines.join('\n')
}
