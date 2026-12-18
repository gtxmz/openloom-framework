/**
 * 表单组件配置
 * 定义所有表单类组件的注册配置
 */

import type { ComponentConfigModel, DictShape, PropConfigItem } from "../types";
import type { PlanShapeRequirement } from "../utils/planShape";
import { requireNonEmpty } from "../utils/propValidation";
import { CODE_BLOCK_LANGUAGES } from "@/components/shared/codeBlockLanguages";
import {
  CUSTOM_RULE_CODE_PARAMS,
  CUSTOM_RULE_EXAMPLES,
  CUSTOM_RULE_INSERT_SNIPPETS,
  REGEX_PRESETS,
  VALIDATOR_TIMEOUT_DEFAULT,
  normalizeCustomRule,
  resolveCustomRuleType
} from "../utils/customRule";

/** 校验接口地址：不可为空，必须以 / 开头 */
function validateApiUrl(value: any): string | null {
  if (!value || !value.toString().trim()) return "地址不能为空";
  if (!value.toString().trim().startsWith("/")) return "地址必须以 / 开头";
  return null;
}

/** 通用选择器：搜索接口与查询方案至少配置一项，否则下拉与弹窗都取不到可选数据 */
function validateRemoteSelectSource(value: any, props: Record<string, any>): string | null {
  return props.searchApiId || props.queryPlanId ? null : "请配置搜索接口或查询方案";
}

/**
 * 生成表单组件通用属性配置组
 * 为所有表单组件提供统一的标签、校验、尺寸等基础配置
 * @param label 组件标签名（用于生成校验提示等默认值）
 */
function commonPropConfigs(label: string): PropConfigItem[] {
  return [
    { name: "labelWidth", label: "标签宽度", type: "number", defaultValue: 80, platform: ["pc"] },
    { name: "required", label: "是否必填", type: "switch", defaultValue: false },
    {
      name: "trigger",
      label: "校验时机",
      type: "select",
      options: [
        { label: "blur", value: "blur" },
        { label: "change", value: "change" }
      ],
      defaultValue: "blur",
      show: (props: Record<string, any>) => props.required,
      platform: ["pc"]
    },
    {
      name: "validationMessage",
      label: "校验信息",
      type: "input",
      defaultValue: `请输入${label}`,
      show: (props: Record<string, any>) => props.required
    },
    {
      name: "customRules",
      label: "自定义校验规则",
      type: "list-items",
      tips:
        "每条规则任选一种校验方式：正则校验或自定义函数。\n\n" +
        "正则示例：填 ^1[3-9]\\d{9}$，失败提示填 请输入正确的手机号。\n\n" +
        `自定义函数需填写函数表达式，可用参数：${CUSTOM_RULE_CODE_PARAMS.map(param => param.name).join(" / ")}。` +
        `默认超时 ${VALIDATOR_TIMEOUT_DEFAULT} 毫秒，0 表示不限。\n\n` +
        "参数说明、示例与智能提示见「编写代码」弹窗。",
      defaultValue: [],
      addLabel: "+ 添加规则",
      normalizeItem: normalizeCustomRule,
      itemFields: [
        {
          name: "ruleType",
          type: "radio",
          defaultValue: "pattern",
          options: [
            { label: "正则校验", value: "pattern" },
            { label: "自定义函数", value: "validator" }
          ],
          clearFields: ["pattern", "validator"]
        },
        {
          name: "pattern",
          type: "input",
          placeholder: "正则表达式，如 ^1[3-9]\\d{9}$",
          presets: REGEX_PRESETS,
          show: item => resolveCustomRuleType(item as any) === "pattern"
        },
        {
          name: "validator",
          type: "code",
          show: item => resolveCustomRuleType(item as any) === "validator",
          codeOptions: {
            codeTitle: "自定义校验函数",
            codeSignature: "(rule, value, callback, formData, api, callApi, field, row) => void | Promise<void>",
            codeParams: CUSTOM_RULE_CODE_PARAMS,
            codeExamples: CUSTOM_RULE_EXAMPLES,
            codeInsertSnippets: CUSTOM_RULE_INSERT_SNIPPETS,
            codeReturnDesc:
              "无返回值也可：调用 callback() 表示通过、callback(new Error('原因')) 表示失败；也支持返回 boolean、错误文案或 Promise",
            codeValidateMode: "expression",
            codeValidateParams: CUSTOM_RULE_CODE_PARAMS.map(param => param.name),
            codeMarkerOwner: "validator-code",
            codeEnableApiCompletion: true,
            codeEnableComponentTree: true,
            codeEnableFormDataCompletion: true
          }
        },
        { name: "message", type: "input", placeholder: "校验失败提示", defaultValue: "格式不正确" },
        {
          name: "trigger",
          type: "select",
          placeholder: "触发时机",
          defaultValue: "blur",
          options: [
            { label: "失焦时校验", value: "blur" },
            { label: "输入时校验", value: "change" }
          ]
        },
        {
          name: "timeout",
          type: "number",
          placeholder: "超时(毫秒)，0 表示不限",
          show: item => resolveCustomRuleType(item as any) === "validator"
        }
      ],
      platform: ["pc"]
    },
    {
      name: "size",
      label: "尺寸",
      type: "select",
      options: [
        { label: "大", value: "large" },
        { label: "默认", value: "default" },
        { label: "小", value: "small" }
      ],
      defaultValue: "default",
      platform: ["pc"]
    },
    { name: "clearable", label: "可清空", type: "switch", defaultValue: false },
    { name: "readonly", label: "只读", type: "switch", defaultValue: false },
    { name: "hidden", label: "隐藏", type: "switch", defaultValue: false },
    { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true, platform: ["pc"] },
    { name: "defaultValue", label: "默认值", type: "input" }
  ];
}

/**
 * 生成表单组件通用属性默认值对象
 * @param label 组件标签名
 */
function commonPropDefaults(label: string): Record<string, any> {
  return {
    labelWidth: 80,
    required: false,
    trigger: "blur",
    validationMessage: `请输入${label}`,
    customRules: "",
    size: "default",
    clearable: false,
    readonly: false,
    hidden: false,
    showLabel: true,
    defaultValue: ""
  };
}

/**
 * 生成选项数据源配置组（接口管理模式）
 * @param optionsFieldName 静态数据属性名（如 "options" 或 "data"）
 * @param optionsLabel 静态数据标签（如 "选项列表" 或 "树形数据"）
 * @param optionsDefault 静态数据默认值
 * @param optionsTips 静态数据提示信息
 * @param optionsPlaceholder 静态数据占位文本
 * @param dictShape 限定可选数据字典的形态（不填不限制）
 * @param planShape 限定可选的查询方案形状（不填不限制）
 */
function optionsDataSourceConfigs(
  optionsFieldName: string,
  optionsLabel: string,
  optionsDefault: any,
  optionsTips?: string,
  optionsPlaceholder?: string,
  dictShape?: DictShape,
  planShape?: PlanShapeRequirement
): PropConfigItem[] {
  return [
    {
      name: "optionsDataSource",
      label: "数据来源",
      type: "select",
      options: [
        { label: "静态数据", value: "static" },
        { label: "接口", value: "api" },
        { label: "数据字典", value: "dict" },
        { label: "查询方案", value: "queryPlan" }
      ],
      defaultValue: "static"
    },
    {
      name: optionsFieldName,
      label: optionsLabel,
      type: "json",
      defaultValue: optionsDefault,
      ...(optionsTips ? { tips: optionsTips } : {}),
      ...(optionsPlaceholder ? { placeholder: optionsPlaceholder } : {}),
      validate: requireNonEmpty(`请配置${optionsLabel}`),
      show: (props: Record<string, any>) => props.optionsDataSource === "static"
    },
    {
      name: "dictId",
      label: "数据字典",
      type: "dict-select",
      defaultValue: "",
      tips: "绑定数据模型字段时若字段为字典类型，将自动带入对应数据字典",
      ...(dictShape ? { dictShape } : {}),
      validate: requireNonEmpty("请选择数据字典"),
      show: (props: Record<string, any>) => props.optionsDataSource === "dict"
    },
    {
      name: "optionsApiId",
      label: "接口选择",
      type: "api-select",
      defaultValue: "",
      validate: requireNonEmpty("请选择接口"),
      show: (props: Record<string, any>) => props.optionsDataSource === "api"
    },
    {
      name: "queryPlanId",
      label: "查询方案",
      type: "biz-query-plan-select",
      defaultValue: "",
      placeholder: planShape?.format === "TREE" ? "请选择层级选项方案" : "请选择平面选项方案",
      tips: "读取设置中的「选择器」方案；此处只列出格式与加载方式匹配的方案",
      queryPlanScene: "LOOKUP",
      ...(planShape?.format ? { queryPlanFormat: planShape.format } : {}),
      ...(planShape?.loadModes?.length ? { queryPlanLoadModes: planShape.loadModes } : {}),
      validate: requireNonEmpty("请选择查询方案"),
      show: (props: Record<string, any>) => props.optionsDataSource === "queryPlan"
    },
    {
      name: "optionsDataField",
      label: "数据字段",
      type: "data-field",
      defaultValue: "",
      placeholder: "如：data.list",
      tips: "从接口响应中提取指定字段的数据作为选项列表，支持点号路径（如 data.list）。留空则使用接口完整响应数据。点击左侧刷新按钮可自动获取接口字段列表",
      dataFieldApiIdProp: "optionsApiId",
      show: (props: Record<string, any>) => props.optionsDataSource === "api"
    }
  ];
}

