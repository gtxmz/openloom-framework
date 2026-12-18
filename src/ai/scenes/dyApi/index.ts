import type { AiScene, AiSceneContext, AiWorkspace } from '@/ai/core/types'
import { registerScene } from '@/ai/core/registry'
import { describeDyApiScene, DY_API_PROMPT_VERSION } from './prompt'
import { createDyApiTools } from './tools'
import { createDyApiWorkspace } from './workspace'

/** 动态接口场景键（须与后端 sys_ai_scene.sceneKey 一致） */
export const DY_API_SCENE_KEY = 'dyApi'

/** 动态接口场景定义 */
export const dyApiScene: AiScene = {
  key: DY_API_SCENE_KEY,
  title: '动态接口',
  promptVersion: DY_API_PROMPT_VERSION,
  tools: createDyApiTools(),
  createWorkspace(ctx: AiSceneContext): AiWorkspace {
    return createDyApiWorkspace(ctx)
  },
  //交付前必须校验通过；校验失败时最多自动修复 3 轮
  validatePolicy: { requirePass: true, maxSelfHealRounds: 3 },
  //脚本与表结构明细篇幅较大，放宽压缩保留区间
  defaultCompaction: { keepRecent: 10, headChars: 800 },
  describe: describeDyApiScene
}

registerScene(dyApiScene)
