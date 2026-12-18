import type { App, Component } from "vue";
import type { RouteRecordRaw } from "vue-router";
import type { DesignerExtensions } from "@/components/designer/types";
import type { DataFlowExtensions } from "@/components/DataFlowEditor/types/extension";
import type { PrintFormulaDefinition } from "@/views/system/BizModule/printTemplate/formula";

/**
 * 可插拔功能模块：由独立 npm 包声明，createOpenloomApp 装配时并入页面映射、静态路由与安装钩子。
 * 业务自有 pageComponents 与模块页面同名时业务优先；模块之间后注册者优先。
 */
export interface OpenloomModule {
  /** 模块标识（日志与冲突诊断用） */
  name: string;
  /** 模块页面组件映射，键形如 "/src/views/dbclient/index.vue"，与菜单 component 解析规则一致 */
  pageComponents?: Record<string, () => Promise<Component>>;
  /** 模块自有静态路由，追加在框架静态路由之后（仅 PC 端生效） */
  staticRoutes?: RouteRecordRaw[];
  /** 安装钩子：路由就绪后执行，用于注册全局组件/指令等 */
  setup?: (app: App<Element>) => void;
}

/**
 * createOpenloomApp 接入配置
 */
export interface OpenloomOptions {
  /** 业务 env（必填）：传 { ...import.meta.env }。包内一律经 getEnv 读取，避免 lib 构建冻结包自身的 env */
  env: Record<string, any>;
  /** 业务构建版本号（构建时间戳）：请求头 codeVersion 与版本更新比对用 */
  versionNumber?: number;
  /** 业务自有静态路由，追加在框架静态路由之后（仅 PC 端生效） */
  staticRoutes?: RouteRecordRaw[];
  /** 业务页面组件映射：import.meta.glob("@/views" 目录下所有 .vue) 的产物，键形如 "/src/views/xxx.vue"，动态路由解析时业务优先、包内内置 views 兜底 */
  pageComponents?: Record<string, () => Promise<Component>>;
  /** 可插拔功能模块：并入页面映射、静态路由与安装钩子，不传则框架行为与接入前完全一致 */
  modules?: OpenloomModule[];
  /**
   * 业务自定义 SVG 图标：由 import.meta.glob 加载 assets/svgs 目录下所有 .svg 的 ?raw 产物；
   * 与框架内置 svgs 合并，同名（相对路径）业务覆盖框架
   */
  svgIcons?: Record<string, string>;
  brand?: {
    /** pinia 持久化 localStorage key 前缀，默认 "openloom-" */
    persistPrefix?: string;
    /** 后端标题未加载时的登录页兜底标题，默认 "Openloom" */
    fallbackTitle?: string;
    /** 系统 logo 图片地址（import 静态资源得到的 URL 或 public 路径）：登录页与布局左上角共用；缺省用包内置 logo */
    logo?: string;
    /** PC 登录页左侧插图；缺省用包内置 login_left.png */
    loginImage?: string;
    /** 首页欢迎插图；缺省用包内置 welcome.png */
    homeImage?: string;
  };
  /** 主题主色。缺省按业务 MODE：production=#2C5EBB，其余=#7764ED */
  theme?: { primary?: string };
  /** 首页地址，默认 "/home/index" */
  homeUrl?: string;
  /** 设计器自定义扩展：注册业务自定义组件与属性编辑控件，启动期强校验（x- 前缀 / 禁止覆盖 / 禁止半注册） */
  designer?: DesignerExtensions;
  /**
   * 数据处理流节点扩展：注册业务自定义画布节点与属性控件，启动期强校验
   * （渲染键 df-x- 前缀 / nodeType 必须 biz: 分段 / 禁止重复注册 / 控件禁撞内置类型）；
   * 属性面板仍由后端 /dataflow/nodeTypes 下发的 propertySchema 驱动
   */
  dataFlow?: DataFlowExtensions;
  /**
   * 打印模板公式扩展：与内置 SUM/COUNT/AVG/MIN/MAX 同表注册，设计器「插入公式」下拉自动出现；
   * 启动期强校验：名称格式 / 禁止与内置及已注册函数撞名 / 必填 label、evaluate、
   * description（公式说明）与 params（参数说明，无参函数传 []），缺失直接抛错阻断启动。
   * 说明与参数说明是设计器自动提醒的数据源，务必填全（参数名/说明/可选/示例）。
   */
  printFormulas?: PrintFormulaDefinition[];
}