export const formComponents: ComponentConfigModel[] = [
  // 表单容器
  {
    type: "form",
    label: "表单",
    groupName: "表单组件",
    icon: "ep:notebook",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "form",
      label: "表单",
      icon: "ep:notebook",
      props: {
        labelPosition: "right",
        labelWidth: 80,
        labelSuffix: "",
        size: "default",
        asteriskPosition: "left",
        inlineMessage: false,
        scrollToError: false,
        inline: false,
        disabled: false,
        showLabel: true,
        hidden: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        colon: false,
        inputAlign: "left",
        validateTrigger: "onBlur",
        showErrorMessage: true,
        errorMessageAlign: "left"
      },
      children: []
    },
    propConfigs: [
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "右对齐", value: "right" },
          { label: "顶部对齐", value: "top" }
        ],
        defaultValue: "right"
      },
      { name: "labelWidth", label: "标签宽度", type: "number", defaultValue: 80 },
      { name: "labelSuffix", label: "标签后缀", type: "input", defaultValue: "", platform: ["pc"] },
      {
        name: "size",
        label: "表单尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default",
        platform: ["pc"]
      },
      {
        name: "asteriskPosition",
        label: "星号位置",
        type: "select",
        options: [
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" }
        ],
        defaultValue: "left",
        platform: ["pc"]
      },
      { name: "inlineMessage", label: "行内校验信息", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "scrollToError", label: "滚动至错误处", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "inline", label: "行内模式", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true, platform: ["pc"] },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false },
      {
        name: "colon",
        label: "标签冒号",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "在标签文字后显示冒号"
      },
      {
        name: "inputAlign",
        label: "输入对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left",
        platform: ["mobile"]
      },
      {
        name: "validateTrigger",
        label: "校验时机",
        type: "select",
        options: [
          { label: "失焦时", value: "onBlur" },
          { label: "输入时", value: "onChange" },
          { label: "提交时", value: "onSubmit" }
        ],
        defaultValue: "onBlur",
        platform: ["mobile"]
      },
      { name: "showErrorMessage", label: "显示错误提示", type: "switch", defaultValue: true, platform: ["mobile"] },
      {
        name: "errorMessageAlign",
        label: "错误提示对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left",
        platform: ["mobile"]
      }
    ],
    methods: [
      { name: "validate", label: "校验表单", description: "对整个表单进行校验，返回一个 Promise" },
      {
        name: "validateField",
        label: "校验字段",
        description: "对指定字段进行校验",
        params: [{ name: "field", type: "string | string[]", description: "需要校验的字段名" }]
      },
      { name: "resetFields", label: "重置表单", description: "重置所有字段为初始值并移除校验结果" },
      {
        name: "clearValidate",
        label: "清除校验",
        description: "移除表单的校验结果",
        params: [
          { name: "props", type: "string | string[]", description: "需要清除校验的字段名，不传则清除所有", optional: true }
        ]
      },
      {
        name: "scrollToField",
        label: "滚动到字段",
        description: "滚动到指定表单字段",
        params: [{ name: "field", type: "string", description: "需要滚动到的字段名" }]
      }
    ]
  },
  // 输入框
  {
    type: "input",
    label: "输入框",
    groupName: "表单组件",
    icon: "ep:edit",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "input",
      label: "输入框",
      field: "input",
      icon: "ep:edit",
      input: true,
      props: {
        ...commonPropDefaults("输入框"),
        inputType: "text",
        showPassword: true,
        placeholder: "请输入",
        maxlength: undefined,
        clearable: true,
        disabled: false,
        prefixIcon: "",
        suffixIcon: "",
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        inputAlign: "left",
        clearTrigger: "focus",
        autofocus: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("输入框"),
      {
        name: "inputType",
        label: "输入类型",
        type: "select",
        options: [
          { label: "文本", value: "text" },
          { label: "数字", value: "number" },
          { label: "密码", value: "password" }
        ],
        defaultValue: "text"
      },
      {
        name: "showPassword",
        label: "显示切换图标",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.inputType === "password",
        platform: ["pc"]
      },
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请输入" },
      { name: "maxlength", label: "最大长度", type: "number", min: 0 },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "prefixIcon", label: "前缀图标", type: "icon", platform: ["pc"] },
      { name: "suffixIcon", label: "后缀图标", type: "icon", platform: ["pc"] },
      {
        name: "inputAlign",
        label: "输入对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left",
        platform: ["mobile"]
      },
      {
        name: "clearTrigger",
        label: "清除按钮时机",
        type: "select",
        options: [
          { label: "聚焦时", value: "focus" },
          { label: "始终显示", value: "always" }
        ],
        defaultValue: "focus",
        platform: ["mobile"]
      },
      {
        name: "autofocus",
        label: "自动聚焦",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "页面加载后自动聚焦输入框"
      },
      {
        name: "leftIcon",
        label: "前缀图标",
        type: "icon",
        defaultValue: "",
        platform: ["mobile"],
        tips: "支持 iconify、Vant 与自定义 SVG"
      },
      {
        name: "rightIcon",
        label: "后缀图标",
        type: "icon",
        defaultValue: "",
        platform: ["mobile"],
        tips: "支持 iconify、Vant 与自定义 SVG"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "输入值改变时触发（失去焦点或按回车）",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      },
      {
        name: "input",
        label: "输入",
        description: "输入时实时触发",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "输入框获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "输入框失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      { name: "clear", label: "清空", description: "点击清空按钮时触发", params: [] },
      {
        name: "keydown",
        label: "键盘按下",
        description: "键盘按键按下时触发",
        params: [{ name: "event", type: "KeyboardEvent", description: "键盘事件对象" }]
      },
      {
        name: "keyup",
        label: "键盘松开",
        description: "键盘按键松开时触发",
        params: [{ name: "event", type: "KeyboardEvent", description: "键盘事件对象" }]
      },
      {
        name: "keypress",
        label: "键盘敲击",
        description: "键盘敲击时触发",
        params: [{ name: "event", type: "KeyboardEvent", description: "键盘事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使输入框获取焦点" },
      { name: "blur", label: "失去焦点", description: "使输入框失去焦点" },
      { name: "select", label: "选中文字", description: "选中输入框中的文字" },
      { name: "clear", label: "清空", description: "清空输入框的值" }
    ]
  },
  // 文本域
  {
    type: "textarea",
    label: "文本域",
    groupName: "表单组件",
    icon: "carbon:text-creation",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "textarea",
      label: "文本域",
      field: "textarea",
      icon: "carbon:text-creation",
      input: true,
      props: {
        ...commonPropDefaults("文本域"),
        placeholder: "请输入",
        rows: 4,
        maxlength: undefined,
        showWordLimit: false,
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        autosize: false,
        inputAlign: "left"
      }
    },
    propConfigs: [
      ...commonPropConfigs("文本域"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请输入" },
      { name: "rows", label: "行数", type: "number", defaultValue: 4, min: 1, max: 20 },
      { name: "maxlength", label: "最大长度", type: "number", min: 0 },
      { name: "showWordLimit", label: "显示字数", type: "switch", defaultValue: false },
      {
        name: "autosize",
        label: "高度自适应",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "内容增多时高度自动撑开，此时行数属性不生效"
      },
      {
        name: "inputAlign",
        label: "输入对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left",
        platform: ["mobile"]
      },
      { name: "autofocus", label: "自动聚焦", type: "switch", defaultValue: false, platform: ["mobile"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "文本域值改变时触发（失去焦点）",
        params: [{ name: "value", type: "string", description: "当前文本值" }]
      },
      {
        name: "input",
        label: "输入",
        description: "输入时实时触发",
        params: [{ name: "value", type: "string", description: "当前文本值" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使文本域获取焦点" },
      { name: "blur", label: "失去焦点", description: "使文本域失去焦点" },
      { name: "select", label: "选中文字", description: "选中文本域中的文字" },
      { name: "clear", label: "清空", description: "清空文本域的值" }
    ]
  },
  // 数字输入框
  {
    type: "inputNumber",
    label: "数字输入框",
    groupName: "表单组件",
    icon: "carbon:array-numbers",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "inputNumber",
      label: "数字输入框",
      field: "inputNumber",
      icon: "carbon:array-numbers",
      input: true,
      props: {
        ...commonPropDefaults("数字输入框"),
        min: undefined,
        max: undefined,
        step: 1,
        precision: undefined,
        controls: true,
        inputWidth: "60px",
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        integer: false,
        theme: "default",
        buttonSize: undefined,
        allowEmpty: false,
        disableInput: false,
        showPlus: true,
        showMinus: true
      }
    },
    propConfigs: [
      ...commonPropConfigs("数字输入框"),
      { name: "min", label: "最小值", type: "number" },
      { name: "max", label: "最大值", type: "number" },
      { name: "step", label: "步长", type: "number", defaultValue: 1, min: 0 },
      { name: "precision", label: "精度", type: "number", min: 0, max: 10 },
      { name: "controls", label: "控制按钮", type: "switch", defaultValue: true, platform: ["pc"] },
      {
        name: "inputWidth",
        label: "输入框宽度",
        type: "input",
        defaultValue: "60px",
        platform: ["mobile"],
        tips: "数字输入区域的宽度，位数较多时可调大（Vant 默认仅 32px）"
      },
      {
        name: "integer",
        label: "仅整数",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "开启后不允许输入小数"
      },
      {
        name: "theme",
        label: "按钮风格",
        type: "select",
        options: [
          { label: "方形按钮", value: "default" },
          { label: "圆角按钮", value: "round" }
        ],
        defaultValue: "default",
        platform: ["mobile"]
      },
      {
        name: "buttonSize",
        label: "按钮尺寸",
        type: "number",
        min: 1,
        platform: ["mobile"],
        tips: "加减按钮大小，单位 px，默认 28"
      },
      {
        name: "allowEmpty",
        label: "允许清空",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "开启后输入框内容可被完全清空"
      },
      {
        name: "disableInput",
        label: "禁止手动输入",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "只能通过加减按钮改变数值"
      },
      { name: "showPlus", label: "显示加号按钮", type: "switch", defaultValue: true, platform: ["mobile"] },
      { name: "showMinus", label: "显示减号按钮", type: "switch", defaultValue: true, platform: ["mobile"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "数值改变时触发",
        params: [
          { name: "value", type: "number", description: "当前数值" },
          { name: "oldValue", type: "number", description: "改变前的数值" }
        ]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使数字输入框获取焦点", platform: ["pc"] },
      { name: "blur", label: "失去焦点", description: "使数字输入框失去焦点", platform: ["pc"] }
    ]
  },
  // 单选框
  {
    type: "radio",
    label: "单选框",
    groupName: "表单组件",
    icon: "mdi:radiobox-marked",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "radio",
      label: "单选框",
      field: "radio",
      icon: "mdi:radiobox-marked",
      input: true,
      props: {
        ...commonPropDefaults("单选框"),
        optionsDataSource: "static",
        options: [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" },
          { label: "选项3", value: "3" }
        ],
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        disabled: false,
        textColor: ""
      }
    },
    propConfigs: [
      ...commonPropConfigs("单选框"),
      ...optionsDataSourceConfigs(
        "options",
        "选项列表",
        [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" }
        ],
        undefined,
        undefined,
        "flat",
        { format: "FLAT", loadModes: ["FULL"] }
      ),
      {
        name: "direction",
        label: "排列方向",
        type: "select",
        options: [
          { label: "垂直排列", value: "vertical" },
          { label: "水平排列", value: "horizontal" }
        ],
        defaultValue: "vertical",
        platform: ["mobile"],
        tips: "垂直排列时选项间自动留有上下间距"
      },
      {
        name: "shape",
        label: "图标形状",
        type: "select",
        options: [
          { label: "圆形", value: "round" },
          { label: "圆点", value: "dot" }
        ],
        defaultValue: "round",
        platform: ["mobile"]
      },
      { name: "iconSize", label: "图标大小", type: "number", min: 1, platform: ["mobile"], tips: "单位 px，默认 20" },
      { name: "checkedColor", label: "选中颜色", type: "color", platform: ["mobile"] },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        options: [
          { label: "右侧", value: "right" },
          { label: "左侧", value: "left" }
        ],
        defaultValue: "right",
        platform: ["mobile"]
      },
      {
        name: "labelDisabled",
        label: "标签不可点击",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "点击标签文字不切换选中状态，仅图标可点击"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "textColor", label: "文字颜色", type: "color", platform: ["pc"] }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "单选框选中值改变时触发",
        params: [{ name: "value", type: "string | number | boolean", description: "当前选中值" }]
      }
    ]
  },
  // 复选框
  {
    type: "checkbox",
    label: "复选框",
    groupName: "表单组件",
    icon: "mdi:checkbox-intermediate",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "checkbox",
      label: "复选框",
      field: "checkbox",
      icon: "mdi:checkbox-intermediate",
      input: true,
      props: {
        ...commonPropDefaults("复选框"),
        optionsDataSource: "static",
        options: [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" },
          { label: "选项3", value: "3" }
        ],
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        disabled: false,
        min: undefined,
        max: undefined,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        direction: "vertical",
        shape: "round",
        checkedColor: "",
        labelPosition: "right",
        labelDisabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("复选框"),
      ...optionsDataSourceConfigs(
        "options",
        "选项列表",
        [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" }
        ],
        undefined,
        undefined,
        "flat",
        { format: "FLAT", loadModes: ["FULL"] }
      ),
      {
        name: "direction",
        label: "排列方向",
        type: "select",
        options: [
          { label: "垂直排列", value: "vertical" },
          { label: "水平排列", value: "horizontal" }
        ],
        defaultValue: "vertical",
        platform: ["mobile"],
        tips: "垂直排列时选项间自动留有上下间距"
      },
      {
        name: "shape",
        label: "图标形状",
        type: "select",
        options: [
          { label: "圆形", value: "round" },
          { label: "方形", value: "square" }
        ],
        defaultValue: "round",
        platform: ["mobile"]
      },
      { name: "iconSize", label: "图标大小", type: "number", min: 1, platform: ["mobile"], tips: "单位 px，默认 20" },
      { name: "checkedColor", label: "选中颜色", type: "color", platform: ["mobile"] },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        options: [
          { label: "右侧", value: "right" },
          { label: "左侧", value: "left" }
        ],
        defaultValue: "right",
        platform: ["mobile"]
      },
      {
        name: "labelDisabled",
        label: "标签不可点击",
        type: "switch",
        defaultValue: false,
        platform: ["mobile"],
        tips: "点击标签文字不切换选中状态，仅图标可点击"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "min", label: "最少勾选", type: "number", min: 0, platform: ["pc"], tips: "仅 PC 端有效，Vant 复选框组无此属性" },
      { name: "max", label: "最多勾选", type: "number", min: 0 }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "复选框勾选状态改变时触发",
        params: [{ name: "value", type: "array", description: "当前选中值数组" }]
      }
    ]
  },
  // 选择框
  {
    type: "select",
    label: "选择框",
    groupName: "表单组件",
    icon: "ep:arrow-down",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "select",
      label: "选择框",
      field: "select",
      icon: "ep:arrow-down",
      input: true,
      props: {
        ...commonPropDefaults("选择框"),
        placeholder: "请选择",
        optionsDataSource: "static",
        options: [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" },
          { label: "选项3", value: "3" }
        ],
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        multiple: false,
        clearable: true,
        filterable: false,
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        title: "",
        confirmButtonText: "确认",
        cancelButtonText: "取消",
        toolbarPosition: "top",
        visibleOptionNum: 6,
        optionHeight: 44
      }
    },
    propConfigs: [
      ...commonPropConfigs("选择框"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择" },
      ...optionsDataSourceConfigs(
        "options",
        "选项列表",
        [
          { label: "选项1", value: "1" },
          { label: "选项2", value: "2" }
        ],
        undefined,
        undefined,
        "flat",
        { format: "FLAT", loadModes: ["PAGED", "FULL"] }
      ),
      { name: "multiple", label: "多选", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "filterable", label: "可搜索", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", platform: ["mobile"], tips: "留空使用组件标签" },
      { name: "confirmButtonText", label: "确认按钮文字", type: "input", defaultValue: "确认", platform: ["mobile"] },
      { name: "cancelButtonText", label: "取消按钮文字", type: "input", defaultValue: "取消", platform: ["mobile"] },
      {
        name: "toolbarPosition",
        label: "工具栏位置",
        type: "select",
        options: [
          { label: "顶部", value: "top" },
          { label: "底部", value: "bottom" }
        ],
        defaultValue: "top",
        platform: ["mobile"]
      },
      {
        name: "visibleOptionNum",
        label: "可视选项数",
        type: "number",
        defaultValue: 6,
        min: 1,
        platform: ["mobile"],
        tips: "决定滚动区高度"
      },
      { name: "optionHeight", label: "选项高度", type: "number", defaultValue: 44, min: 1, platform: ["mobile"], tips: "单位 px" }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "选中值改变时触发",
        params: [{ name: "value", type: "any", description: "当前选中值" }]
      },
      {
        name: "visible-change",
        label: "下拉显示/隐藏",
        description: "下拉框出现/隐藏时触发",
        params: [{ name: "visible", type: "boolean", description: "是否显示" }]
      },
      {
        name: "remove-tag",
        label: "移除标签",
        description: "多选模式下移除标签时触发",
        params: [{ name: "value", type: "any", description: "被移除的标签值" }]
      },
      { name: "clear", label: "清空", description: "点击清空按钮时触发", params: [] },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使选择框获取焦点", platform: ["pc"] },
      { name: "blur", label: "失去焦点", description: "使选择框失去焦点", platform: ["pc"] },
      { name: "selectedLabel", label: "获取选中标签", description: "获取当前选中项的显示文本", returns: "string" }
    ]
  },
  // 级联选择器
  {
    type: "cascader",
    label: "级联选择器",
    groupName: "表单组件",
    icon: "ep:share",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "cascader",
      label: "级联选择器",
      field: "cascader",
      icon: "ep:share",
      input: true,
      props: {
        ...commonPropDefaults("级联选择器"),
        placeholder: "请选择",
        optionsDataSource: "static",
        options: [
          {
            value: "1",
            label: "选项1",
            children: [
              { value: "1-1", label: "子选项1-1" },
              { value: "1-2", label: "子选项1-2" }
            ]
          },
          {
            value: "2",
            label: "选项2",
            children: [
              { value: "2-1", label: "子选项2-1" },
              { value: "2-2", label: "子选项2-2" }
            ]
          }
        ],
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        clearable: true,
        showAllLevels: true,
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        title: "",
        activeColor: "",
        swipeable: true,
        closeable: true,
        closeIcon: "cross"
      }
    },
    propConfigs: [
      ...commonPropConfigs("级联选择器"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择" },
      ...optionsDataSourceConfigs(
        "options",
        "选项数据",
        [
          {
            value: "1",
            label: "选项1",
            children: [
              { value: "1-1", label: "子选项1-1" },
              { value: "1-2", label: "子选项1-2" }
            ]
          },
          {
            value: "2",
            label: "选项2",
            children: [
              { value: "2-1", label: "子选项2-1" },
              { value: "2-2", label: "子选项2-2" }
            ]
          }
        ],
        "级联数据格式: [{value, label, children?}]",
        undefined,
        "tree",
        { format: "TREE", loadModes: ["FULL", "LAZY"] }
      ),
      { name: "showAllLevels", label: "展示全路径", type: "switch", defaultValue: true },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", platform: ["mobile"], tips: "留空使用组件标签" },
      { name: "activeColor", label: "选中高亮色", type: "color", platform: ["mobile"] },
      {
        name: "swipeable",
        label: "滑动切换标签",
        type: "switch",
        defaultValue: true,
        platform: ["mobile"],
        tips: "开启后可左右滑动切换层级"
      },
      { name: "closeable", label: "显示关闭图标", type: "switch", defaultValue: true, platform: ["mobile"] },
      {
        name: "closeIcon",
        label: "关闭图标",
        type: "icon",
        iconLibraries: ["vant"],
        defaultValue: "cross",
        platform: ["mobile"],
        tips: "Vant 图标（该位置仅支持 Vant）"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "选中值改变时触发",
        params: [{ name: "value", type: "array", description: "当前选中值数组" }]
      },
      {
        name: "visible-change",
        label: "下拉显示/隐藏",
        description: "下拉框出现/隐藏时触发",
        params: [{ name: "visible", type: "boolean", description: "是否显示" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      {
        name: "getCheckedNodes",
        label: "获取选中节点",
        description: "获取当前选中的节点列表",
        returns: "array",
        platform: ["pc"]
      },
      {
        name: "togglePopperVisible",
        label: "切换下拉显示",
        description: "切换下拉弹框的显示/隐藏状态",
        params: [{ name: "visible", type: "boolean", description: "是否显示，不传则取反", optional: true }],
        platform: ["pc"]
      },
      { name: "focus", label: "获取焦点", description: "使级联选择器获取焦点", platform: ["pc"] },
      { name: "blur", label: "失去焦点", description: "使级联选择器失去焦点", platform: ["pc"] },
      { name: "presentText", label: "获取选中文本", description: "获取当前选中项的显示文本", returns: "string" }
    ]
  },
  // 日期选择器
  {
    type: "datePicker",
    label: "日期选择器",
    groupName: "表单组件",
    icon: "ep:calendar",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "datePicker",
      label: "日期选择器",
      field: "datePicker",
      icon: "ep:calendar",
      input: true,
      props: {
        ...commonPropDefaults("日期选择器"),
        placeholder: "请选择日期",
        type: "date",
        format: "YYYY-MM-DD",
        valueFormat: "YYYY-MM-DD",
        clearable: true,
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        title: "",
        confirmButtonText: "确认",
        cancelButtonText: "取消",
        columnsType: undefined,
        visibleOptionNum: 6
      }
    },
    propConfigs: [
      ...commonPropConfigs("日期选择器"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择日期" },
      {
        name: "type",
        label: "日期类型",
        type: "select",
        options: [
          { label: "日期", value: "date" },
          { label: "多日期", value: "dates" },
          { label: "日期范围", value: "daterange" },
          { label: "月份", value: "month" },
          { label: "年份", value: "year" }
        ],
        defaultValue: "date",
        platform: ["pc"]
      },
      { name: "format", label: "显示格式", type: "input", defaultValue: "YYYY-MM-DD", platform: ["pc"] },
      { name: "valueFormat", label: "值格式", type: "input", defaultValue: "YYYY-MM-DD", platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", platform: ["mobile"], tips: "留空使用组件标签" },
      { name: "confirmButtonText", label: "确认按钮文字", type: "input", defaultValue: "确认", platform: ["mobile"] },
      { name: "cancelButtonText", label: "取消按钮文字", type: "input", defaultValue: "取消", platform: ["mobile"] },
      {
        name: "columnsType",
        label: "选择粒度",
        type: "select",
        options: [
          { label: "年月日", value: "year-month-day" },
          { label: "年月", value: "year-month" },
          { label: "年月日时分", value: "year-month-day-hour-minute" },
          { label: "年月日时分秒", value: "full" }
        ],
        defaultValue: "year-month-day",
        platform: ["mobile"],
        tips: "控制滚轮显示的列组合"
      },
      {
        name: "visibleOptionNum",
        label: "可视选项数",
        type: "number",
        defaultValue: 6,
        min: 1,
        platform: ["mobile"],
        tips: "决定滚动区高度"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "日期值改变时触发",
        params: [{ name: "value", type: "string | array", description: "当前日期值" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "visible-change",
        label: "下拉显示/隐藏",
        description: "日期面板显示/隐藏时触发",
        params: [{ name: "visible", type: "boolean", description: "是否显示" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使日期选择器获取焦点", platform: ["pc"] },
      { name: "blur", label: "失去焦点", description: "使日期选择器失去焦点", platform: ["pc"] }
    ]
  },
  // 时间选择器
  {
    type: "timePicker",
    label: "时间选择器",
    groupName: "表单组件",
    icon: "ep:clock",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "timePicker",
      label: "时间选择器",
      field: "timePicker",
      icon: "ep:clock",
      input: true,
      props: {
        ...commonPropDefaults("时间选择器"),
        placeholder: "请选择时间",
        format: "HH:mm:ss",
        valueFormat: "HH:mm:ss",
        clearable: true,
        disabled: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        title: "",
        confirmButtonText: "确认",
        cancelButtonText: "取消",
        columnsType: undefined,
        minTime: "",
        maxTime: "",
        visibleOptionNum: 6
      }
    },
    propConfigs: [
      ...commonPropConfigs("时间选择器"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择时间" },
      { name: "format", label: "显示格式", type: "input", defaultValue: "HH:mm:ss", platform: ["pc"] },
      { name: "valueFormat", label: "值格式", type: "input", defaultValue: "HH:mm:ss", platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", platform: ["mobile"], tips: "留空使用组件标签" },
      { name: "confirmButtonText", label: "确认按钮文字", type: "input", defaultValue: "确认", platform: ["mobile"] },
      { name: "cancelButtonText", label: "取消按钮文字", type: "input", defaultValue: "取消", platform: ["mobile"] },
      {
        name: "columnsType",
        label: "选择粒度",
        type: "select",
        options: [
          { label: "时分", value: "hour-minute" },
          { label: "时分秒", value: "hour-minute-second" },
          { label: "分秒", value: "minute-second" },
          { label: "时", value: "hour" }
        ],
        defaultValue: "hour-minute",
        platform: ["mobile"],
        tips: "控制滚轮显示的列组合"
      },
      {
        name: "minTime",
        label: "可选时间下限",
        type: "input",
        defaultValue: "",
        placeholder: "如 09:00:00",
        platform: ["mobile"]
      },
      {
        name: "maxTime",
        label: "可选时间上限",
        type: "input",
        defaultValue: "",
        placeholder: "如 18:00:00",
        platform: ["mobile"]
      },
      {
        name: "visibleOptionNum",
        label: "可视选项数",
        type: "number",
        defaultValue: 6,
        min: 1,
        platform: ["mobile"],
        tips: "决定滚动区高度"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "时间值改变时触发",
        params: [{ name: "value", type: "string", description: "当前时间值" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使时间选择器获取焦点", platform: ["pc"] },
      { name: "blur", label: "失去焦点", description: "使时间选择器失去焦点", platform: ["pc"] }
    ]
  },
  // 人员选择
  {
    type: "selectUser",
    label: "人员选择",
    groupName: "表单组件",
    icon: "ep:user",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "selectUser",
      label: "人员选择",
      field: "selectUser",
      icon: "ep:user",
      input: true,
      props: {
        ...commonPropDefaults("人员选择"),
        limit: 1,
        placeholder: "点击图标或输入工号/姓名筛选",
        disabled: false,
        allowDisabledUser: false,
        maxCollapseTags: 1,
        enableFilter: false,
        deptIds: [],
        postIds: [],
        includeSub: true
      }
    },
    propConfigs: [
      ...commonPropConfigs("人员选择"),
      {
        name: "limit",
        label: "可选人数",
        type: "number",
        defaultValue: 1,
        min: 1,
        tips: "1人时数据为ID，大于1人时数据为ID数组"
      },
      {
        name: "maxCollapseTags",
        label: "最大折叠标签数",
        type: "number",
        defaultValue: 1,
        min: 1,
        max: (props: Record<string, any>) => props.limit ?? 1,
        tips: "多选时最多显示几个标签后折叠，不可超过可选人数"
      },
      {
        name: "enableFilter",
        label: "筛选部门/岗位",
        type: "switch",
        defaultValue: false,
        tips: "开启后可配置部门、岗位筛选条件"
      },
      {
        name: "deptIds",
        label: "部门筛选",
        type: "selectDept",
        selectMultiple: true,
        defaultValue: [],
        show: (props: Record<string, any>) => !!props.enableFilter
      },
      {
        name: "postIds",
        label: "岗位筛选",
        type: "selectPost",
        selectMultiple: true,
        defaultValue: [],
        show: (props: Record<string, any>) => !!props.enableFilter
      },
      {
        name: "includeSub",
        label: "包含子部门/岗位",
        type: "switch",
        defaultValue: true,
        tips: "筛选人员时是否包含限定部门/岗位的子部门/岗位",
        show: (props: Record<string, any>) => !!props.enableFilter
      },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "输入工号或姓名筛选" },
      { name: "disabled", label: "是否禁用", type: "switch", defaultValue: false },
      { name: "allowDisabledUser", label: "允许禁用人员", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "onSelected",
        label: "选择完成",
        description: "人员选择完成时触发",
        params: [{ name: "list", type: "array", description: "已选择的人员列表" }]
      }
    ],
    methods: []
  },
  // 部门选择
  {
    type: "selectDept",
    label: "部门选择",
    groupName: "表单组件",
    icon: "ep:office-building",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "selectDept",
      label: "部门选择",
      field: "selectDept",
      icon: "ep:office-building",
      input: true,
      props: {
        ...commonPropDefaults("部门选择"),
        multiple: false,
        multipleLimit: 3,
        placeholder: "请选择部门",
        disabled: false,
        maxCollapseTags: 3
      }
    },
    propConfigs: [
      ...commonPropConfigs("部门选择"),
      { name: "multiple", label: "是否多选", type: "switch", defaultValue: false },
      {
        name: "multipleLimit",
        label: "最多可选数",
        type: "number",
        defaultValue: 0,
        min: 0,
        tips: "0表示不限制，多选时生效",
        show: (props: Record<string, any>) => !!props.multiple
      },
      {
        name: "maxCollapseTags",
        label: "最大折叠标签数",
        type: "number",
        defaultValue: 1,
        min: 1,
        tips: "多选时最多显示几个标签后折叠",
        show: (props: Record<string, any>) => !!props.multiple
      },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请选择部门" },
      { name: "disabled", label: "是否禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "onSelected",
        label: "选择完成",
        description: "部门选择完成时触发",
        params: [{ name: "value", type: "string|string[]", description: "已选择的部门ID（单选时为string，多选时为string[]）" }]
      }
    ],
    methods: []
  },
  // 岗位选择
  {
    type: "selectPost",
    label: "岗位选择",
    groupName: "表单组件",
    icon: "carbon:user-profile-alt",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "selectPost",
      label: "岗位选择",
      field: "selectPost",
      icon: "carbon:user-profile-alt",
      input: true,
      props: {
        ...commonPropDefaults("岗位选择"),
        multiple: false,
        multipleLimit: 3,
        placeholder: "请选择岗位",
        disabled: false,
        maxCollapseTags: 3
      }
    },
    propConfigs: [
      ...commonPropConfigs("岗位选择"),
      { name: "multiple", label: "是否多选", type: "switch", defaultValue: false },
      {
        name: "multipleLimit",
        label: "最多可选数",
        type: "number",
        defaultValue: 0,
        min: 0,
        tips: "0表示不限制，多选时生效",
        show: (props: Record<string, any>) => !!props.multiple
      },
      {
        name: "maxCollapseTags",
        label: "最大折叠标签数",
        type: "number",
        defaultValue: 1,
        min: 1,
        tips: "多选时最多显示几个标签后折叠",
        show: (props: Record<string, any>) => !!props.multiple
      },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请选择岗位" },
      { name: "disabled", label: "是否禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "onSelected",
        label: "选择完成",
        description: "岗位选择完成时触发",
        params: [{ name: "value", type: "string|string[]", description: "已选择的岗位ID（单选时为string，多选时为string[]）" }]
      }
    ],
    methods: []
  },
  // 文件上传
  {
    type: "upload",
    label: "文件上传",
    groupName: "表单组件",
    icon: "ep:upload",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "upload",
      label: "文件上传",
      field: "upload",
      icon: "ep:upload",
      input: true,
      props: {
        ...commonPropDefaults("文件上传"),
        action: "/common/upload",
        deleteAction: "/common/delete",
        previewAction: "/api/common/file",
        fileNameAction: "/common/fileName",
        readonly: false,
        disabled: false,
        accept: "",
        limit: 3,
        multiple: false,
        listType: "text",
        compactMode: false,
        tip: "",
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        maxSize: 0,
        showUpload: true,
        deletable: true,
        uploadIcon: "plus",
        uploadText: "",
        previewSize: 80,
        capture: "",
        imageFit: "contain"
      }
    },
    propConfigs: [
      ...commonPropConfigs("文件上传"),
      {
        name: "action",
        label: "上传地址",
        type: "input",
        defaultValue: "/common/upload",
        validate: validateApiUrl
      },
      {
        name: "deleteAction",
        label: "删除地址",
        type: "input",
        defaultValue: "/common/delete",
        validate: validateApiUrl
      },
      {
        name: "previewAction",
        label: "预览地址",
        type: "input",
        defaultValue: "/api/common/file",
        validate: validateApiUrl
      },
      {
        name: "fileNameAction",
        label: "文件名查询地址",
        type: "input",
        defaultValue: "/common/fileName",
        validate: validateApiUrl
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "accept", label: "接受类型", type: "input", placeholder: "如 .jpg,.png,.pdf" },
      { name: "limit", label: "最大数量", type: "number", defaultValue: 3, min: 1 },
      {
        name: "compactMode",
        label: "紧凑模式",
        type: "switch",
        defaultValue: false,
        platform: ["pc"],
        tips: "单行显示文件名：点击名称下载，右侧上传；放不下时点「更多」查看全部（仅 PC）"
      },
      { name: "multiple", label: "多选文件", type: "switch", defaultValue: false },
      {
        name: "listType",
        label: "列表类型",
        type: "select",
        options: [
          { label: "文本", value: "text" },
          { label: "图片", value: "picture" },
          { label: "卡片", value: "picture-card" }
        ],
        defaultValue: "text",
        show: (props: Record<string, any>) => props.compactMode !== true,
        platform: ["pc"]
      },
      {
        name: "tip",
        label: "提示文本",
        type: "input",
        defaultValue: "支持上传文件",
        show: (props: Record<string, any>) => props.compactMode !== true,
        platform: ["pc"]
      },
      {
        name: "maxSize",
        label: "单个文件大小限制",
        type: "number",
        defaultValue: 0,
        min: 0,
        platform: ["mobile"],
        tips: "单位 MB，0 表示不限制"
      },
      { name: "showUpload", label: "显示上传按钮", type: "switch", defaultValue: true, platform: ["mobile"] },
      {
        name: "deletable",
        label: "可删除文件",
        type: "switch",
        defaultValue: true,
        platform: ["mobile"],
        tips: "是否允许删除已上传的文件"
      },
      {
        name: "uploadIcon",
        label: "上传按钮图标",
        type: "icon",
        iconLibraries: ["vant"],
        defaultValue: "plus",
        platform: ["mobile"],
        tips: "Vant 图标（该位置仅支持 Vant）"
      },
      {
        name: "uploadText",
        label: "上传按钮文字",
        type: "input",
        defaultValue: "",
        platform: ["mobile"],
        tips: "留空仅显示图标"
      },
      {
        name: "previewSize",
        label: "预览图尺寸",
        type: "number",
        defaultValue: 80,
        min: 1,
        platform: ["mobile"],
        tips: "单位 px"
      },
      {
        name: "capture",
        label: "拍照采集",
        type: "select",
        options: [
          { label: "关闭", value: "" },
          { label: "后置摄像头", value: "environment" },
          { label: "前置摄像头", value: "user" }
        ],
        defaultValue: "",
        platform: ["mobile"],
        tips: "设置后在移动端仅允许调用相机拍摄"
      },
      {
        name: "imageFit",
        label: "图片填充方式",
        type: "select",
        options: [
          { label: "等比缩放(含边距)", value: "contain" },
          { label: "等比缩放(裁边)", value: "cover" },
          { label: "拉伸铺满", value: "fill" }
        ],
        defaultValue: "contain",
        platform: ["mobile"]
      }
    ],
    eventConfigs: [
      {
        name: "success",
        label: "上传成功",
        description: "文件上传成功时触发",
        params: [
          { name: "response", type: "object", description: "服务器响应数据" },
          { name: "file", type: "object", description: "上传的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "error",
        label: "上传失败",
        description: "文件上传失败时触发",
        params: [
          { name: "err", type: "Error", description: "错误信息" },
          { name: "file", type: "object", description: "上传的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "change",
        label: "文件改变",
        description: "文件状态改变时触发",
        params: [
          { name: "file", type: "object", description: "当前文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "remove",
        label: "移除文件",
        description: "文件被移除时触发",
        params: [
          { name: "file", type: "object", description: "被移除的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "exceed",
        label: "超出限制",
        description: "文件数量超出限制时触发",
        params: [
          { name: "files", type: "array", description: "超出的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      }
    ],
    methods: [
      {
        name: "abort",
        label: "取消上传",
        description: "取消正在上传的文件",
        params: [{ name: "file", type: "object", description: "要取消的文件" }],
        platform: ["pc"]
      },
      { name: "submit", label: "提交上传", description: "手动提交上传列表中的文件", platform: ["pc"] },
      { name: "clearFiles", label: "清空文件", description: "清空已上传的文件列表" }
    ]
  },
  // 图片上传
  {
    type: "imageUpload",
    label: "图片上传",
    groupName: "表单组件",
    icon: "carbon:cloud-upload",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "imageUpload",
      label: "图片上传",
      field: "imageUpload",
      icon: "carbon:cloud-upload",
      input: true,
      props: {
        ...commonPropDefaults("图片上传"),
        action: "/common/upload",
        deleteAction: "/common/delete",
        previewAction: "/api/common/file",
        accept: "image/*",
        limit: 5,
        listType: "picture-card",
        compactMode: false,
        disabled: false,
        multiple: true,
        readonly: false,
        // 以下为移动端 Vant 专属属性，PC 端渲染时忽略
        maxSize: 0,
        showUpload: true,
        deletable: true,
        uploadIcon: "plus",
        previewSize: 80,
        capture: "",
        imageFit: "contain"
      }
    },
    propConfigs: [
      ...commonPropConfigs("图片上传"),
      {
        name: "action",
        label: "上传地址",
        type: "input",
        defaultValue: "/api/common/uploadBatch",
        validate: validateApiUrl
      },
      {
        name: "deleteAction",
        label: "删除地址",
        type: "input",
        defaultValue: "/common/delete",
        validate: validateApiUrl
      },
      {
        name: "previewAction",
        label: "预览地址",
        type: "input",
        defaultValue: "/api/common/file",
        validate: validateApiUrl
      },
      { name: "accept", label: "接受类型", type: "input", defaultValue: "image/*" },
      { name: "limit", label: "最大数量", type: "number", defaultValue: 5, min: 1 },
      {
        name: "compactMode",
        label: "紧凑模式",
        type: "switch",
        defaultValue: false,
        platform: ["pc"],
        tips: "单行显示名称：点击名称查看图片，右侧上传；放不下时点「更多」查看全部（仅 PC）"
      },
      {
        name: "listType",
        label: "列表类型",
        type: "select",
        options: [{ label: "卡片", value: "picture-card" }],
        defaultValue: "picture-card",
        show: (props: Record<string, any>) => props.compactMode !== true,
        platform: ["pc"]
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "multiple", label: "多选图片", type: "switch", defaultValue: true, platform: ["mobile"] },
      {
        name: "maxSize",
        label: "单个文件大小限制",
        type: "number",
        defaultValue: 0,
        min: 0,
        platform: ["mobile"],
        tips: "单位 MB，0 表示不限制"
      },
      { name: "showUpload", label: "显示上传按钮", type: "switch", defaultValue: true, platform: ["mobile"] },
      {
        name: "deletable",
        label: "可删除图片",
        type: "switch",
        defaultValue: true,
        platform: ["mobile"],
        tips: "是否允许删除已上传的图片"
      },
      {
        name: "uploadIcon",
        label: "上传按钮图标",
        type: "icon",
        iconLibraries: ["vant"],
        defaultValue: "plus",
        platform: ["mobile"],
        tips: "Vant 图标（该位置仅支持 Vant）"
      },
      {
        name: "previewSize",
        label: "预览图尺寸",
        type: "number",
        defaultValue: 80,
        min: 1,
        platform: ["mobile"],
        tips: "单位 px"
      },
      {
        name: "capture",
        label: "拍照采集",
        type: "select",
        options: [
          { label: "关闭", value: "" },
          { label: "后置摄像头", value: "environment" },
          { label: "前置摄像头", value: "user" }
        ],
        defaultValue: "",
        platform: ["mobile"],
        tips: "设置后在移动端仅允许调用相机拍摄"
      },
      {
        name: "imageFit",
        label: "图片填充方式",
        type: "select",
        options: [
          { label: "等比缩放(含边距)", value: "contain" },
          { label: "等比缩放(裁边)", value: "cover" },
          { label: "拉伸铺满", value: "fill" }
        ],
        defaultValue: "contain",
        platform: ["mobile"]
      }
    ],
    eventConfigs: [
      {
        name: "success",
        label: "上传成功",
        description: "图片上传成功时触发",
        params: [
          { name: "response", type: "object", description: "服务器响应数据" },
          { name: "file", type: "object", description: "上传的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "error",
        label: "上传失败",
        description: "图片上传失败时触发",
        params: [
          { name: "err", type: "Error", description: "错误信息" },
          { name: "file", type: "object", description: "上传的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "change",
        label: "文件改变",
        description: "文件状态改变时触发",
        params: [
          { name: "file", type: "object", description: "当前文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      },
      {
        name: "remove",
        label: "移除文件",
        description: "文件被移除时触发",
        params: [
          { name: "file", type: "object", description: "被移除的文件" },
          { name: "fileList", type: "array", description: "当前文件列表" }
        ]
      }
    ],
    methods: [
      {
        name: "abort",
        label: "取消上传",
        description: "取消正在上传的图片",
        params: [{ name: "file", type: "object", description: "要取消的文件" }],
        platform: ["pc"]
      },
      { name: "submit", label: "提交上传", description: "手动提交上传列表中的图片", platform: ["pc"] },
      { name: "clearFiles", label: "清空文件", description: "清空已上传的图片列表" }
    ]
  },
  // 滑块
  {
    type: "slider",
    label: "滑块",
    groupName: "表单组件",
    icon: "ep:minus",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "slider",
      label: "滑块",
      field: "slider",
      icon: "ep:minus",
      input: true,
      props: {
        ...commonPropDefaults("滑块"),
        defaultValue: 0,
        min: 0,
        max: 100,
        step: 1,
        showInput: false,
        range: false,
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("滑块"),
      { name: "min", label: "最小值", type: "number", defaultValue: 0 },
      { name: "max", label: "最大值", type: "number", defaultValue: 100 },
      { name: "step", label: "步长", type: "number", defaultValue: 1, min: 1 },
      { name: "showInput", label: "显示输入框", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "range", label: "范围选择", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "松开鼠标时触发",
        params: [{ name: "value", type: "number", description: "当前滑块值" }]
      },
      {
        name: "input",
        label: "输入",
        description: "拖动时实时触发",
        params: [{ name: "value", type: "number", description: "当前滑块值" }]
      }
    ]
  },
  // 颜色选择器
  {
    type: "colorPicker",
    label: "颜色选择器",
    groupName: "表单组件",
    icon: "carbon:color-palette",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "colorPicker",
      label: "颜色选择器",
      field: "colorPicker",
      icon: "carbon:color-palette",
      input: true,
      props: {
        ...commonPropDefaults("颜色选择器"),
        showAlpha: false,
        colorFormat: "hex",
        predefine: ["#ff4500", "#ff8c00", "#ffd700", "#90ee90", "#00ced1", "#1e90ff", "#c71585"],
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("颜色选择器"),
      { name: "showAlpha", label: "透明度", type: "switch", defaultValue: false },
      {
        name: "colorFormat",
        label: "颜色格式",
        type: "select",
        options: [
          { label: "HEX", value: "hex" },
          { label: "RGB", value: "rgb" },
          { label: "HSL", value: "hsl" }
        ],
        defaultValue: "hex"
      },
      {
        name: "predefine",
        label: "预定义颜色",
        type: "string-list",
        listItemType: "color",
        defaultValue: ["#ff4500", "#1e90ff", "#ffd700"],
        addLabel: "+ 添加颜色"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "颜色值改变时触发",
        params: [{ name: "value", type: "string", description: "当前颜色值" }]
      },
      {
        name: "active-change",
        label: "激活颜色改变",
        description: "面板中当前显示的颜色改变时触发",
        params: [{ name: "value", type: "string", description: "面板中激活的颜色值" }]
      }
    ]
  },
  // 开关
  {
    type: "switch",
    label: "开关",
    groupName: "表单组件",
    icon: "ep:open",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "switch",
      label: "开关",
      field: "switch",
      icon: "ep:open",
      input: true,
      props: {
        ...commonPropDefaults("开关"),
        defaultValue: "false",
        activeText: "",
        inactiveText: "",
        activeValue: "true",
        inactiveValue: "false",
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("开关"),
      { name: "activeText", label: "开启文本", type: "input", platform: ["pc"] },
      { name: "inactiveText", label: "关闭文本", type: "input", platform: ["pc"] },
      { name: "activeValue", label: "开启值", type: "input", defaultValue: "true", platform: ["pc"] },
      { name: "inactiveValue", label: "关闭值", type: "input", defaultValue: "false", platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "开关状态改变时触发",
        params: [{ name: "value", type: "boolean", description: "当前开关状态值" }]
      }
    ]
  },
  // 评分
  {
    type: "rate",
    label: "评分",
    groupName: "表单组件",
    icon: "mdi:star-half-full",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "rate",
      label: "评分",
      field: "rate",
      icon: "mdi:star-half-full",
      input: true,
      props: {
        ...commonPropDefaults("评分"),
        defaultValue: 0,
        max: 5,
        allowHalf: false,
        showText: false,
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("评分"),
      { name: "max", label: "最大分值", type: "number", defaultValue: 5, min: 1 },
      { name: "allowHalf", label: "允许半选", type: "switch", defaultValue: false },
      { name: "showText", label: "显示文字", type: "switch", defaultValue: false },
      {
        name: "texts",
        label: "辅助文字",
        type: "string-list",
        defaultValue: [],
        addLabel: "+ 添加文字",
        placeholder: "如：满意",
        description: "辅助文字数组，长度需与最大分值一致",
        tips: '示例：["极差", "失望", "一般", "满意", "惊喜"]，逐项填写即可',
        show: (props: Record<string, any>) => props.showText === true,
        platform: ["pc"]
      },
      {
        name: "textColor",
        label: "文字颜色",
        type: "color",
        defaultValue: "",
        show: (props: Record<string, any>) => props.showText === true,
        platform: ["pc"]
      },
      { name: "color1", label: "低分颜色", type: "color", defaultValue: "", platform: ["pc"] },
      { name: "color2", label: "中分颜色", type: "color", defaultValue: "", platform: ["pc"] },
      { name: "color3", label: "高分颜色", type: "color", defaultValue: "", platform: ["pc"] },
      { name: "voidColor", label: "未选中颜色", type: "color", defaultValue: "", platform: ["pc"] },
      { name: "icon1", label: "低分图标", type: "icon", defaultValue: "", platform: ["pc"] },
      { name: "icon2", label: "中分图标", type: "icon", defaultValue: "", platform: ["pc"] },
      { name: "icon3", label: "高分图标", type: "icon", defaultValue: "", platform: ["pc"] },
      { name: "voidIcon", label: "未选中图标", type: "icon", defaultValue: "", platform: ["pc"] },
      { name: "disabledVoidIcon", label: "禁用未选中图标", type: "icon", defaultValue: "", platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "评分值改变时触发",
        params: [{ name: "value", type: "number", description: "当前评分值" }]
      }
    ],
    methods: [
      {
        name: "setCurrentValue",
        label: "设置当前值",
        description: "手动设置评分的当前值",
        params: [{ name: "val", type: "number", description: "要设置的评分值" }]
      },
      { name: "resetCurrentValue", label: "重置当前值", description: "重置评分的当前值为初始值" }
    ]
  },
  // 一次性密码输入框
  {
    type: "inputOtp",
    label: "一次性密码",
    groupName: "表单组件",
    icon: "ep:key",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "inputOtp",
      label: "一次性密码",
      field: "inputOtp",
      icon: "ep:key",
      input: true,
      props: {
        ...commonPropDefaults("一次性密码"),
        length: 6,
        otpType: "number",
        displayType: "outlined",
        mask: false,
        separator: "",
        validator: "",
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("一次性密码"),
      { name: "length", label: "位数", type: "number", defaultValue: 6, min: 1, max: 10 },
      {
        name: "otpType",
        label: "输入类型",
        type: "select",
        options: [
          { label: "文本", value: "text" },
          { label: "数字", value: "number" }
        ],
        defaultValue: "number"
      },
      {
        name: "displayType",
        label: "展示类型",
        type: "select",
        options: [
          { label: "描边", value: "outlined" },
          { label: "填充", value: "filled" },
          { label: "下划线", value: "underlined" }
        ],
        defaultValue: "outlined"
      },
      { name: "mask", label: "密码模式", type: "switch", defaultValue: false },
      { name: "separator", label: "分隔符", type: "input", defaultValue: "", placeholder: "如：-" },
      {
        name: "validator",
        label: "自定义验证",
        type: "code",
        defaultValue: "",
        tips: "编写 JS 函数，对每位输入字符进行校验，返回 true 表示允许输入",
        codeTitle: "自定义验证函数",
        codeSignature:
          "function(char, index) {\n  // char: 当前输入的字符\n  // index: 当前输入位置（从 0 开始）\n  // 返回: boolean\n  return true;\n}",
        codeParams: [
          { name: "char", type: "string", description: "当前输入的字符" },
          { name: "index", type: "number", description: "当前输入位置（从 0 开始）" }
        ],
        codeExample:
          "// 示例：只允许输入数字 0-5\nif (parseInt(char) > 5) return false;\nreturn true;\n\n// 示例：第一位不能为 0\nif (index === 0 && char === '0') return false;\nreturn true;",
        codeReturnDesc: "返回 true 允许输入，返回 false 拒绝输入"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "输入值改变时触发",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      },
      {
        name: "complete",
        label: "输入完成",
        description: "所有位输入完成时触发",
        params: [{ name: "value", type: "string", description: "完整输入值" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使密码输入框获取焦点" },
      { name: "blur", label: "失去焦点", description: "使密码输入框失去焦点" }
    ]
  },
  // 树形选择器
  {
    type: "treeSelect",
    label: "树形选择器",
    groupName: "表单组件",
    icon: "mdi:file-tree",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "treeSelect",
      label: "树形选择器",
      field: "treeSelect",
      icon: "mdi:file-tree",
      input: true,
      props: {
        ...commonPropDefaults("树形选择器"),
        optionsDataSource: "static",
        data: [
          {
            value: "1",
            label: "一级 1",
            children: [
              { value: "1-1", label: "二级 1-1", children: [{ value: "1-1-1", label: "三级 1-1-1" }] },
              { value: "1-2", label: "二级 1-2" }
            ]
          },
          {
            value: "2",
            label: "一级 2",
            children: [
              { value: "2-1", label: "二级 2-1" },
              { value: "2-2", label: "二级 2-2" }
            ]
          },
          {
            value: "3",
            label: "一级 3",
            children: [
              { value: "3-1", label: "二级 3-1" },
              { value: "3-2", label: "二级 3-2" }
            ]
          }
        ],
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        placeholder: "请选择",
        multiple: false,
        checkStrictly: false,
        showCheckbox: false,
        filterable: false,
        disabled: false,
        renderAfterExpand: true,
        defaultExpandAll: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("树形选择器"),
      ...optionsDataSourceConfigs(
        "data",
        "树形数据",
        [
          {
            value: "1",
            label: "一级 1",
            children: [
              { value: "1-1", label: "二级 1-1", children: [{ value: "1-1-1", label: "三级 1-1-1" }] },
              { value: "1-2", label: "二级 1-2" }
            ]
          },
          {
            value: "2",
            label: "一级 2",
            children: [
              { value: "2-1", label: "二级 2-1" },
              { value: "2-2", label: "二级 2-2" }
            ]
          },
          {
            value: "3",
            label: "一级 3",
            children: [
              { value: "3-1", label: "二级 3-1" },
              { value: "3-2", label: "二级 3-2" }
            ]
          }
        ],
        "树形数据格式: [{label, value, children?}]",
        undefined,
        "tree",
        { format: "TREE", loadModes: ["FULL", "LAZY"] }
      ),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择" },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", platform: ["mobile"], tips: "留空使用组件标签" },
      { name: "multiple", label: "多选", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "checkStrictly", label: "父子不关联", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "showCheckbox", label: "显示复选框", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "filterable", label: "可搜索", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "renderAfterExpand", label: "展开后渲染", type: "switch", defaultValue: true, platform: ["pc"] },
      { name: "defaultExpandAll", label: "默认展开全部", type: "switch", defaultValue: false, platform: ["pc"] }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "选中值改变时触发",
        params: [{ name: "value", type: "any", description: "当前选中值" }]
      },
      {
        name: "visible-change",
        label: "下拉显示/隐藏",
        description: "下拉框出现/隐藏时触发",
        params: [{ name: "visible", type: "boolean", description: "是否显示" }]
      },
      { name: "clear", label: "清空", description: "点击清空按钮时触发", params: [] }
    ]
  },
  // 按钮
  {
    type: "button",
    label: "按钮",
    groupName: "表单组件",
    icon: "ep:pointer",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "button",
      label: "按钮",
      field: undefined,
      icon: "ep:pointer",
      input: false,
      props: {
        text: "按钮",
        type: "primary",
        size: "default",
        plain: false,
        round: false,
        circle: false,
        link: false,
        icon: "",
        disabled: false
      }
    },
    propConfigs: [
      { name: "text", label: "按钮文字", type: "input", defaultValue: "按钮" },
      {
        name: "type",
        label: "按钮类型",
        type: "select",
        defaultValue: "primary",
        options: [
          { label: "主要", value: "primary" },
          { label: "成功", value: "success" },
          { label: "警告", value: "warning" },
          { label: "危险", value: "danger" },
          { label: "信息", value: "info", platform: ["pc"] }
        ]
      },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      { name: "plain", label: "朴素", type: "switch", defaultValue: false },
      { name: "round", label: "圆角", type: "switch", defaultValue: false },
      { name: "circle", label: "圆形", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "link", label: "链接", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "icon", label: "图标", type: "icon", platform: ["pc"] },
      { name: "iconSize", label: "图标大小", type: "number", min: 12, max: 48, placeholder: "默认自动", platform: ["pc"] },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击",
        description: "按钮被点击时触发",
        params: [{ name: "event", type: "MouseEvent", description: "鼠标事件对象" }]
      }
    ]
  },
  // 手写签名
  {
    type: "signature",
    label: "手写签名",
    groupName: "表单组件",
    icon: "mdi:draw",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "signature",
      label: "手写签名",
      field: "signature",
      icon: "mdi:draw",
      input: true,
      props: {
        ...commonPropDefaults("手写签名"),
        width: "100%",
        height: "200px",
        lineWidth: 2,
        lineColor: "#000000",
        placeholder: "请在此签名",
        disabled: false
      },
      children: []
    },
    propConfigs: [
      ...commonPropConfigs("手写签名"),
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "200px" },
      { name: "lineWidth", label: "线条粗细", type: "number", defaultValue: 2 },
      { name: "lineColor", label: "线条颜色", type: "color", defaultValue: "#000000" },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请在此签名" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "beginStroke", label: "开始签名", params: [] },
      { name: "endStroke", label: "签名结束", params: [{ name: "dataUrl", type: "string", description: "签名图片的 Data URL" }] },
      { name: "clear", label: "清除签名", params: [] }
    ]
  },
  // 穿梭框
  {
    type: "transfer",
    label: "穿梭框",
    groupName: "表单组件",
    icon: "ep:sort",
    isContainer: false,
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "transfer",
      label: "穿梭框",
      field: "transfer",
      icon: "ep:sort",
      input: true,
      props: {
        ...commonPropDefaults("穿梭框"),
        defaultValue: [],
        optionsDataSource: "static",
        optionsApiId: "",
        optionsDataField: "",
        queryPlanId: "",
        queryPlanModelId: "",
        data: [
          { key: 1, label: "选项1" },
          { key: 2, label: "选项2" },
          { key: 3, label: "选项3" },
          { key: 4, label: "选项4" }
        ],
        leftTitle: "列表1",
        rightTitle: "列表2",
        filterable: false,
        disabled: false
      },
      children: []
    },
    propConfigs: [
      ...commonPropConfigs("穿梭框"),
      ...optionsDataSourceConfigs("data", "选项数据", "", undefined, 'JSON数组，如 [{"key":1,"label":"选项1"}]', "flat", { format: "FLAT", loadModes: ["FULL"] }),
      {
        name: "leftTitle",
        label: "左侧标题",
        type: "input",
        defaultValue: "列表1"
      },
      {
        name: "rightTitle",
        label: "右侧标题",
        type: "input",
        defaultValue: "列表2"
      },
      { name: "filterable", label: "可搜索", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "change", label: "值改变", params: [{ name: "value", type: "array", description: "当前选中值数组" }] },
      {
        name: "left-check-change",
        label: "左侧选中变化",
        params: [{ name: "value", type: "array", description: "左侧列表选中项数组" }]
      },
      {
        name: "right-check-change",
        label: "右侧选中变化",
        params: [{ name: "value", type: "array", description: "右侧列表选中项数组" }]
      }
    ],
    methods: [{ name: "clearQuery", label: "清空搜索", description: "清空穿梭框的搜索内容" }]
  },
  // 富文本编辑器
  {
    type: "richText",
    label: "富文本",
    groupName: "表单组件",
    icon: "mdi:format-text",
    isContainer: false,
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "richText",
      label: "富文本",
      field: "richText",
      icon: "mdi:format-text",
      input: true,
      props: {
        ...commonPropDefaults("富文本"),
        height: "400px",
        placeholder: "请输入内容",
        disabled: false
      },
      children: []
    },
    propConfigs: [
      ...commonPropConfigs("富文本"),
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请输入内容" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "change", label: "内容改变", params: [{ name: "html", type: "string", description: "编辑器HTML内容" }] },
      { name: "focus", label: "获得焦点", params: [] },
      { name: "blur", label: "失去焦点", params: [] }
    ]
  },
  // 动态行
  {
    type: "dynamicRows",
    label: "动态行",
    groupName: "表单组件",
    icon: "ep:document-add",
    isContainer: false,
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "dynamicRows",
      label: "动态行",
      field: "dynamicRows",
      icon: "ep:document-add",
      input: true,
      children: [],
      props: {
        ...commonPropDefaults("动态行"),
        showLabel: false,
        columns: [{ label: "列1", field: "col1" }],
        showToolbar: true,
        showAddButton: true,
        showDeleteButton: true,
        showCopyButton: true,
        toolbarButtons: [],
        showIndex: true,
        showOperationColumn: false,
        showSelectionColumn: true,
        operationColumnWidth: "150",
        operationColumnFixed: true,
        maxRows: 0,
        size: "default",
        disabled: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("动态行").filter(c => c.name !== "showLabel"),
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: false },
      {
        name: "columns",
        label: "列配置",
        type: "column-config",
        defaultValue: [{ label: "列1", field: "col1", width: "", align: "center" }],
        validate: requireNonEmpty("请配置列"),
        tips: "每列定义: 列标题、字段名、列宽(可选)、对齐方式。\n\n拖入组件到每列的可拖拽区域，组件类型由拖入的组件决定。"
      },
      { name: "showToolbar", label: "显示工具栏", type: "switch", defaultValue: true },
      {
        name: "showAddButton",
        label: "显示新增按钮",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.showToolbar !== false
      },
      {
        name: "showDeleteButton",
        label: "显示删除按钮",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.showToolbar !== false
      },
      {
        name: "showCopyButton",
        label: "显示复制按钮",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.showToolbar !== false
      },
      {
        name: "toolbarButtons",
        label: "自定义工具栏按钮",
        type: "toolbar-buttons",
        defaultValue: [],
        show: (props: Record<string, any>) => props.showToolbar !== false,
        tips: "自定义工具栏按钮：设置图标和点击逻辑。\n\n点击按钮时传入参数与删除、复制按钮相同：\nselectedRows、selectedRowIndexes、rows"
      },
      { name: "showIndex", label: "显示序号", type: "switch", defaultValue: true },
      { name: "showOperationColumn", label: "启用操作列", type: "switch", defaultValue: false },
      {
        name: "operationColumnWidth",
        label: "操作列宽度",
        type: "input",
        defaultValue: "150",
        show: (props: Record<string, any>) => props.showOperationColumn === true
      },
      {
        name: "operationColumnFixed",
        label: "操作列固定",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.showOperationColumn === true
      },
      {
        name: "operationColumnAlign",
        label: "操作列对齐",
        type: "select",
        defaultValue: "center",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        show: (props: Record<string, any>) => props.showOperationColumn === true
      },
      { name: "showSelectionColumn", label: "启用多选列", type: "switch", defaultValue: true },
      { name: "maxRows", label: "最大行数", type: "number", defaultValue: 0, min: 0 },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    methods: [
      { name: "getValue", label: "获取值", description: "获取所有行数据", returns: "行数据数组" },
      { name: "setValue", label: "设置值", params: [{ name: "data", type: "Array", description: "行数据数组" }] },
      {
        name: "addRow",
        label: "新增行",
        params: [
          { name: "rowData", type: "Object", description: "行数据", optional: true },
          { name: "rowIndex", type: "number", description: "插入位置：不传加末尾，≤0 加开头，否则插入指定位置", optional: true }
        ]
      },
      { name: "removeRow", label: "删除行", params: [{ name: "index", type: "number", description: "行索引" }] },
      { name: "validate", label: "校验", description: "校验所有行数据", returns: "{ valid, message }" },
      {
        name: "setCellDisabled",
        label: "设置单元格禁用",
        params: [
          { name: "rowIndex", type: "number", description: "行索引（从 0 开始）" },
          { name: "fieldOrId", type: "string", description: "列字段名或组件 ID" },
          { name: "disabled", type: "boolean", description: "true 禁用 / false 启用" }
        ]
      },
      {
        name: "setCellReadonly",
        label: "设置单元格只读",
        params: [
          { name: "rowIndex", type: "number", description: "行索引（从 0 开始）" },
          { name: "fieldOrId", type: "string", description: "列字段名或组件 ID" },
          { name: "readonly", type: "boolean", description: "true 只读 / false 可编辑" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "数据变更",
        description: "行内数据、新增/删除/复制行、排序、整体赋值等任何数据变化时触发；change 事件内修改数据不会再次触发",
        params: [
          { name: "rows", type: "Array", description: "当前所有行数据" },
          { name: "row", type: "Object", description: "变更的行数据；整组操作（新增/删除/整体赋值等）时为 null" },
          { name: "field", type: "String", description: "变更的字段名；非单元格变化（新增/删除/排序等）时为 null" },
          { name: "rowIndex", type: "number", description: "变更的行索引（从 0 开始）；无法定位单行时为 null" }
        ]
      },
      {
        name: "selectionChange",
        label: "选择项变更",
        params: [
          { name: "selectedRows", type: "Array", description: "当前选中的行数据" },
          { name: "selectedRowIndexes", type: "Array<number>", description: "当前选中行的索引数组" },
          { name: "rows", type: "Array", description: "当前所有行数据" }
        ],
        description: "勾选或取消勾选某行时触发"
      },
      {
        name: "add",
        label: "新增行",
        params: [{ name: "row", type: "Object", description: "新增的行数据（响应式，可修改默认值）" }]
      },
      {
        name: "remove",
        label: "删除行",
        params: [
          { name: "row", type: "Object", description: "被删除的行数据" },
          { name: "index", type: "number", description: "行索引" }
        ]
      },
      {
        name: "addClick",
        label: "新增按钮点击",
        params: [{ name: "rows", type: "Array", description: "当前所有行数据" }],
        description: "配置后将覆盖默认的新增行行为，需自行调用 api.callMethod('组件ID', 'addRow') 新增行"
      },
      {
        name: "deleteClick",
        label: "删除按钮点击",
        params: [
          { name: "selectedRows", type: "Array", description: "当前选中的行数据" },
          { name: "selectedRowIndexes", type: "Array<number>", description: "当前选中行的索引数组" },
          { name: "rows", type: "Array", description: "当前所有行数据" }
        ],
        description: "配置后将覆盖默认的批量删除行为，需自行调用 api.callMethod('组件ID', 'removeRow', index) 删除行"
      },
      {
        name: "copyClick",
        label: "复制按钮点击",
        params: [
          { name: "selectedRows", type: "Array", description: "当前选中的行数据" },
          { name: "selectedRowIndexes", type: "Array<number>", description: "当前选中行的索引数组" },
          { name: "rows", type: "Array", description: "当前所有行数据" }
        ],
        description: "配置后将覆盖默认的复制选中行行为"
      },
      {
        name: "customValidate",
        label: "自定义校验",
        params: [{ name: "rows", type: "Array", description: "当前所有行数据" }],
        description: "validate() 时触发，返回错误信息字符串或空字符串"
      }
    ]
  },
  // 通用选择器
  {
    type: "remoteSelect",
    label: "通用选择器",
    groupName: "表单组件",
    icon: "ep:search",
    isContainer: true,
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "remoteSelect",
      label: "通用选择器",
      field: "remoteSelect",
      icon: "ep:search",
      input: true,
      children: [],
      props: {
        ...commonPropDefaults("通用选择器"),
        placeholder: "请输入关键字搜索",
        disabled: false,
        multiple: false,
        valueField: "id",
        labelField: "name",
        searchApiId: "",
        searchDataField: "",
        searchDebounce: 300,
        minSearchChars: 1,
        dialogTitle: "选择",
        dialogWidth: "50%",
        showFooterButtons: true,
        confirmText: "确认",
        cancelText: "取消",
        dialogValueCode: "",
        canvasCollapsed: false
      }
    },
    propConfigs: [
      ...commonPropConfigs("通用选择器"),
      {
        name: "canvasCollapsed",
        label: "收起对话框区域",
        type: "switch",
        defaultValue: false,
        tips: "开启后在画布中隐藏对话框内容区域，使组件更紧凑。需要编辑对话框内容时关闭此选项。"
      },
      { name: "placeholder", label: "占位提示", type: "input", defaultValue: "请输入关键字搜索" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "multiple", label: "多选", type: "switch", defaultValue: false },
      { name: "valueField", label: "值字段", type: "input", defaultValue: "id", tips: "下拉选项数据中作为值的字段名" },
      {
        name: "labelField",
        label: "标签字段",
        type: "input",
        defaultValue: "name",
        tips: "下拉选项数据中作为显示文本的字段名"
      },
      {
        name: "searchApiId",
        label: "搜索接口",
        type: "api-select",
        defaultValue: "",
        validate: validateRemoteSelectSource,
        tips: "输入关键字后调用的远程搜索接口，搜索关键字通过 params.keyword 传入"
      },
      {
        name: "searchDataField",
        label: "搜索数据字段",
        type: "data-field",
        defaultValue: "",
        placeholder: "如：data.list",
        tips: "从搜索接口响应中提取结果列表的字段路径，留空则使用完整响应数据",
        dataFieldApiIdProp: "searchApiId"
      },
      {
        name: "queryPlanId",
        label: "查询方案",
        type: "biz-query-plan-select",
        queryPlanScene: "LOOKUP",
        validate: validateRemoteSelectSource,
        tips: "绑定「选择器」场景查询方案后改走 /bizData/lookup：关键字必填、按页加载（不再全量拉取）；配置后上方搜索接口不再生效"
      },
      { name: "searchDebounce", label: "搜索防抖(ms)", type: "number", defaultValue: 300, min: 0 },
      { name: "minSearchChars", label: "最少搜索字符", type: "number", defaultValue: 1, min: 0 },
      { name: "dialogTitle", label: "对话框标题", type: "input", defaultValue: "选择" },
      { name: "dialogWidth", label: "对话框宽度", type: "input", defaultValue: "50%" },
      { name: "showFooterButtons", label: "显示底部按钮", type: "switch", defaultValue: true },
      {
        name: "confirmText",
        label: "确认按钮文字",
        type: "input",
        defaultValue: "确认",
        show: (props: Record<string, any>) => !!props.showFooterButtons
      },
      {
        name: "cancelText",
        label: "取消按钮文字",
        type: "input",
        defaultValue: "取消",
        show: (props: Record<string, any>) => !!props.showFooterButtons
      },
      {
        name: "dialogValueCode",
        label: "对话框取值代码",
        type: "code",
        defaultValue: "",
        tips: "确认时执行的取值代码，直接写函数体，通过 return 返回选中的值。\napi 对象已自动注入，可直接使用。",
        codeTitle: "对话框取值代码",
        codeSignature:
          "// 直接写函数体，无需定义 function\n// api 对象已自动注入，可直接使用\n// 通过 return 返回选中后写入表单的值\n\nreturn api.getValue('组件ID');",
        codeParams: [
          {
            name: "api",
            type: "ComponentAPI",
            description:
              "组件操作对象（已自动注入，直接使用），可用方法：api.getValue(id) 获取组件值、api.getProp(id, prop) 获取属性、api.callMethod(id, method) 调用组件方法等"
          }
        ],
        codeExample:
          "// 示例1：从对话框内的表格组件获取选中行数据\nreturn api.getValue('表格组件ID');\n\n// 示例2：从对话框内的输入框获取值\nreturn api.getValue('输入框组件ID');\n\n// 示例3：组合多个组件的值\nconst name = api.getValue('姓名输入框ID');\nconst code = api.getValue('编码输入框ID');\nreturn { name, code };\n\n// 示例4：调用组件方法获取选中行\nreturn api.callMethod('表格组件ID', 'getSelectionRows');",
        codeReturnDesc:
          "通过 return 返回确认选择后要写入表单的值。单选场景返回单个值（如 ID 字符串），多选场景返回数组，也可返回对象。不写 return 或返回 undefined 则不更新值。",
        codeEnableApiCompletion: true,
        codeEnableComponentTree: true
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值改变",
        description: "选中值改变时触发（下拉选择或对话框确认）",
        params: [{ name: "value", type: "any", description: "当前选中值" }]
      },
      {
        name: "search",
        label: "搜索",
        description: "远程搜索触发时",
        params: [{ name: "keyword", type: "string", description: "搜索关键字" }]
      },
      {
        name: "dialogOpen",
        label: "对话框打开",
        description: "对话框打开时触发",
        params: []
      },
      {
        name: "dialogConfirm",
        label: "对话框确认",
        description: "对话框确认选择时触发（在 change 之前）",
        params: [{ name: "value", type: "any", description: "确认的值" }]
      }
    ],
    methods: [
      { name: "open", label: "打开对话框", description: "打开选择对话框" },
      { name: "close", label: "关闭对话框", description: "关闭选择对话框" },
      {
        name: "confirm",
        label: "确认选择",
        description: "确认选择并关闭对话框。传入值则直接设置；不传则执行取值代码",
        params: [{ name: "value", type: "any", description: "要设置的值（可选）", optional: true }]
      },
      { name: "clear", label: "清空", description: "清空选中值" }
    ]
  },
  // 代码块（Prism 多语言高亮，绑定模型字段，双端）
  {
    type: "codeBlock",
    label: "代码块",
    groupName: "表单组件",
    icon: "ep:document",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "codeBlock",
      label: "代码块",
      field: "codeBlock",
      icon: "ep:document",
      input: true,
      props: {
        ...commonPropDefaults("代码块"),
        placeholder: "请输入代码",
        language: "sql",
        wrap: true,
        maxHeight: "40vh",
        fontSize: 14,
        copyable: true,
        disabled: false
      },
      children: []
    },
    propConfigs: [
      ...commonPropConfigs("代码块"),
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请输入代码" },
      {
        name: "language",
        label: "高亮语言",
        type: "select",
        defaultValue: "sql",
        options: CODE_BLOCK_LANGUAGES.map(language => ({ label: language.label, value: language.id })),
        tips: "只影响语法高亮，不影响存储值；未识别的语言回退纯文本"
      },
      { name: "wrap", label: "自动折行", type: "switch", defaultValue: true, tips: "关闭后长行横向滚动" },
      {
        name: "maxHeight",
        label: "最大高度",
        type: "input",
        defaultValue: "40vh",
        placeholder: "如 40vh / 320px / none",
        tips: "超出后容器内部滚动；none 表示不限高"
      },
      {
        name: "fontSize",
        label: "字号",
        type: "number",
        defaultValue: 14,
        min: 12,
        max: 24,
        step: 1,
        tips: "移动端编辑态建议 ≥16px（iOS 聚焦不缩放）"
      },
      { name: "copyable", label: "复制按钮", type: "switch", defaultValue: true },
      {
        name: "disabled",
        label: "禁用",
        type: "switch",
        defaultValue: false,
        tips: "置灰且不可编辑/不可复制；运行时 api.setDisabled 可动态覆盖"
      }
    ],
    eventConfigs: [
      {
        name: "input",
        label: "输入",
        description: "输入时实时触发",
        params: [{ name: "value", type: "string", description: "当前代码文本" }]
      },
      {
        name: "change",
        label: "值改变",
        description: "代码块失去焦点时触发",
        params: [{ name: "value", type: "string", description: "当前代码文本" }]
      },
      {
        name: "focus",
        label: "获得焦点",
        description: "获得焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      },
      {
        name: "blur",
        label: "失去焦点",
        description: "失去焦点时触发",
        params: [{ name: "event", type: "FocusEvent", description: "焦点事件对象" }]
      }
    ],
    methods: [
      { name: "focus", label: "获取焦点", description: "使代码块编辑器获取焦点" },
      { name: "blur", label: "失去焦点", description: "使代码块编辑器失去焦点" },
      { name: "select", label: "选中文字", description: "选中编辑器中的全部文字" },
      { name: "clear", label: "清空", description: "清空代码块的值" }
    ]
  }
];
