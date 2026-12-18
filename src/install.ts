import { type App, createApp } from "vue";
// 源码直连（VITE_FW_SRC）时业务入口被解析到本文件而非 index.ts，
// 样式链必须在此引入，否则 Element Plus 与框架样式整体缺失
import "@/styles/entry";
// vant（移动端渲染器）
import Vant from "vant";
import "vant/lib/index.css";
// custom directives
import directives from "@/directives/index";
// pinia store（createPinia 无 env 依赖，可静态导入）
import pinia from "@/stores";
// errorHandler
import errorHandler from "@/utils/errorHandler";
import { setupComponents } from "@/components";
import { addIcon, type IconifyJSON } from "@iconify/vue/dist/offline";
import { Icon } from "@iconify/vue/offline";
import { icons as epIcons } from "@iconify-json/ep";
import { icons as carbonIcons } from "@iconify-json/carbon";
import { icons as mdiIcons } from "@iconify-json/mdi";
import { isMobileBrowser } from "@/utils/browser";
import { getEnv, setEnv } from "@/config/env";
import { setAppVersionNumber } from "@/config/appInfo";
import { setBrandAssets } from "@/config/brand";
import { registerModulePageComponents, registerPageComponents } from "@/routers/pageComponents";
import { registerDesignerExtensions } from "@/components/designer/extension/register";
import { registerDataFlowExtensions } from "@/components/DataFlowEditor/extension/register";
import { registerPrintFormulas } from "@/views/system/BizModule/printTemplate/formula";
import { registerSvgIcons } from "@/config/iconSvg";
import {
  FALLBACK_TITLE,
  HOME_URL,
  PERSIST_PREFIX,
  setDefaultPrimary,
  setFallbackTitle,
  setHomeUrl,
  setPersistPrefix
} from "@/config";
import { ensureDefaultRouter } from "@/routers";
import type { OpenloomOptions } from "@/options";

/**
 * 框架接入入口：复刻原 main.ts 启动流程，按浏览器环境装配 PC/移动端应用。
 * options.env 必须最先注入（后续任何包模块读取 env 都依赖它）；
 * 根组件、Element Plus、validator、移动端动态路由均为动态 import，
 * 保证在 setEnv 之后才触发这些模块的求值。
 * 返回 App 实例，由业务侧 .mount("#app")。
 */
