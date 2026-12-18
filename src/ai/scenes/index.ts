// 场景注册入口：引入即向内核注册（业务接入新场景时在此追加一行）
import './onlineComp'
import './dyPage'
import './formPage'
import './dyApi'

export { ONLINE_COMP_SCENE_KEY, onlineCompScene } from './onlineComp'
export type { OnlineCompSceneParams } from './onlineComp'
export { DY_PAGE_SCENE_KEY, dyPageScene } from './dyPage'
export type { DyPageSceneParams, DyPageSnapshot } from './dyPage/workspace'
export { FORM_PAGE_SCENE_KEY, formPageScene } from './formPage'
export type { FormPageSceneParams, FormPageSnapshot } from './formPage/workspace'
export { DY_API_SCENE_KEY, dyApiScene } from './dyApi'
export type { DyApiSceneParams, DyApiSnapshot } from './dyApi/workspace'
