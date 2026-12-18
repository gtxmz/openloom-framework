/**
 * 组件配置模型类型
 * 描述组件在设计器中注册时的元信息和属性面板配置
 */

import type { ComponentSchema } from "./schema";

/** 组件分组名称（内置为下表，业务可通过 x- 前缀自定义组件 @see ComponentConfigModel.groupName） */
export type ComponentGroup =
  | "表单组件"
  | "布局组件"
  | "展示组件"
  | "操作组件"
  | "图表组件"
  | "业务组件"
  | (string & {});

/** 平台类型 */
export type PlatformType = "pc" | "mobile";

/** 属性配置项的选项（select / radio / checkbox 共用） */
export interface OptionItem {
  /** 显示标签 */
  label: string;
  /** 选项值 */
  value: any;
  /** 适用平台（不填表示双平台通用，填则表示仅适用于指定平台） */
  platform?: Array<PlatformType>;
  /** 选项级禁用（目前 checkbox 多选控件支持：函数形式的 options 可按当前属性值动态禁用选项，被禁用的已选值会自动剔除） */
  disabled?: boolean;
}

/** 数据字典形态：flat=平面字典，tree=树形字典 */
export type DictShape = "flat" | "tree";

/** 属性配置项的输入控件类型（内置为下表，业务可注册 x- 前缀的自定义控件 @see PropEditorExtension） */
export type PropItemType =
  | "input"
  | "number"
  | "year"
  | "select"
  | "switch"
  | "color"
  | "slider"
  | "radio"
  | "checkbox"
  | "textarea"
  | "json"
  | "icon"
  | "series-config"
  | "y-axis-limit"
  | "code"
  | "data-field"
  | "api-select"
  | "dict-select"
  | "biz-select"
  | "biz-model-select"
  | "biz-workflow-select"
  | "biz-view-select"
  | "biz-query-plan-select"
  | "selectDept"
  | "selectPost"
  | "column-config"
  | "field-config"
  | "excel-grid"
  | "excel-cell-style"
  | "biz-columns"
  | "biz-search-fields"
  | "biz-create-form-title"
  | "toolbar-buttons"
  | "tabbar-items"
  | "list-items"
  | "string-list"
  | "object-fields"
  | "style-object"
  | (string & {});

/** list-items / object-fields 类型专用：条目内单个字段的编辑配置 */
export interface ListItemFieldConfig {
  /** 字段名（条目对象中的 key） */
  name: string;
  /** 占位/显示文本 */
  placeholder?: string;
  /** 字段编辑控件类型（icon=图标选择器，可选库见 ListItemFieldConfig.iconLibraries；code=代码弹窗；radio=单选组） */
  type: "input" | "number" | "switch" | "select" | "color" | "icon" | "textarea" | "radio" | "code";
  /** select / radio 类型的选项列表 */
  options?: Array<{ label: string; value: any }>;
  /** 新增条目时该字段的初始值 */
  defaultValue?: any;
  /** icon 类型专用：限定可选图标库 id（不填继承平台规则；移动端只认 Vant 名的位置填 ["vant"]） */
  iconLibraries?: string[];
  /**
   * textarea 类型专用：可用变量候选
   * <p>填写后该字段以带候选的文本域渲染（输入即出候选与说明），不填保持普通文本域。</p>
   */
  fields?: Array<{ value: string; label: string; description?: string }>;
  /**
   * 条件显示：返回 false 时该字段不渲染
   * <p>入参为当前条目对象，用于按兄弟字段值控制显隐（如校验方式切换）。</p>
   */
  show?: (item: Record<string, any>, index: number) => boolean;
  /** input 类型专用：常用值预设（下拉选择即写入，仍保留手输） */
  presets?: Array<{ label: string; value: any }>;
  /** 本字段变更时一并清空的兄弟字段名（用于互斥字段切换） */
  clearFields?: string[];
  /** code 类型专用：透传给代码弹窗的配置（codeTitle / codeSignature / codeParams / codeExamples 等） */
  codeOptions?: Partial<PropConfigItem>;
}

