import { inject, type InjectionKey } from "vue";

/**
 * 设计器预览上下文标记
 * 由预览弹窗（PreviewDialog.vue）provide，表示当前为设计器预览、无真实运行时上下文；
 * 依赖运行时上下文的组件据此切换为静态示意（不发请求、不可交互）；
 * 设计画布/运行时不提供，消费端 inject 必须带默认值
 */
export const DESIGNER_PREVIEW_KEY: InjectionKey<boolean> = Symbol("designerPreview");

/**
 * 获取当前是否处于设计器预览（无运行时上下文时返回 false）
 * 须在 setup 中调用
 */
export function useDesignerPreview(): boolean {
  return inject(DESIGNER_PREVIEW_KEY, false) === true;
}
