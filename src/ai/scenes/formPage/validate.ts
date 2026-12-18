import type { AiValidateItem, AiValidateResult } from '@/ai/core/types'
import type { ComponentSchema, DesignerPlatform, PageSchema } from '@/components/designer/types'
import type { DataModel } from '@/components/WorkflowEditor/types'
import { collectFieldSourceIssues, type FieldSourceIssue } from '@/components/designer/utils/fieldSourceValidation'
import { checkBizBindings } from '../shared/bizBindingValidate'
import {
  buildComponentPaths,
  checkComponentAndProps,
  checkRender,
  checkStructure,
  componentPath,
  skippedRenderItem,
  toItems,
  walkComponents,
  type Issue
} from '../shared/schemaValidate'

/**
 * 业务表单四档校验
 * L1 结构合法性 → L2 组件与属性白名单 → L3 数据绑定完整性 → L4 离屏渲染冒烟
 *
 * @param schema   待校验页面 Schema
 * @param platform 当前设计器平台
 * @param models   设计器加载的数据模型（空数组表示未提供，跳过字段绑定校验）
 * @returns 分档校验结果（失败档展开为逐条问题，便于面板定位）
 */
export async function validateFormPageSchema(
  schema: PageSchema,
  platform: DesignerPlatform,
  models: DataModel[]
): Promise<AiValidateResult> {
  const paths = buildComponentPaths(schema)
  const structure = checkStructure(schema)
  const component = checkComponentAndProps(schema, platform, paths)
  // 业务绑定（业务/工作流/查询方案/视图/字段）需要真实接口核对，接口不可用时降级为说明
  const bizBindings = await checkBizBindings(schema)
  const bindings = checkDataBinding(schema, models, paths, bizBindings)
  const items: AiValidateItem[] = [...structure, ...component, ...bindings]
  items.push(
    ...(structure.every(item => item.ok)
      ? await checkRender(schema, platform)
      : [skippedRenderItem()])
  )
  return { ok: items.every(item => item.ok), items }
}

/** 不合规原因 → 校验码与修复建议 */
const FIELD_ISSUE_META: Record<FieldSourceIssue['reason'], { code: string; hint: string }> = {
  unbound: {
    code: 'L3_FIELD_UNBOUND',
    hint: '给该组件写 modelFieldId（模型字段 ID）并把 field 改为该字段的字段名'
  },
  missingField: {
    code: 'L3_FIELD_MISSING',
    hint: '绑定的模型字段已不存在，改写 modelFieldId 指向现有字段'
  },
  mismatch: {
    code: 'L3_FIELD_MISMATCH',
    hint: 'field 必须与 modelFieldId 指向字段的字段名一致'
  }
}

/**
 * L3：组件 id 唯一 + 字段名必须来自数据模型 + 业务绑定存在性
 *
 * @param schema 待校验页面 Schema
 * @param models 设计器加载的数据模型（空数组表示未提供，跳过字段绑定校验）
 * @param paths  组件路径索引（用于把问题定位到画布节点）
 * @param biz    业务绑定核对结果（issues 合并到本档，notes 作为降级说明）
 * @returns L3 分档校验项
 */
function checkDataBinding(
  schema: PageSchema,
  models: DataModel[],
  paths: Map<string, string>,
  biz: { issues: Issue[]; notes: string[] }
): AiValidateItem[] {
  const issues: Issue[] = []
  const seen = new Map<string, string>()
  walkComponents(schema, (comp: ComponentSchema, path: string) => {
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

  let passMessage = '组件 id 唯一'
  if (models.length) {
    for (const issue of collectFieldSourceIssues(schema, models)) {
      const base = componentPath(paths, issue.componentId)
      const meta = FIELD_ISSUE_META[issue.reason]
      issues.push({
        ...(base ? { path: `${base}.field` } : {}),
        message: formatFieldIssue(issue),
        code: meta.code,
        hint: issue.reason === 'mismatch' && issue.modelFieldKey ? `field 改为「${issue.modelFieldKey}」` : meta.hint
      })
    }
    passMessage = '组件 id 唯一，字段名均来自数据模型'
  } else {
    passMessage = '未提供数据模型，已跳过字段绑定校验'
  }

  issues.push(...biz.issues)
  if (biz.notes.length) passMessage = `${passMessage}（${biz.notes.join('；')}）`

  return toItems('L3', '数据绑定完整性', issues, passMessage)
}

/** 单条字段绑定问题的文案 */
function formatFieldIssue(issue: FieldSourceIssue): string {
  if (issue.reason === 'unbound') return `组件「${issue.label}」的字段名「${issue.field}」未绑定数据模型字段`
  if (issue.reason === 'missingField') return `组件「${issue.label}」绑定的数据模型字段已不存在`
  return `组件「${issue.label}」的字段名「${issue.field}」与模型字段「${issue.modelFieldKey}」不一致`
}
