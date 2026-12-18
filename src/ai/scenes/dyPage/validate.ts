import type { AiValidateItem, AiValidateResult } from '@/ai/core/types'
import type { DesignerPlatform, PageSchema } from '@/components/designer/types'
import { cleanPageSchema } from '@/components/designer/utils/schemaCleaner'
import { checkBizBindings } from '../shared/bizBindingValidate'
import {
  buildComponentPaths,
  checkComponentAndProps,
  checkRender,
  checkStructure,
  skippedRenderItem,
  toItems,
  walkComponents,
  type Issue
} from '../shared/schemaValidate'

/** 字段绑定路径语法（支持点号与数组下标，允许中文键） */
const FIELD_PATH = /^[A-Za-z_$\u4e00-\u9fa5][\w$\u4e00-\u9fa5]*(\.[A-Za-z_$\u4e00-\u9fa5][\w$\u4e00-\u9fa5]*|\[\d+\])*$/

/**
 * 动态页面四档校验
 * L1 结构合法性 → L2 组件与属性白名单 → L3 引用完整性 → L4 离屏渲染冒烟
 *
 * @param schema   待校验页面 Schema
 * @param platform 当前设计器平台
 * @returns 分档校验结果（失败档展开为逐条问题，便于面板定位）
 */
export async function validateDyPageSchema(schema: PageSchema, platform: DesignerPlatform): Promise<AiValidateResult> {
  const paths = buildComponentPaths(schema)
  const structure = checkStructure(schema)
  const component = checkComponentAndProps(schema, platform, paths)
  const references = await checkReferences(schema)
  const passMessage = references.notes.length
    ? `引用完整（${references.notes.join('；')}）`
    : '组件 id、接口引用、字段路径与业务绑定均有效'
  const items: AiValidateItem[] = [
    ...structure,
    ...component,
    ...toItems('L3', '引用完整性', references.issues, passMessage)
  ]
  items.push(...(structure.every(item => item.ok) ? await checkRender(schema, platform) : [skippedRenderItem()]))
  return { ok: items.every(item => item.ok), items }
}

/**
 * L3：id 唯一性、接口引用、字段绑定路径、业务绑定存在性与冗余配置诊断
 *
 * @returns issues 问题清单（error 阻断 / warn 提醒）；notes 无法核对时的降级说明
 */
async function checkReferences(schema: PageSchema): Promise<{ issues: Issue[]; notes: string[] }> {
  const issues: Issue[] = []
  const notes: string[] = []

  const seen = new Map<string, string>()
  walkComponents(schema, (comp, path) => {
    if (!comp.id) return
    const first = seen.get(comp.id)
    if (first) {
      issues.push({
        path: `${path}.id`,
        message: `组件 id 重复：${comp.id}（首次出现于 ${first}）`,
        code: 'L3_DUP_ID',
        hint: '给重复组件换一个唯一 id'
      })
      return
    }
    seen.set(comp.id, path)
  })

  const apiIds = new Set<string>()
  if (schema.apis !== undefined) {
    if (!Array.isArray(schema.apis)) {
      issues.push({ path: 'apis', message: 'apis 必须是数组', code: 'L3_APIS' })
    } else {
      schema.apis.forEach((api, index) => {
        if (!api || typeof api !== 'object') {
          issues.push({ path: `apis[${index}]`, message: `apis[${index}] 不是对象`, code: 'L3_APIS' })
          return
        }
        if (typeof api.id !== 'string' || !api.id.trim()) {
          issues.push({ path: `apis[${index}].id`, message: `apis[${index}] 缺少 id`, code: 'L3_API_ID' })
        } else if (apiIds.has(api.id)) {
          issues.push({ path: `apis[${index}].id`, message: `接口 id 重复：${api.id}`, code: 'L3_DUP_API' })
        } else {
          apiIds.add(api.id)
        }
        if (typeof api.name !== 'string' || !api.name.trim()) {
          issues.push({ path: `apis[${index}].name`, message: `apis[${index}] 缺少名称 name`, code: 'L3_API_NAME' })
        }
      })
      walkComponents(schema, (comp, path) => {
        const props = comp.props
        if (!props || typeof props !== 'object') return
        const single = props.apiId
        if (typeof single === 'string' && single && !apiIds.has(single)) {
          issues.push({
            path: `${path}.props.apiId`,
            message: `组件「${comp.id}」引用的接口 ${single} 不存在`,
            code: 'L3_REF_API',
            hint: '改为 apis 中已定义的接口 id，或补上该接口定义'
          })
        }
        const multiple = props.apiIds
        if (Array.isArray(multiple)) {
          multiple.forEach((id, index) => {
            if (typeof id === 'string' && id && !apiIds.has(id)) {
              issues.push({
                path: `${path}.props.apiIds[${index}]`,
                message: `组件「${comp.id}」引用的接口 ${id} 不存在`,
                code: 'L3_REF_API',
                hint: '改为 apis 中已定义的接口 id，或补上该接口定义'
              })
            }
          })
        }
      })
    }
  }

  walkComponents(schema, (comp, path) => {
    if (!comp.field) return
    if (!FIELD_PATH.test(comp.field)) {
      issues.push({
        path: `${path}.field`,
        message: `组件「${comp.id}」的字段路径不合法：${comp.field}`,
        code: 'L3_FIELD_PATH',
        hint: '字段路径形如 user.name 或 list[0].id'
      })
    }
  })

  const { changed } = cleanPageSchema(schema)
  if (changed) notes.push('存在按当前属性状态不生效的配置，可在设计器中重新选择属性以清理')

  // 业务绑定（业务/工作流/查询方案/视图/字段）需要真实接口核对，接口不可用时只降级为说明
  const bindings = await checkBizBindings(schema)
  issues.push(...bindings.issues)
  notes.push(...bindings.notes)

  return { issues, notes }
}
