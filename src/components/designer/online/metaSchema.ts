/**
 * 在线组件元数据 schema 常量
 * <p>属性控件类型、各类型专属字段与中文标签的唯一事实源：元数据可视化编辑器、JSON 补全、
 * 文档与单元测试都从这里取，避免面板控件与补全候选各自漂移。</p>
 */

/** 属性控件类型（与 PropItemType 的 36 个内置值一致，不含 x- 自定义类型） */
export const PROP_ITEM_TYPES = [
  "input",
  "number",
  "year",
  "select",
  "switch",
  "color",
  "slider",
  "radio",
  "checkbox",
  "textarea",
  "json",
  "icon",
  "series-config",
  "y-axis-limit",
  "code",
  "data-field",
  "api-select",
  "dict-select",
  "biz-select",
  "biz-model-select",
  "biz-workflow-select",
  "biz-view-select",
  "biz-query-plan-select",
  "selectDept",
  "selectPost",
  "column-config",
  "field-config",
  "biz-columns",
  "biz-search-fields",
  "biz-create-form-title",
  "toolbar-buttons",
  "tabbar-items",
  "list-items",
  "string-list",
  "object-fields",
  "style-object"
] as const;

/**
 * 属性面板已注册、但未列入在线组件文档/补全集合的内部控件类型
 * <p>校验 propConfigs/styleConfigs 的 type 时必须与 PROP_ITEM_TYPES 一并放行，否则合法物料会被判错。</p>
 */
export const PROP_ITEM_TYPES_INTERNAL = ["ai-app-select", "biz-relation-field"] as const;

/** 属性控件类型中文名 */
export const PROP_TYPE_LABELS: Record<string, string> = {
  input: "单行文本",
  number: "数字输入",
  year: "年份选择",
  select: "下拉选择",
  switch: "开关",
  color: "颜色选择",
  slider: "滑块",
  radio: "单选组",
  checkbox: "多选组",
  textarea: "多行文本",
  json: "JSON 编辑",
  icon: "图标选择",
  "series-config": "图表系列配置",
  "y-axis-limit": "Y 轴界限",
  code: "代码编辑（弹窗）",
  "data-field": "数据字段绑定",
  "api-select": "接口选择",
  "dict-select": "字典选择",
  "biz-select": "业务数据选择",
  "biz-model-select": "业务模型选择",
  "biz-workflow-select": "工作流选择",
  "biz-view-select": "业务视图选择",
  "biz-query-plan-select": "查询方案选择",
  selectDept: "部门选择",
  selectPost: "岗位选择",
  "column-config": "列配置",
  "field-config": "字段配置",
  "biz-columns": "业务列选择",
  "biz-search-fields": "搜索字段",
  "biz-create-form-title": "创建表单标题",
  "toolbar-buttons": "工具栏按钮",
  "tabbar-items": "底部页签项",
  "list-items": "条目列表",
  "string-list": "字符串列表",
  "object-fields": "对象字段",
  "style-object": "样式对象"
};

/** 专属字段的编辑控件形态 */
export type MetaFieldKind = "text" | "number" | "switch" | "json" | "string-list" | "select" | "multi-select";

/** 属性配置项专属字段定义 */
export interface MetaFieldDef {
  /** 字段名 */
  key: string;
  /** 中文标签 */
  label: string;
  /** 编辑控件形态 */
  kind: MetaFieldKind;
  /** select / multi-select 的可选值 */
  options?: string[];
  /** 填写提示 */
  tip?: string;
}

/** code 类型的专属字段 */
const CODE_FIELDS: MetaFieldDef[] = [
  { key: "codeTitle", label: "弹窗标题", kind: "text" },
  { key: "codeSignature", label: "函数签名", kind: "text" },
  { key: "codeParams", label: "参数说明", kind: "json", tip: '[{ "name": "value", "type": "any", "description": "..." }]' },
  { key: "codeExample", label: "示例代码", kind: "text" },
  { key: "codeReturnDesc", label: "返回值说明", kind: "text" },
  { key: "codeEnableApiCompletion", label: "api 自动补全", kind: "switch" },
  { key: "codeEnableComponentTree", label: "组件树面板", kind: "switch" },
  { key: "codeExamples", label: "多段示例", kind: "json", tip: '[{ "title": "示例", "code": "return 1" }]' },
  {
    key: "codeInsertSnippets",
    label: "可插入代码片段",
    kind: "json",
    tip: '[{ "group": "分组", "label": "按钮名", "snippet": "代码" }]'
  },
  { key: "codeValidateParams", label: "语法预检形参", kind: "string-list", tip: "expression 模式下作为外层形参注入" },
  { key: "codeValidateMode", label: "语法预检模式", kind: "select", options: ["body", "expression"] },
  { key: "codeMarkerOwner", label: "诊断标记 owner", kind: "text", tip: "多个代码编辑器并存时用于隔离错误标记" },
  { key: "codeEnableFormDataCompletion", label: "formData 补全", kind: "switch" }
];