/** string-list 类型专用：列表项的编辑控件类型 */
export type StringListItemType = "input" | "color";

/**
 * 属性配置项
 * 描述属性面板中单个属性的编辑配置
 */
export interface PropConfigItem {
  /** 属性字段名（对应 ComponentSchema.props 中的 key） */
  name: string;
  /** 显示标签 */
  label: string;
  /** 输入控件类型 */
  type: PropItemType;
  /** 默认值 */
  defaultValue?: any;
  /** 占位文本 */
  placeholder?: string;
  /** textarea 类型专用：文本域行数（缺省 3） */
  rows?: number;
  /** select / radio / checkbox 的选项列表（支持函数动态生成；选项项可带 platform 限定仅指定平台显示，不填表示双平台通用） */
  options?: Array<OptionItem> | ((props: Record<string, any>) => Array<OptionItem>);
  /** number / slider 的最小值（支持函数动态计算） */
  min?: number | ((props: Record<string, any>) => number);
  /** number / slider 的最大值（支持函数动态计算） */
  max?: number | ((props: Record<string, any>) => number);
  /** number / slider 的步长 */
  step?: number;
  /**
   * 属性校验函数，返回错误信息字符串，无错误时返回 null/undefined
   *
   * @param value 当前属性的生效值（未设置时已回退到 defaultValue）
   * @param props 组件全部生效属性（含 defaultValue 回退），用于跨属性必填（如两选一）
   */
  validate?: (value: any, props: Record<string, any>) => string | null | undefined;
  /** 属性提示信息 */
  tips?: string;
  /** 属性说明 */
  description?: string;
  /** 条件显示函数，返回 true 时显示该配置项 */
  show?: (props: Record<string, any>) => boolean;
  /** 设计态只读：由属性面板按当前上下文注入（如绑定字段后锁定数据来源），静态配置一般不设 */
  disabled?: boolean;
  /** y-axis-limit 类型专用：Y轴索引（0=左轴，1=右轴） */
  axisIndex?: number;
  /** y-axis-limit 类型专用：界限类型（min 或 max） */
  limitType?: "min" | "max";
  /** y-axis-limit 类型专用：Y轴名称 */
  axisName?: string;
  /** code 类型专用：对话框标题 */
  codeTitle?: string;
  /** code 类型专用：函数签名（显示在对话框左侧面板） */
  codeSignature?: string;
  /** code 类型专用：参数说明列表 */
  codeParams?: Array<{ name: string; type: string; description: string }>;
  /** code 类型专用：示例代码 */
  codeExample?: string;
  /** code 类型专用：返回值说明 */
  codeReturnDesc?: string;
  /** code 类型专用：是否启用 api 对象自动补全和左侧 API 方法说明 */
  codeEnableApiCompletion?: boolean;
  /** code 类型专用：是否显示组件树面板（复制/插入组件ID） */
  codeEnableComponentTree?: boolean;
  /** code 类型专用：多段示例代码（与 codeExample 合并展示） */
  codeExamples?: Array<{ title?: string; code: string }>;
  /** code 类型专用：可插入的代码片段（按分组展示） */
  codeInsertSnippets?: Array<{ group: string; label: string; snippet: string }>;
  /** code 类型专用：语法预检形参名（expression 模式下作为外层形参注入） */
  codeValidateParams?: string[];
  /** code 类型专用：语法预检模式（body=函数体，expression=函数表达式，默认 body） */
  codeValidateMode?: "body" | "expression";
  /** code 类型专用：Monaco 诊断 owner（多编辑器并存时避免互相清除标记） */
  codeMarkerOwner?: string;
  /** code 类型专用：是否提供 formData.<字段> 补全 */
  codeEnableFormDataCompletion?: boolean;
  /** data-field 类型专用：接口 ID 属性名（API 管理模式） */
  dataFieldApiIdProp?: string;
  /** data-field 类型专用：接口地址属性名（直接模式） */
  dataFieldApiUrlProp?: string;
  /** data-field 类型专用：请求方法属性名（直接模式） */
  dataFieldApiMethodProp?: string;
  /** data-field 类型专用：请求参数属性名（直接模式） */
  dataFieldApiParamsProp?: string;
  /** selectDept / selectPost 类型专用：是否多选 */
  selectMultiple?: boolean;
  /** dict-select 类型专用：限定可选数据字典的形态（不填不限制） */
  dictShape?: DictShape;
  /** biz-query-plan-select 类型专用：只列该读场景的查询方案（不填不限制），如列表用 LIST、选择器用 LOOKUP */
  queryPlanScene?: BizQueryPlanScene;
  /** biz-query-plan-select 类型专用：只列该选项数据格式的 LOOKUP 方案（不填不限制） */
  queryPlanFormat?: BizQueryOptionFormat;
  /** biz-query-plan-select 类型专用：只列这些加载方式的 LOOKUP 方案（空/不填不限制） */
  queryPlanLoadModes?: BizQueryOptionLoadMode[];
  /** biz-query-plan-select 类型专用：是否多选（值为方案ID数组，如业务列表绑定多个导出方案） */
  multiple?: boolean;
  /** list-items / object-fields 类型专用：条目字段定义 */
  itemFields?: ListItemFieldConfig[];
  /**
   * list-items 类型专用：条目读取时的归一化
   * <p>用于把存量条目补齐新增字段（如校验方式），仅影响面板显示，不回写历史数据。</p>
   */
  normalizeItem?: (item: Record<string, any>) => Record<string, any>;
  /** list-items / string-list 类型专用：添加按钮文字（默认“+ 添加”） */
  addLabel?: string;
  /** string-list 类型专用：列表项控件类型（默认 input） */
  listItemType?: StringListItemType;
  /** list-items 类型专用：新增条目时自动生成唯一 id 字段（如地址列表需要 id 识别条目） */
  listItemAutoId?: boolean;
  /** icon 类型专用：限定可选图标库 id（不填继承平台规则；移动端只认 Vant 名的图标位填 ["vant"]） */
  iconLibraries?: string[];
  /** biz-columns 类型专用：仅选择字段（隐藏标题/列宽/渲染函数输入，用于导出列等只需字段键的场景） */
  fieldOnly?: boolean;
  /**
   * field-config 类型专用：字段名候选来源
   * - bizTable：业务列表字段元数据（内置字段 / 模型字段 / 引用属性）
   * - designerModel：当前组件绑定的子表模型节点 children
   * 不填时保持纯手输（与旧行为一致）
   */
  fieldSource?: "bizTable" | "designerModel";
  /** 适用平台（不填表示双平台通用，填则表示仅适用于指定平台） */
  platform?: Array<PlatformType>;
  /**
   * 样式配置专用：number / slider 控件写入 schema.style 时追加的单位
   * <p>仅在在线组件 styleConfigs 中生效；不填则按原始数字写入。</p>
   */
  styleUnit?: string;
}

