import type { AiSceneContext, AiWorkspace } from '@/ai/core/types'
import type { ComponentSchema, DesignerPlatform, PageSchema } from '@/components/designer/types'
import type { DataModel } from '@/components/WorkflowEditor/types'
import { generateComponentId, hydrateComponent } from '@/components/designer/utils/componentFactory'
import { collectChildArrays } from '@/components/designer/utils/componentSlots'
import {
  createSchemaWorkspace,
  schemaSessionOf,
  type SchemaSession,
  type SchemaWorkspaceOptions
} from '../shared/schemaWorkspace'
import { validateFormPageSchema } from './validate'

/** 模型字段清单最多列出条数（超出只给总数，避免索引过长） */
const MODEL_FIELD_LIMIT = 200

/** 可应用快照（写入草稿时由挂载方消费） */
export interface FormPageSnapshot {
  schema: PageSchema
}

/** 业务表单场景参数（由视图设计器注入） */
export interface FormPageSceneParams {
  /** 读取当前画布 schema（对象或 JSON 文本） */
  getSchema(): PageSchema | string | undefined
  /** 当前编辑平台（缺省 pc） */
  getPlatform?(): DesignerPlatform
  /** 当前视图所属业务 id（用于业务绑定属性的候选查询） */
  getBusinessId?(): string | number | undefined
  /** 当前业务的模型字段（用于字段绑定校验与索引清单） */
  getDataModel?(): DataModel[] | undefined
  /** 每次改动后通知挂载方最新工作副本（用户点「应用」时回灌画布并保存） */
  onSnapshot?(snapshot: FormPageSnapshot): void
  /** 选中画布节点（面板点击校验条目定位时调用） */
  onLocate?(componentId: string): void
}

/** 一次运行的场景会话（工作副本 + 平台） */
export type FormPageSession = SchemaSession

/** 取会话（工作区必然先创建，缺失时按空页面兜底以免中断运行） */
export function sessionOf(ctx: { workspace: AiWorkspace }): SchemaSession {
  return schemaSessionOf(ctx)
}

/** 统计模型字段总数（含子表字段） */
function countFields(models: DataModel[]): number {
  let total = 0
  const walk = (list: DataModel[]) => {
    for (const field of list) {
      total += 1
      if (field.children?.length) walk(field.children)
    }
  }
  walk(models)
  return total
}

/** 模型字段索引行：字段ID｜字段名｜中文名｜类型（子表字段缩进一层） */
function modelFieldLines(models: DataModel[]): string[] {
  if (!models.length) {
    return ['数据模型字段：未提供（无法绑定模型字段）']
  }
  const lines: string[] = []
  let listed = 0
  const walk = (list: DataModel[], depth: number) => {
    for (const field of list) {
      if (listed >= MODEL_FIELD_LIMIT) return
      listed += 1
      const indent = '  '.repeat(depth)
      const tags = [
        field.type,
        field.subTable ? '子表' : '',
        field.required ? '必填' : '',
        field.derived ? '派生' : '',
        field.refAttr ? '引用属性' : ''
      ]
        .filter(Boolean)
        .join('/')
      lines.push(`${indent}- ${field.id}｜${field.fieldKey}｜${field.label}｜${tags}`)
      if (field.children?.length) walk(field.children, depth + 1)
    }
  }
  walk(models, 0)
  const total = countFields(models)
  const header = `数据模型字段（共 ${total} 项，格式：字段ID｜字段名｜中文名｜类型）：`
  if (total > listed) lines.push(`… 字段过多，仅列出前 ${listed} 项`)
  return [header, ...lines]
}

/** 递归遍历组件及其全部子组件 */
function walkComponentTree(node: ComponentSchema, visit: (node: ComponentSchema) => void): void {
  visit(node)
  for (const { children } of collectChildArrays(node)) children.forEach(child => walkComponentTree(child, visit))
}

/** 节点是否带有效字段名 */
function hasFieldValue(node: ComponentSchema): boolean {
  return typeof node.field === 'string' && node.field.trim() !== ''
}

/** 物料默认值可能带出的字段绑定键（业务视图只允许指向数据模型字段，占位值必须清掉） */
const FIELD_BINDING_KEYS = ['field', 'fieldId', 'modelFieldId'] as const

/**
 * 清除物料默认值带入的占位字段绑定
 *
 * 物料 defaultSchema 自带占位 field（如 "input"/"dynamicRows"），业务视图只允许绑定模型字段，
 * 原样写入会被模型字段校验判成「未绑定」并阻断保存。规则：AI 自己写了字段名的节点原样保留；
 * 其余节点（未写字段的节点、补默认值时新增的子组件）删掉由默认值带入的字段绑定。
 *
 * @param raw       AI 写入的原始节点
 * @param hydrated  归一化后的节点（原地清洗）
 * @param idRemap   id 重映射（旧 → 新），用于把清洗后的节点找回原始节点
 */
function stripPlaceholderFieldBindings(
  raw: ComponentSchema,
  hydrated: ComponentSchema,
  idRemap: Record<string, string>
): void {
  const rawById = new Map<string, ComponentSchema>()
  walkComponentTree(raw, node => {
    if (node.id) rawById.set(node.id, node)
  })
  const originalIdOf = new Map<string, string>()
  for (const [oldId, nextId] of Object.entries(idRemap)) originalIdOf.set(nextId, oldId)

  walkComponentTree(hydrated, node => {
    const sourceId = rawById.has(node.id) ? node.id : originalIdOf.get(node.id)
    const source = sourceId ? rawById.get(sourceId) : undefined
    //AI 写的节点已带字段名：保留其绑定，交由校验判定合规性
    if (source && hasFieldValue(source)) return
    for (const key of FIELD_BINDING_KEYS) {
      const kept = source?.[key]
      if (kept !== undefined && kept !== null && kept !== '') continue
      delete node[key]
    }
  })
}

/** 场景工作区配置：通用补丁引擎 + 业务表单绑定校验与索引摘要 */
function workspaceOptions(params: Partial<FormPageSceneParams> | undefined): SchemaWorkspaceOptions {
  return {
    readRoot: () => params?.getSchema?.() ?? { pageName: '', components: [] },
    readPlatform: () => params?.getPlatform?.() ?? 'pc',
    apply: schema => params?.onSnapshot?.({ schema }),
    validate: (schema, platform) => validateFormPageSchema(schema, platform, params?.getDataModel?.() ?? []),
    locate: componentId => params?.onLocate?.(componentId),
    indexHeader: (schema, platform) => [
      `页面名称：${schema.pageName || '(未命名)'}`,
      `编辑平台：${platform}`,
      `所属业务：${params?.getBusinessId?.() ?? '(未提供)'}`,
      ...modelFieldLines(params?.getDataModel?.() ?? [])
    ],
    //AI 写组件节点时补齐物料默认值（默认属性、默认子组件），与手动拖入的产物保持一致
    hydrator: {
      hydrate: (raw, context) => {
        const result = hydrateComponent(raw, {
          platform: params?.getPlatform?.() ?? 'pc',
          idFactory: generateComponentId,
          ...(context.forcedRootId ? { forcedRootId: context.forcedRootId } : {}),
          ...(context.reservedIds ? { reservedIds: context.reservedIds } : {})
        })
        stripPlaceholderFieldBindings(raw, result.node, result.idRemap)
        return result
      }
    }
  }
}

/** 创建业务表单工作区 */
export function createFormPageWorkspace(ctx: AiSceneContext): AiWorkspace {
  return createSchemaWorkspace(ctx, workspaceOptions(ctx.params as Partial<FormPageSceneParams> | undefined))
}
