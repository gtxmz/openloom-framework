import type { AiScene, AiSceneContext, AiWorkspace } from '@/ai/core/types'
import { registerScene } from '@/ai/core/registry'
import { createSchemaTools } from '../shared/schemaTools'
import { describeFormPageScene, FORM_PAGE_PROMPT_VERSION } from './prompt'
import { createFormPageWorkspace } from './workspace'

/** 业务表单场景键（须与后端 sys_ai_scene.sceneKey 一致） */
export const FORM_PAGE_SCENE_KEY = 'formPage'

/** 业务表单场景定义 */
export const formPageScene: AiScene = {
  key: FORM_PAGE_SCENE_KEY,
  title: '业务表单',
  promptVersion: FORM_PAGE_PROMPT_VERSION,
  tools: createSchemaTools({
    validateDescription:
      '对当前表单 Schema 执行 L1 结构合法性 → L2 组件与属性白名单 → L3 数据绑定完整性（字段必须绑定模型字段且字段名一致）→ L4 离屏渲染冒烟，返回逐档结论'
  }),
  createWorkspace(ctx: AiSceneContext): AiWorkspace {
    return createFormPageWorkspace(ctx)
  },
  //交付前必须校验通过；校验失败时最多自动修复 3 轮
  validatePolicy: { requirePass: true, maxSelfHealRounds: 3 },
  //组件详情（属性/候选/联动）篇幅较大，压缩会抹掉候选值，这里放宽保留区间
  defaultCompaction: { keepRecent: 10, headChars: 800 },
  describe: describeFormPageScene
}

registerScene(formPageScene)
