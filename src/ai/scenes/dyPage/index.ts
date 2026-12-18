import type { AiScene, AiSceneContext, AiWorkspace } from '@/ai/core/types'
import { loadBusinessList } from '@/components/designer/panels/propEditors/bizSelectShared'
import { registerScene } from '@/ai/core/registry'
import { createSchemaTools } from '../shared/schemaTools'
import { deriveMobileTool } from './deriveMobile'
import { describeDyPageScene, DY_PAGE_PROMPT_VERSION } from './prompt'
import { createDyPageWorkspace } from './workspace'

/** 动态页面场景键（须与后端 sys_ai_scene.sceneKey 一致） */
export const DY_PAGE_SCENE_KEY = 'dyPage'

/** 动态页面场景定义 */
export const dyPageScene: AiScene = {
  key: DY_PAGE_SCENE_KEY,
  title: '动态页面',
  promptVersion: DY_PAGE_PROMPT_VERSION,
  tools: [...createSchemaTools(), deriveMobileTool],
  //目标业务预选：预选后所有业务绑定属性的取值都限定在该业务内
  scope: {
    label: '目标业务',
    options: async () => (await loadBusinessList()).map(item => ({ label: item.name, value: item.id })),
    hint: (label, value) =>
      `用户已预选目标业务「${label}」(id=${value})。本页面所有业务绑定属性（businessId 等）必须取自该业务；调用 queryOptions 时如业务参数不同请说明原因。`
  },
  createWorkspace(ctx: AiSceneContext): AiWorkspace {
    return createDyPageWorkspace(ctx)
  },
  //交付前必须校验通过；校验失败时最多自动修复 3 轮
  validatePolicy: { requirePass: true, maxSelfHealRounds: 3 },
  //组件详情（属性/候选/联动）篇幅较大，8 字头压缩会把候选值抹掉，这里放宽保留区间
  defaultCompaction: { keepRecent: 10, headChars: 800 },
  describe: describeDyPageScene
}

registerScene(dyPageScene)