/**
 * 事件回调参数定义
 * 描述事件回调函数接收的参数信息
 */
export interface EventParam {
  /** 参数名 */
  name: string;
  /** 参数类型（如 string、number、object） */
  type: string;
  /** 参数说明 */
  description: string;
}

/**
 * 事件配置项
 * 描述组件支持的事件类型
 */
export interface EventConfigItem {
  /** 事件名称（如 change、click） */
  name: string;
  /** 事件显示标签 */
  label: string;
  /** 事件描述说明 */
  description?: string;
  /** 事件回调参数列表 */
  params?: EventParam[];
  /** 适用平台（不填表示双平台通用） */
  platform?: Array<PlatformType>;
}

/**
 * 容器插槽声明
 * 声明后设计器画布按声明顺序渲染拖放区，运行时按 key 透传为具名插槽
 */
export interface ComponentSlotConfig {
  /** 插槽键（对应 schema.slots 的键与渲染时的 v-slot 名） */
  key: string;
  /** 画布与面板显示标签 */
  label: string;
  /** 是否为默认插槽（不写 v-slot 时的内容），缺省为 false */
  default?: boolean;
}

/**
 * 组件动态落区声明
 * 落区由组件模板中的 `<SchemaDropZone>` 渲染（位置、数量随组件 DOM 走），
 * 这里仅声明清单：画布据此判定「组件自管理落区」、编辑器据此给出可拖入区域提示。
 */