/** data-field 类型的专属字段 */
const DATA_FIELD_FIELDS: MetaFieldDef[] = [
  { key: "dataFieldApiIdProp", label: "接口 ID 属性名", kind: "text", tip: "API 管理模式：接口 ID 存在哪个兄弟属性" },
  { key: "dataFieldApiUrlProp", label: "接口地址属性名", kind: "text", tip: "直接模式：接口地址属性名" },
  { key: "dataFieldApiMethodProp", label: "请求方法属性名", kind: "text" },
  { key: "dataFieldApiParamsProp", label: "请求参数属性名", kind: "text" }
];

/** 类型 → 专属字段（未列出的类型没有专属字段） */
export const TYPE_EXTRA_FIELDS: Record<string, MetaFieldDef[]> = {
  number: [
    { key: "min", label: "最小值", kind: "number", tip: "元数据只支持静态数字（函数形态无法 JSON 化）" },
    { key: "max", label: "最大值", kind: "number" },
    { key: "step", label: "步长", kind: "number" }
  ],
  slider: [
    { key: "min", label: "最小值", kind: "number" },
    { key: "max", label: "最大值", kind: "number" },
    { key: "step", label: "步长", kind: "number" }
  ],
  select: [{ key: "options", label: "选项列表", kind: "json", tip: '[{ "label": "显示", "value": "值" }]' }],
  radio: [{ key: "options", label: "选项列表", kind: "json" }],
  checkbox: [{ key: "options", label: "选项列表", kind: "json" }],
  icon: [{ key: "iconLibraries", label: "限定图标库", kind: "string-list", tip: '如 ["ep"]、["vant"]；移动端图标位填 ["vant"]' }],
  code: CODE_FIELDS,
  "data-field": DATA_FIELD_FIELDS,
  "dict-select": [{ key: "dictShape", label: "字典形态", kind: "select", options: ["flat", "tree"] }],
  "biz-query-plan-select": [
    { key: "queryPlanScene", label: "读场景", kind: "select", options: ["LIST", "BY_IDS", "LOOKUP", "AGGREGATE", "EXPORT"] },
    { key: "queryPlanFormat", label: "选项格式", kind: "select", options: ["FLAT", "TREE"] },
    { key: "queryPlanLoadModes", label: "加载方式", kind: "multi-select", options: ["PAGED", "FULL", "LAZY"] },
    { key: "multiple", label: "多选（方案 ID 数组）", kind: "switch" }
  ],
  selectDept: [{ key: "selectMultiple", label: "多选", kind: "switch" }],
  selectPost: [{ key: "selectMultiple", label: "多选", kind: "switch" }],
  "biz-columns": [{ key: "fieldOnly", label: "仅选择字段", kind: "switch" }],
  "field-config": [{ key: "fieldSource", label: "字段候选来源", kind: "select", options: ["bizTable", "designerModel"] }],
  "y-axis-limit": [
    { key: "axisIndex", label: "Y 轴索引", kind: "number", tip: "0=左轴，1=右轴" },
    { key: "limitType", label: "界限类型", kind: "select", options: ["min", "max"] },
    { key: "axisName", label: "Y 轴名称", kind: "text" }
  ],
  "list-items": [
    {
      key: "itemFields",
      label: "条目字段",
      kind: "json",
      tip: '[{ "name": "label", "type": "input", "placeholder": "名称" }]'
    },
    { key: "addLabel", label: "添加按钮文字", kind: "text" },
    { key: "listItemAutoId", label: "自动生成条目 id", kind: "switch" },
    { key: "listItemType", label: "条目控件类型", kind: "select", options: ["input", "color"] }
  ],
  "string-list": [
    { key: "listItemType", label: "条目控件类型", kind: "select", options: ["input", "color"] },
    { key: "addLabel", label: "添加按钮文字", kind: "text" }
  ],
  "object-fields": [{ key: "itemFields", label: "对象字段", kind: "json" }]
};

/** 元数据顶层键（JSON 补全候选） */
export const META_TOP_LEVEL_KEYS = [
  "isContainer",
  "platform",
  "slots",
  "dropZones",
  "defaultSchema",
  "propConfigs",
  "styleConfigs",
  "eventConfigs",
  "methods",
  "respondsTo",
  "ownedTable"
];

/** 属性配置项通用键（JSON 补全候选） */
export const PROP_CONFIG_KEYS = [
  "name",
  "label",
  "type",
  "defaultValue",
  "placeholder",
  "options",
  "min",
  "max",
  "step",
  "tips",
  "description",
  "disabled",
  "platform"
];

/** 运行时状态响应候选 */
export const RESPONDS_TO_VALUES = ["disabled", "readonly", "loading"];

/** 平台候选 */
export const PLATFORM_VALUES = ["pc", "mobile"];
