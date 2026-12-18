import type { AiScene, AiTool } from './types'

/** 已注册场景（键为 sceneKey，须与后端 sys_ai_scene.sceneKey 一致） */
const sceneRegistry = new Map<string, AiScene>()

/** 注册场景（同键重复注册直接覆盖，便于热更新调试） */
export function registerScene(scene: AiScene): void {
  sceneRegistry.set(scene.key, scene)
}

/** 按场景键取场景 */
export function getScene(sceneKey: string): AiScene | undefined {
  return sceneRegistry.get(sceneKey)
}

/** 列出已注册场景（管理界面与调试面板用） */
export function listScenes(): AiScene[] {
  return [...sceneRegistry.values()]
}

/** 列出某场景已注册的工具（管理页工具目录用） */
export function listSceneTools(sceneKey: string): AiTool[] {
  return getScene(sceneKey)?.tools ?? []
}

/** 列出全部已注册工具及所属场景（管理页工具目录用） */
export function listAllTools(): Array<{ sceneKey: string; tool: AiTool }> {
  return listScenes().flatMap(scene => scene.tools.map(tool => ({ sceneKey: scene.key, tool })))
}

/**
 * 按白名单过滤场景工具
 * 白名单为空表示该场景全部已注册工具可用；白名单内不存在于场景的工具直接忽略（配置漂移不阻断运行）
 */
export function resolveTools(scene: AiScene, toolWhitelist?: string | null): AiTool[] {
  const keys = (toolWhitelist ?? '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
  if (keys.length === 0) {
    return scene.tools
  }
  const allowed = new Set(keys)
  return scene.tools.filter(tool => allowed.has(tool.id))
}
