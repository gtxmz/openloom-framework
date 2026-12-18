/**
 * 核心 Schema 类型定义
 * 描述设计器中组件和页面的 JSON 配置结构
 */

/**
 * 事件动作类型
 * 定义组件事件触发后执行的动作
 */
export interface EventAction {
  /** 动作类型：自定义函数 / 页面跳转 / 消息提示 */
  type: "function" | "navigation" | "message";
  /** 函数名称（type=function 时使用） */
  name?: string;
  /** 请求地址（type=navigation 时使用） */
  url?: string;
  /** 参数配置 */
  params?: Record<string, any>;
}

/**
 * 表单验证规则
 * 兼容 Element Plus 的表单验证规则格式
 */
export interface FormRule {
  /** 是否必填 */
  required?: boolean;
  /** 验证失败提示信息 */
  message?: string;
  /** 触发验证的时机 */
  trigger?: "blur" | "change";
  /** 最小长度/最小值 */
  min?: number;
  /** 最大长度/最大值 */
  max?: number;
  /** 正则表达式（字符串形式） */
  pattern?: string;
  /** 自定义验证函数名 */
  validator?: string;
}

/**
 * 组件 Schema 定义
 * 描述单个组件的完整配置，是设计器的核心数据结构
 */
export interface ComponentSchema {
  /** 组件类型标识（如 input / select / button / grid 等） */
  type: string;
  /** 组件唯一标识，用于选中、定位、事件绑定等 */
  id: string;
  /** 组件显示标签 */
  label?: string;
  /**
   * 标签是否随绑定字段自动跟随（选中数据模型字段时写入字段中文名）：
   * true=自动（后续换字段继续跟随），false=用户手改过，不再覆盖；缺省按存量数据处理，见标签自动判定规则
   */
  labelAuto?: boolean;
  /** 数据字段绑定名，用于表单数据收集 */
  field?: string;
  /** 所属字段 ID（卡片列表等容器组件内的子组件使用，与字段 ID 显式绑定，字段名修改不影响绑定） */
  fieldId?: string;
  /**
   * 绑定的数据模型节点 ID（有值时表示字段来源于数据模型，而非自定义）：
   * 普通字段为字段 ID；子表类组件（动态行/卡片列表）可绑定子表整表节点（子模型 ID）
   */
  modelFieldId?: string;
  /** 组件图标（Element Plus icon name） */
  icon?: string;
  /** 是否为输入类型组件（参与表单数据收集） */
  input?: boolean;
  /** 组件属性配置（透传给实际渲染组件的 props） */
  props?: Record<string, any>;
  /** 组件样式配置 */
  style?: Record<string, any>;
  /** 嵌套子组件列表（布局容器组件使用） */
  children?: ComponentSchema[];
  /** 标签子组件列表（表单组件 el-form-item 的 label 插槽中使用） */
  labelChildren?: ComponentSchema[];
  /** 表格头部子组件列表（ProTable 的 tableHeader 插槽中使用） */
  headerChildren?: ComponentSchema[];
  /** 头部右侧子组件列表（流程中心头部右侧插槽中使用） */
  headerRightChildren?: ComponentSchema[];
  /** 底部子组件列表（dialog footer 插槽中使用） */
  footerChildren?: ComponentSchema[];
  /** 通用具名插槽子组件（key 为插槽名；元数据声明 slots 的容器使用，默认插槽键为 "default"） */
  slots?: Record<string, ComponentSchema[]>;
  /** 事件配置（key 为事件名，value 为事件动作） */
  events?: Record<string, EventAction>;
  /** 生命周期事件配置（key 为生命周期名称，value 为事件动作，固定为 function 类型） */
  lifecycleEvents?: Record<string, EventAction>;
  /** 表单验证规则列表 */
  rules?: FormRule[];
  /** 是否锁定（锁定后不可选中，容器锁定后子组件也不可选中） */
  locked?: boolean;
  /** 是否隐藏（设计器画布中灰显，预览时不渲染） */
  hidden?: boolean;
}

/**
 * 水印配置
 * 描述页面水印的样式和内容配置
 */
export interface WatermarkConfig {
  /** 是否启用水印 */
  enabled: boolean;
  /** 水印文字内容 */
  text: string;
  /** 字体大小（px） */
  fontSize?: number;
  /** 文字颜色（十六进制，如 #000000） */
  color?: string;
  /** 透明度（0-1） */
  opacity?: number;
  /** 旋转角度（-180 到 180） */
  rotate?: number;
}

/**
 * 接口定义
 * 描述设计器中用户自定义的 API 接口配置
 */
export interface ApiDefinition {
  /** 接口唯一标识 */
  id: string;
  /** 接口名称 */
  name: string;
  /** 接口类型：配置类型 / 代码类型 */
  type: "config" | "code";

  // ============ 配置类型字段 ============
  /** 接口地址 */
  url?: string;
  /** 请求方法 */
  method?: "get" | "post" | "put" | "delete";
  /** 请求体类型 */
  contentType?: "json" | "form-data" | "x-www-form-urlencoded" | "xml";
  /** JSON/XML 请求体文本 */
  body?: string;
  /** 表单键值对请求体 */
  formData?: Array<{ key: string; value: string }>;
  /** 是否将调用方 params 作为请求体（仅 POST/PUT），默认 false。开启时忽略 body/formData 配置 */
  paramsAsBody?: boolean;

  // ============ 代码类型字段 ============
  /** 代码内容 */
  code?: string;

  // ============ 缓存配置 ============
  /** 接口缓存时长（秒），为空时使用全局缓存时长，设为 0 表示禁用缓存 */
  cacheDuration?: number;
}

/**
 * 页面 Schema 定义
 * 描述整个设计器页面的完整配置，是 JSON 导入/导出的顶层结构
 */
export interface PageSchema {
  /** 页面名称 */
  pageName: string;
  /** 页面全局属性 */
  pageProps?: {
    /** 页面宽度（如 "100%" 或 "800px"） */
    width?: string;
    /** 页面高度（如 "auto" 或 "600px"） */
    height?: string;
    /** 页面内边距 */
    padding?: string;
    /** 页面外边距（如 "0 auto"） */
    margin?: string;
    /** 页面背景色 */
    background?: string;
    /** 下拉刷新配置（仅移动端生效）：false 或 { enabled: false } 关闭；不填 / true 默认开启 */
    pullRefresh?: boolean | { enabled?: boolean };
    /** 水印配置 */
    watermark?: WatermarkConfig;
    [key: string]: any;
  };
  /** 根级组件列表 */
  components: ComponentSchema[];
  /** 自定义接口列表 */
  apis?: ApiDefinition[];
  /** 全局接口缓存时长（秒），默认 1 秒，设为 0 表示禁用缓存 */
  globalApiCacheDuration?: number;
  /** 页面级生命周期事件配置（key 为生命周期名称，value 为事件动作，固定为 function 类型） */
  pageLifecycleEvents?: Record<string, EventAction>;
}
