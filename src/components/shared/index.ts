import { type App, defineAsyncComponent } from "vue";

/**
 * 跨端通用组件：PC 与移动端都在启动时注册（异步加载，未被使用时不会拉取对应 chunk）。
 * 第三方库（xgplayer / qrcode / jsbarcode / markdown-it / prismjs）随组件 chunk 按需加载，
 * 在线组件可直接按组件名使用，无需 import。
 */
const sharedComponents: Record<string, () => Promise<unknown>> = {
  VideoPlayer: () => import("./VideoPlayer.vue"),
  QrCode: () => import("./QrCode.vue"),
  Barcode: () => import("./Barcode.vue"),
  MarkdownView: () => import("./MarkdownView.vue"),
  CodeBlock: () => import("./CodeBlock.vue"),
  CodeBlockEditor: () => import("./CodeBlockEditor.vue")
};

export const SHARED_COMPONENT_NAMES = Object.keys(sharedComponents);

export function setupSharedComponents(app: App<Element>) {
  for (const [name, loader] of Object.entries(sharedComponents)) {
    app.component(name, defineAsyncComponent(loader as any));
  }
}
