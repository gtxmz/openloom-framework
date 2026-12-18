import type { AiTool, AiToolResult } from '@/ai/core/types'
import { deriveMobileSchema, formatDeriveSummary } from '../shared/mobileDerive'
import { schemaSessionOf } from '../shared/schemaWorkspace'

/** 工具：派生移动端（PC → Vant） */
export const deriveMobileTool: AiTool = {
  id: 'deriveMobile',
  title: '派生移动端',
  description:
    '把当前页面 Schema 整体转换为移动端版本：常用组件按 PC→Vant 映射换型（表格→单元格、卡片→单元格等），移动端已通用的组件原样保留，无法映射的组件显式标记 unsupported 并原样保留。转换结果写入 AI 工作副本，需人工复核后再应用',
  parameters: { type: 'object', properties: {} },
  async execute(_args, ctx): Promise<AiToolResult> {
    const session = schemaSessionOf(ctx)
    const derived = deriveMobileSchema(session.schema)
    const result = session.replace(derived.schema)
    if (!result.ok) {
      return { content: `派生失败：${result.summary}`, summary: result.summary, isError: true }
    }
    const converted = derived.hits.filter(hit => hit.mode === 'convert').length
    return {
      content: formatDeriveSummary(derived),
      summary: `派生移动端：换型 ${converted} 个，无法映射 ${derived.unsupported.length} 个`,
      payload: {
        ...(result.diff ? { diff: result.diff } : {}),
        applyable: true,
        unsupported: derived.unsupported.length
      }
    }
  }
}