export const createOpenloomApp = async (options: OpenloomOptions): Promise<App<Element>> => {
  // 1. 注入 env 与运行时配置
  setEnv(options.env);
  setAppVersionNumber(options.versionNumber);
  setHomeUrl(options.homeUrl ?? HOME_URL);
  setPersistPrefix(options.brand?.persistPrefix ?? PERSIST_PREFIX);
  setFallbackTitle(options.brand?.fallbackTitle ?? FALLBACK_TITLE);
  setBrandAssets(options.brand);
  setDefaultPrimary(options.theme?.primary ?? (getEnv("MODE") === "production" ? "#2C5EBB" : "#7764ED"));
  registerPageComponents(options.pageComponents);
  // 可插拔模块：页面映射并入（业务优先于模块），静态路由并入 PC 路由表，安装钩子在路由就绪后执行
  const modules = options.modules ?? [];
  modules.forEach(module => registerModulePageComponents(module.pageComponents));
  // 设计器自定义扩展注册：必须早于根组件装配（任何设计器渲染之前），校验不通过直接抛错阻断启动
  registerDesignerExtensions(options.designer);
  // 数据处理流节点扩展注册：同口径 fail-fast（df-x- 前缀 / biz: 分段 / 禁重复），早于任何画布渲染
  registerDataFlowExtensions(options.dataFlow);
  // 打印模板公式扩展注册：必须早于任何打印预览；名称非法/与内置撞名/缺实现直接抛错阻断启动
  registerPrintFormulas(options.printFormulas);

  // 2. 动态导入根组件，根据浏览器环境选择移动端或PC端
  const App = isMobileBrowser() ? (await import("@/mobileApp.vue")).default : (await import("@/pcApp.vue")).default;
  const app: App<Element> = createApp(App);
  if (getEnv("MODE") === "development") {
    window.app = app;
  }
  app.config.errorHandler = errorHandler;

  const loadIcons = (icons: IconifyJSON) => {
    Object.keys(icons.icons).forEach(key => {
      const icon = { ...icons.icons[key], width: icons.width, height: icons.height };
      addIcon(icons.prefix + ":" + key, icon);
    });
  };
  loadIcons(epIcons);
  loadIcons(carbonIcons);
  loadIcons(mdiIcons);
  // 自定义 SVG 图标：框架内置 + 业务注入（options.svgIcons），同名业务覆盖框架，注册为 svg:<相对路径>
  registerSvgIcons(options.svgIcons);
  window.useRouter = true;
  app.component("icon", Icon);

  // PC端专属资源：Element Plus（PC 端全局样式已随 pcApp.vue chunk 预加载）。
  // Monaco Editor Worker 不进包：由业务侧 vite 插件注入 MonacoEnvironment.getWorkerUrl
  if (!isMobileBrowser()) {
    // 将async-validator中的英文提示改成中文（仅 PC 端表单校验使用 async-validator，await 确保在校验发生前生效）
    await import("@/utils/validator");
    setupComponents(app);
    // 在线组件内渲染设计器子 schema 的入口（PC 版带 el-form-item 行上下文）
    const { default: SchemaCellRenderer } = await import("@/components/designer/online/SchemaCellRenderer.vue");
    app.component("SchemaCellRenderer", SchemaCellRenderer);
    // 在线组件动态落区（设计态拖拽 + 运行态递归渲染）
    const { default: SchemaDropZone } = await import("@/components/designer/online/dropzone/SchemaDropZone.vue");
    app.component("SchemaDropZone", SchemaDropZone);
    // 动态导入 Element Plus 和图标
    const [ElementPlusModule, zhCnModule, IconsModule] = await Promise.all([
      import("element-plus"),
      import("element-plus/es/locale/lang/zh-cn"),
      import("@element-plus/icons-vue")
    ]);
    const ElementPlus = ElementPlusModule.default;
    const zhCn = zhCnModule.default;
    const Icons = IconsModule;

    // 注册 Element Plus 图标组件
    Object.keys(Icons).forEach(key => {
      app.component(key, Icons[key as keyof typeof Icons]);
    });

    // 安装 Element Plus
    app.use(ElementPlus, { locale: zhCn });
  }

  // 3. 先安装 pinia，确保 store 可在路由初始化中使用
  app.use(pinia);
  // 根据浏览器环境选择路由并初始化
  let appRouter;
  if (isMobileBrowser()) {
    const { ensureMobileRouter } = await import("@/routers/index");
    // 创建移动端路由并绑定模块级 router（与 PC 的 ensureDefaultRouter 对称，守卫/resetRouter 依赖该实例）
    // 动态路由由守卫在登录后按移动平台菜单惰性初始化
    appRouter = ensureMobileRouter();
    // 移动端在线组件同样需要子 schema 渲染入口（无 EP 表单上下文，只提供行上下文）
    const { default: SchemaCellRendererMobile } = await import(
      "@/components/designer/online/SchemaCellRendererMobile.vue"
    );
    app.component("SchemaCellRenderer", SchemaCellRendererMobile);
    // 在线组件动态落区（移动端无 EP 表单壳）
    const { default: SchemaDropZoneMobile } = await import(
      "@/components/designer/online/dropzone/SchemaDropZoneMobile.vue"
    );
    app.component("SchemaDropZone", SchemaDropZoneMobile);
    // 跨端通用组件（视频/二维码/条码/Markdown/代码高亮）：PC 由 setupComponents 注册，移动端在此补齐
    const { setupSharedComponents } = await import("@/components/shared");
    setupSharedComponents(app);
  } else {
    // 创建默认路由（含模块与业务自有静态路由，业务优先），内部惰性创建且只创建一次
    appRouter = ensureDefaultRouter([...modules.flatMap(module => module.staticRoutes ?? []), ...(options.staticRoutes ?? [])]);
  }

  app.use(Vant).use(directives).use(appRouter);
  modules.forEach(module => module.setup?.(app));
  return app;
};