export interface ComponentDropZoneConfig {
  /** 落区键，子组件存于 schema.slots[key] */
  key: string;
  /** 展示名称 */
  label?: string;
  /** 拖放白名单：generic=普通容器；toolbar=明细工具栏；column=明细列 */
  kind?: "generic" | "toolbar" | "column";
  /** 是否只允许一个子组件（缺省允许多个） */
  multiple?: boolean;
  /** 空态占位提示 */
  placeholder?: string;
}

/**
 * 组件配置模型
 * 每个注册组件需要提供的完整配置，用于组件面板展示和拖拽生成
 */
export interface ComponentConfigModel {
  /** 组件类型标识（唯一，如 'input', 'select'） */
  type: string;
  /** 组件显示名称 */
  label: string;
  /** 组件所属分组 */
  groupName: ComponentGroup;
  /** 组件图标（Element Plus icon name） */
  icon: string;
  /** 是否为容器组件（可接收子组件拖入） */
  isContainer?: boolean;
  /** 通用插槽声明（声明后画布按顺序生成拖放区；与 isContainer 配合使用） */
  slots?: ComponentSlotConfig[];
  /** 动态落区声明（组件模板自行渲染落区时使用，画布不再生成外部插槽区） */
  dropZones?: ComponentDropZoneConfig[];
  /** 默认 Schema（拖拽到画布时生成，id 由设计器自动分配） */
  defaultSchema: Omit<ComponentSchema, "id">;
  /** 属性编辑面板配置列表 */
  propConfigs: PropConfigItem[];
  /** 样式编辑面板配置列表 */
  styleConfigs?: PropConfigItem[];
  /** 事件配置列表 */
  eventConfigs?: EventConfigItem[];
  /** 暴露的方法列表 */
  methods?: {
    name: string;
    label: string;
    params?: Array<{
      name: string;
      type: string;
      description: string;
      optional?: boolean;
    }>;
    description?: string;
    returns?: string;
    /** 方法适用的平台（不填默认两端均可用）：如 focus/blur 等仅 PC 端渲染器暴露的方法标记 ["pc"] */
    platform?: Array<PlatformType>;
  }[];
  /** 组件支持的平台（不填默认为 ["pc"]） */
  platform?: Array<PlatformType>;
  /**
   * 按设计器设备覆盖的默认属性：拖拽创建时合并到 defaultSchema.props。
   * 用于同一物料在不同端的初始配置不同（如 Excel 表格移动端默认按比例撑满）；
   * "all" 平台设计器跟随当前设备（designerStore.device）取值。
   */
  platformDefaults?: Partial<Record<"pc" | "mobile", Record<string, unknown>>>;
  /** 是否为辅助组件（不可见，不在画布中独立渲染） */
  helperOnly?: boolean;
  /**
   * 运行时状态响应声明（表单类组件必声明且含 "disabled"）。
   * 声明即承诺渲染器会消费合并进 schema.props 的对应布尔值；
   * 在线组件由元数据声明，注册期不做 fail-fast（避免一个坏元数据阻断整个设计器）。
   */
  respondsTo?: readonly ("disabled" | "readonly" | "loading")[];
  /**
   * 是否为「字段归父组件所有」的明细容器（行/列权限由 props.__rowPerm/__columnPerms 下发）。
   * 内置明细容器按 type 识别；在线组件经元数据把标记写入 defaultSchema.props.__ownedTable。
   */
  ownedTable?: boolean;
  /** 自动放置配置（指定父组件类型和位置） */
  autoPlace?: {
    parentTypes: string[];
    position: "child";
  };
}
