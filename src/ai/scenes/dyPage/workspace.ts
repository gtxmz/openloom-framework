import type { AiSceneContext, AiWorkspace } from '@/ai/core/types'
import type { DesignerPlatform, PageSchema } from '@/components/designer/types'
import { generateCalendarData } from '@/components/designer/utils/calendarUtil'
import { generateComponentId, hydrateComponent } from '@/components/designer/utils/componentFactory'
import {
  createSchemaWorkspace,
  schemaSessionOf,
  type SchemaSession,
  type SchemaWorkspaceOptions
} from '../shared/schemaWorkspace'
import { validateDyPageSchema } from './validate'

/** 可应用快照（写入草稿时由挂载方消费） */
export interface DyPageSnapshot {
  schema: PageSchema
}

/** 动态页面场景参数（由视图编辑页注入） */
export interface DyPageSceneParams {
  /** 读取当前画布 schema（对象或 JSON 文本） */
  getSchema(): PageSchema | string | undefined
  /** 当前编辑平台（缺省 pc） */
  getPlatform?(): DesignerPlatform
  /** 每次改动后通知挂载方最新工作副本（用户点「应用」时回灌画布并保存） */
  onSnapshot?(snapshot: DyPageSnapshot): void
  /** 选中画布节点（面板点击校验条目定位时调用） */
  onLocate?(componentId: string): void
}

/** 一次运行的场景会话（工作副本 + 平台） */
export type DyPageSession = SchemaSession

/** 取会话（工作区必然先创建，缺失时按空页面兜底以免中断运行） */
export function sessionOf(ctx: { workspace: AiWorkspace }): SchemaSession {
  return schemaSessionOf(ctx)
}

/** 场景工作区配置：通用补丁引擎 + 动态页面校验与索引摘要 */
function workspaceOptions(params: Partial<DyPageSceneParams> | undefined): SchemaWorkspaceOptions {
  return {
    readRoot: () => params?.getSchema?.() ?? { pageName: '', components: [] },
    readPlatform: () => params?.getPlatform?.() ?? 'pc',
    apply: schema => params?.onSnapshot?.({ schema }),
    validate: (schema, platform) => validateDyPageSchema(schema, platform),
    locate: componentId => params?.onLocate?.(componentId),
    indexHeader: (schema, platform) => [
      `页面名称：${schema.pageName || '(未命名)'}`,
      `编辑平台：${platform}`,
      `接口定义：${Array.isArray(schema.apis) ? schema.apis.length : 0} 项`
    ],
    //AI 写组件节点时补齐物料默认值（业务列表工具栏等），与手动拖入的产物保持一致
    hydrator: {
      hydrate: (raw, context) =>
        hydrateComponent(raw, {
          platform: params?.getPlatform?.() ?? 'pc',
          idFactory: generateComponentId,
          ...(context.forcedRootId ? { forcedRootId: context.forcedRootId } : {}),
          ...(context.reservedIds ? { reservedIds: context.reservedIds } : {}),
          onCreated: node => {
            //与拖拽建组件一致：日历图写入初始数据，避免渲染时生成幽灵数据
            if (node.type === 'calendarChart' && node.props) {
              const year = node.props.calendarYear || new Date().getFullYear()
              node.props.seriesData = generateCalendarData(year)
            }
          }
        })
    }
  }
}

/** 创建动态页面工作区 */
export function createDyPageWorkspace(ctx: AiSceneContext): AiWorkspace {
  return createSchemaWorkspace(ctx, workspaceOptions(ctx.params as Partial<DyPageSceneParams> | undefined))
}
