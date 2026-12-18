/**
 * 在线组件可用组件清单
 * <p>模板中能直接使用的组件来自三处全局注册：PC 端 Element Plus、双端 Vant、PC 端框架组件
 * （src/components 下除 designer 外按文件名注册）。本清单是补全与「可用组件」抽屉的唯一数据源。</p>
 * <p>口径：全列并标注用途；<b>不收录 EP 图标集与通用 Icon/SvgIcon</b>，图标推荐统一用
 * {@code <IconValue icon="ep:xxx" :size="16" />}（双端可用），也可用组件自身的 icon 属性。</p>
 */

import * as ElementPlusIcons from "@element-plus/icons-vue";
import type { App } from "vue";
import type { PlatformType } from "../types";

/** 组件来源 */
export type CatalogSource = "element-plus" | "vant" | "framework";

/** 用途：推荐直接用 / 可用但需注意 / 不建议作为标签使用 */
export type CatalogUsage = "recommended" | "supported" | "avoid";

/** 清单条目 */
export interface CatalogItem {
  /** 模板写法（EP 为 PascalCase，Vant 为 kebab，框架为注册名） */
  name: string;
  /** kebab 写法（EP / 框架需要，Vant 与 name 相同） */
  kebab?: string;
  /** 显示名 */
  title: string;
  /** 来源 */
  source: CatalogSource;
  /** 分类（抽屉按 source × category 分组） */
  category: string;
  /** 适用平台 */
  platforms: PlatformType[];
  /** 用途 */
  usage: CatalogUsage;
  /** 注意事项（avoid 必填） */
  note?: string;
  /** 插入片段（支持 $0 光标占位） */
  snippet: string;
  /** 精选属性（用于标签内补全） */
  props?: string[];
}

// ---------------------------------------------------------------------------
// Element Plus
// ---------------------------------------------------------------------------

/** Element Plus 实际导出的组件名（来自 element-plus/es/components/index.mjs） */
const EP_NAMES = [
  "ElAffix",
  "ElAlert",
  "ElAnchor",
  "ElAnchorLink",
  "ElAside",
  "ElAutoResizer",
  "ElAutocomplete",
  "ElAvatar",
  "ElAvatarGroup",
  "ElBacktop",
  "ElBadge",
  "ElBreadcrumb",
  "ElBreadcrumbItem",
  "ElButton",
  "ElButtonGroup",
  "ElCalendar",
  "ElCard",
  "ElCarousel",
  "ElCarouselItem",
  "ElCascader",
  "ElCascaderPanel",
  "ElCheckTag",
  "ElCheckbox",
  "ElCheckboxButton",
  "ElCheckboxGroup",
  "ElCol",
  "ElCollapse",
  "ElCollapseItem",
  "ElCollapseTransition",
  "ElColorPicker",
  "ElColorPickerPanel",
  "ElConfigProvider",
  "ElContainer",
  "ElCountdown",
  "ElDatePicker",
  "ElDatePickerPanel",
  "ElDescriptions",
  "ElDescriptionsItem",
  "ElDialog",
  "ElDivider",
  "ElDrawer",
  "ElDropdown",
  "ElDropdownItem",
  "ElDropdownMenu",
  "ElEmpty",
  "ElFooter",
  "ElForm",
  "ElFormItem",
  "ElHeader",
  "ElImage",
  "ElImageViewer",
  "ElInfiniteScroll",
  "ElInput",
  "ElInputNumber",
  "ElInputOtp",
  "ElInputTag",
  "ElLink",
  "ElLoading",
  "ElMain",
  "ElMention",
  "ElMenu",
  "ElMenuItem",
  "ElMenuItemGroup",
  "ElMessage",
  "ElMessageBox",
  "ElNotification",
  "ElOption",
  "ElOptionGroup",
  "ElOverlay",
  "ElPageHeader",
  "ElPagination",
  "ElPopconfirm",
  "ElPopover",
  "ElPopoverDirective",
  "ElPopper",
  "ElProgress",
  "ElRadio",
  "ElRadioButton",
  "ElRadioGroup",
  "ElRate",
  "ElResult",
  "ElRow",
  "ElScrollbar",
  "ElSegmented",
  "ElSelect",
  "ElSelectV2",
  "ElSkeleton",
  "ElSkeletonItem",
  "ElSlider",
  "ElSpace",
  "ElSplitter",
  "ElSplitterPanel",
  "ElStatistic",
  "ElStep",
  "ElSteps",
  "ElSubMenu",
  "ElSwitch",
  "ElTabPane",
  "ElTable",
  "ElTableColumn",
  "ElTableV2",
  "ElTabs",
  "ElTag",
  "ElText",
  "ElTimePicker",
  "ElTimeSelect",
  "ElTimeline",
  "ElTimelineItem",
  "ElTooltip",
  "ElTour",
  "ElTourStep",
  "ElTransfer",
  "ElTree",
  "ElTreeSelect",
  "ElTreeV2",
  "ElUpload",
  "ElWatermark"
];

/** EP 中文词表（组合名按词拼接） */
const EP_WORDS: Record<string, string> = {
  Affix: "固钉",
  Alert: "提示",
  Anchor: "锚点",
  Aside: "侧栏",
  Auto: "自动",
  Autocomplete: "自动补全",
  Avatar: "头像",
  Backtop: "回到顶部",
  Badge: "徽标",
  Breadcrumb: "面包屑",
  Button: "按钮",
  Calendar: "日历",
  Card: "卡片",
  Carousel: "走马灯",
  Cascader: "级联选择",
  Check: "可选",
  Checkbox: "多选框",
  Col: "列",
  Collapse: "折叠面板",
  Color: "颜色",
  Config: "配置",
  Container: "容器",
  Countdown: "倒计时",
  Date: "日期",
  Descriptions: "描述列表",
  Dialog: "对话框",
  Divider: "分割线",
  Drawer: "抽屉",
  Dropdown: "下拉菜单",
  Empty: "空状态",
  Footer: "底栏",
  Form: "表单",
  Group: "组",
  Header: "顶栏",
  Image: "图片",
  Infinite: "无限",
  Input: "输入框",
  Item: "项",
  Layout: "",
  Link: "链接",
  Loading: "加载",
  Main: "主区",
  Mention: "提及",
  Menu: "菜单",
  Message: "消息提示",
  MessageBox: "消息框",
  Notification: "通知",
  Number: "数字",
  Option: "选项",
  Otp: "验证码",
  Overlay: "遮罩",
  Page: "页",
  Pagination: "分页",
  Panel: "面板",
  Popconfirm: "气泡确认",
  Popover: "弹出框",
  Popper: "弹出层",
  Progress: "进度条",
  Provider: "提供者",
  Radio: "单选框",
  Rate: "评分",
  Result: "结果",
  Row: "行",
  Scrollbar: "滚动条",
  Segmented: "分段控制器",
  Select: "下拉选择",
  Skeleton: "骨架屏",
  Slider: "滑块",
  Space: "间距",
  Splitter: "分隔面板",
  Statistic: "统计数值",
  Step: "步骤",
  Steps: "步骤条",
  Sub: "",
  SubMenu: "子菜单",
  Switch: "开关",
  Tab: "标签页",
  TabPane: "标签页项",
  Table: "表格",
  Tabs: "标签页",
  Tag: "标签",
  Text: "文本",
  Time: "时间",
  Timeline: "时间线",
  Tooltip: "文字提示",
  Tour: "漫游式引导",
  Transfer: "穿梭框",
  Transition: "过渡",
  Tree: "树",
  Upload: "上传",
  V2: "V2",
  Viewer: "预览",
  Watermark: "水印"
};

/** EP 内部组件/指令式用法（不建议作为标签） */
const EP_AVOID: Record<string, string> = {
  ElInfiniteScroll: "指令式用法（v-infinite-scroll），不能作为标签使用",
  ElPopoverDirective: "指令式用法（v-popover），不能作为标签使用",
  ElLoading: "通常以 v-loading 指令或 ElLoading.service() 使用",
  ElMessage: "通常通过 ElMessage() 函数调用",
  ElMessageBox: "通常通过 ElMessageBox.confirm/alert 函数调用",
  ElNotification: "通常通过 ElNotification() 函数调用",
  ElOverlay: "Element Plus 内部组件，不建议在业务模板中直接使用",
  ElPopper: "Element Plus 内部组件，不建议在业务模板中直接使用",
  ElAutoResizer: "TableV2 内部组件，不建议单独使用",
  ElCollapseTransition: "内部过渡组件，不建议单独使用",
  ElColorPickerPanel: "ColorPicker 内部面板，通常由 ElColorPicker 使用",
  ElDatePickerPanel: "DatePicker 内部面板，通常由 ElDatePicker 使用"
};

/** 需要嵌套在父组件内使用 */
const EP_NESTED: Record<string, string> = {
  ElAnchorLink: "需嵌套在 ElAnchor 内使用",
  ElBreadcrumbItem: "需嵌套在 ElBreadcrumb 内使用",
  ElButtonGroup: "需嵌套在 ElButton 之间使用",
  ElCarouselItem: "需嵌套在 ElCarousel 内使用",
  ElCheckboxButton: "需嵌套在 ElCheckboxGroup 内使用",
  ElCollapseItem: "需嵌套在 ElCollapse 内使用",
  ElDescriptionsItem: "需嵌套在 ElDescriptions 内使用",
  ElDropdownItem: "需嵌套在 ElDropdownMenu 内使用",
  ElDropdownMenu: "需嵌套在 ElDropdown 内使用",
  ElFormItem: "需嵌套在 ElForm 内使用",
  ElMenuItem: "需嵌套在 ElMenu 内使用",
  ElMenuItemGroup: "需嵌套在 ElMenu 内使用",
  ElOption: "需嵌套在 ElSelect / ElSelectV2 内使用",
  ElOptionGroup: "需嵌套在 ElSelect 内使用",
  ElRadioButton: "需嵌套在 ElRadioGroup 内使用",
  ElSkeletonItem: "需嵌套在 ElSkeleton 内使用",
  ElSplitterPanel: "需嵌套在 ElSplitter 内使用",
  ElStep: "需嵌套在 ElSteps 内使用",
  ElSubMenu: "需嵌套在 ElMenu 内使用",
  ElTabPane: "需嵌套在 ElTabs 内使用",
  ElTableColumn: "需嵌套在 ElTable 内使用",
  ElTimelineItem: "需嵌套在 ElTimeline 内使用",
  ElTourStep: "需嵌套在 ElTour 内使用"
};

/** EP 高频组件精选属性（用于标签内补全） */
const EP_PROPS: Record<string, string[]> = {
  ElButton: ["type", "size", "disabled", "loading", "plain", "round", "circle", "icon"],
  ElInput: ["modelValue", "type", "placeholder", "disabled", "readonly", "clearable", "maxlength", "show-password"],
  ElInputNumber: ["modelValue", "min", "max", "step", "precision", "disabled", "controls"],
  ElSelect: ["modelValue", "placeholder", "disabled", "clearable", "multiple", "filterable", "collapse-tags"],
  ElOption: ["value", "label", "disabled"],
  ElCheckbox: ["modelValue", "label", "disabled", "indeterminate"],
  ElRadio: ["modelValue", "label", "disabled"],
  ElSwitch: ["modelValue", "disabled", "active-text", "inactive-text", "active-value", "inactive-value"],
  ElDatePicker: ["modelValue", "type", "placeholder", "disabled", "value-format", "format", "clearable"],
  ElTable: ["data", "border", "stripe", "height", "size", "row-key", "highlight-current-row"],
  ElTableColumn: ["prop", "label", "width", "min-width", "fixed", "sortable", "align", "formatter"],
  ElForm: ["model", "rules", "label-width", "label-position", "size", "disabled"],
  ElFormItem: ["label", "prop", "required", "rules", "label-width"],
  ElRow: ["gutter", "justify", "align"],
  ElCol: ["span", "offset", "push", "pull", "xs", "sm", "md", "lg", "xl"],
  ElTabs: ["modelValue", "type", "tab-position", "stretch"],
  ElTabPane: ["label", "name", "disabled", "closable", "lazy"],
  ElDialog: ["modelValue", "title", "width", "top", "modal", "append-to-body", "destroy-on-close"],
  ElDrawer: ["modelValue", "title", "size", "direction", "with-header", "destroy-on-close"],
  ElTag: ["type", "size", "effect", "closable", "round"],
  ElTooltip: ["content", "placement", "effect", "trigger", "disabled"],
  ElPopover: ["content", "title", "placement", "trigger", "width"],
  ElPagination: ["current-page", "page-size", "total", "layout", "page-sizes", "background"],
  ElTree: ["data", "props", "node-key", "default-expand-all", "show-checkbox", "filter-node-method"],
  ElTreeSelect: ["data", "modelValue", "props", "node-key", "check-strictly", "multiple"],
  ElUpload: ["action", "file-list", "auto-upload", "limit", "accept", "multiple"],
  ElCascader: ["modelValue", "options", "props", "clearable", "filterable", "disabled"],
  ElSlider: ["modelValue", "min", "max", "step", "disabled", "show-input", "range"]
};

function toKebab(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/** 由 EP 组件名生成中文标题：优先整名映射，其次逐词拼接 */
function epTitle(name: string): string {
  const raw = name.replace(/^El/, "");
  const whole: Record<string, string> = {
    Backtop: "回到顶部",
    CheckTag: "可选择标签",
    Countdown: "倒计时",
    ImageViewer: "图片预览",
    SkeletonItem: "骨架屏项",
    Collection: "集合"
  };
  if (whole[raw]) return whole[raw];
  const parts = raw.match(/[A-Z][a-z0-9]*/g) ?? [raw];
  const title = parts.map(part => EP_WORDS[part] ?? part).join("");
  return title || raw;
}

/** EP 分类：按名称特征归组 */
function epCategory(name: string): string {
  const raw = name.replace(/^El/, "");
  if (/^(Button|Link|Text|Divider|Space|Affix|Backtop|Scrollbar|Splitter|SplitterPanel|Segmented|ConfigProvider|Watermark|Avatar|AvatarGroup)$/.test(raw)) {
    return "基础";
  }
  if (/^(Row|Col|Container|Header|Aside|Main|Footer)$/.test(raw)) return "布局";
  if (
    /(Form|FormItem|Input|InputNumber|InputOtp|InputTag|Autocomplete|Select|SelectV2|Option|OptionGroup|Checkbox|Radio|Switch|Slider|Rate|ColorPicker|DatePicker|TimePicker|TimeSelect|Cascader|Upload|Transfer|Mention|TreeSelect|Segmented)/.test(
      raw
    )
  ) {
    return "表单";
  }
  if (/(Alert|Dialog|Drawer|Message|Notification|Popconfirm|Popover|Loading|Tour)/.test(raw)) return "反馈";
  if (/(Anchor|Breadcrumb|Dropdown|Menu|PageHeader|Steps|Step|Tabs|TabPane)/.test(raw)) return "导航";
  if (/(Table|Tree|Pagination|Tag|Badge|Card|Carousel|Collapse|Descriptions|Empty|Image|Progress|Result|Skeleton|Statistic|Timeline|Calendar|Countdown|CheckTag)/.test(raw)) {
    return "数据展示";
  }
  return "其他";
}

// ---------------------------------------------------------------------------
// Vant
// ---------------------------------------------------------------------------

/** Vant 实际全局注册的组件标签（来自 vant/es/index.mjs 的 install 清单） */
const VANT_NAMES = [
  "van-action-bar",
  "van-action-bar-button",
  "van-action-bar-icon",
  "van-action-sheet",
  "van-address-edit",
  "van-address-list",
  "van-area",
  "van-back-top",
  "van-badge",
  "van-barrage",
  "van-button",
  "van-calendar",
  "van-card",
  "van-cascader",
  "van-cell",
  "van-cell-group",
  "van-checkbox",
  "van-checkbox-group",
  "van-circle",
  "van-col",
  "van-collapse",
  "van-collapse-item",
  "van-config-provider",
  "van-contact-card",
  "van-contact-edit",
  "van-contact-list",
  "van-count-down",
  "van-coupon",
  "van-coupon-cell",
  "van-coupon-list",
  "van-date-picker",
  "van-dialog",
  "van-divider",
  "van-dropdown-item",
  "van-dropdown-menu",
  "van-empty",
  "van-field",
  "van-floating-bubble",
  "van-floating-panel",
  "van-form",
  "van-grid",
  "van-grid-item",
  "van-highlight",
  "van-image",
  "van-image-preview",
  "van-index-anchor",
  "van-index-bar",
  "van-list",
  "van-loading",
  "van-nav-bar",
  "van-notice-bar",
  "van-notify",
  "van-number-keyboard",
  "van-overlay",
  "van-pagination",
  "van-password-input",
  "van-picker",
  "van-picker-group",
  "van-popover",
  "van-popup",
  "van-progress",
  "van-pull-refresh",
  "van-radio",
  "van-radio-group",
  "van-rate",
  "van-rolling-text",
  "van-row",
  "van-search",
  "van-share-sheet",
  "van-sidebar",
  "van-sidebar-item",
  "van-signature",
  "van-skeleton",
  "van-skeleton-avatar",
  "van-skeleton-image",
  "van-skeleton-paragraph",
  "van-skeleton-title",
  "van-slider",
  "van-space",
  "van-step",
  "van-stepper",
  "van-steps",
  "van-sticky",
  "van-submit-bar",
  "van-swipe",
  "van-swipe-cell",
  "van-swipe-item",
  "van-switch",
  "van-tab",
  "van-tabbar",
  "van-tabbar-item",
  "van-tabs",
  "van-tag",
  "van-text-ellipsis",
  "van-time-picker",
  "van-toast",
  "van-tree-select",
  "van-uploader",
  "van-watermark"
];

/** Vant 词表 */
const VANT_WORDS: Record<string, string> = {
  action: "操作",
  address: "地址",
  area: "省市区",
  avatar: "头像",
  back: "返回",
  badge: "徽标",
  barrage: "弹幕",
  bar: "栏",
  bubble: "气泡",
  button: "按钮",
  calendar: "日历",
  card: "卡片",
  cascader: "级联选择",
  cell: "单元格",
  checkbox: "复选框",
  circle: "环形进度",
  col: "列",
  collapse: "折叠面板",
  config: "配置",
  contact: "联系人",
  count: "计数",
  coupon: "优惠券",
  date: "日期",
  dialog: "对话框",
  divider: "分割线",
  down: "倒计时",
  dropdown: "下拉",
  edit: "编辑",
  ellipsis: "省略",
  empty: "空状态",
  field: "输入框",
  floating: "悬浮",
  form: "表单",
  grid: "宫格",
  group: "组",
  highlight: "高亮",
  image: "图片",
  index: "索引",
  input: "输入框",
  item: "项",
  keyboard: "键盘",
  list: "列表",
  loading: "加载",
  menu: "菜单",
  nav: "导航",
  notice: "通知",
  notify: "通知",
  number: "数字",
  overlay: "遮罩",
  pagination: "分页",
  panel: "面板",
  paragraph: "段落",
  password: "密码",
  picker: "选择器",
  popover: "弹出气泡",
  popup: "弹出层",
  preview: "预览",
  progress: "进度条",
  provider: "提供者",
  pull: "下拉",
  radio: "单选框",
  rate: "评分",
  refresh: "刷新",
  rolling: "滚动",
  row: "行",
  search: "搜索",
  select: "选择",
  share: "分享",
  sheet: "面板",
  sidebar: "侧边导航",
  signature: "签名",
  skeleton: "骨架屏",
  slider: "滑块",
  space: "间距",
  step: "步骤",
  stepper: "步进器",
  steps: "步骤条",
  sticky: "粘性布局",
  submit: "提交",
  swipe: "轮播",
  switch: "开关",
  tab: "标签",
  tabbar: "标签栏",
  tabs: "标签页",
  tag: "标签",
  text: "文本",
  time: "时间",
  title: "标题",
  toast: "轻提示",
  tree: "树",
  uploader: "上传",
  watermark: "水印"
};

/** Vant 函数式/内部用法 */
const VANT_AVOID: Record<string, string> = {
  "van-notify": "通常通过 showNotify() 函数调用",
  "van-toast": "通常通过 showToast() 函数调用",
  "van-image-preview": "通常通过 showImagePreview() 函数调用",
  "van-picker-group": "通常配合 van-picker 的标签式切换使用"
};

/** Vant 需要嵌套父组件 */
const VANT_NESTED: Record<string, string> = {
  "van-action-bar-button": "需嵌套在 van-action-bar 内使用",
  "van-action-bar-icon": "需嵌套在 van-action-bar 内使用",
  "van-collapse-item": "需嵌套在 van-collapse 内使用",
  "van-dropdown-item": "需嵌套在 van-dropdown-menu 内使用",
  "van-grid-item": "需嵌套在 van-grid 内使用",
  "van-index-anchor": "需嵌套在 van-index-bar 内使用",
  "van-sidebar-item": "需嵌套在 van-sidebar 内使用",
  "van-swipe-item": "需嵌套在 van-swipe 内使用",
  "van-tab": "需嵌套在 van-tabs 内使用",
  "van-tabbar-item": "需嵌套在 van-tabbar 内使用",
  "van-step": "需嵌套在 van-steps 内使用",
  "van-coupon-cell": "需配合 van-coupon-list 使用",
  "van-coupon": "需嵌套在 van-coupon-list 内使用"
};

/** Vant 高频组件精选属性 */
const VANT_PROPS: Record<string, string[]> = {
  "van-button": ["type", "size", "disabled", "loading", "plain", "round", "icon", "block"],
  "van-field": ["modelValue", "label", "placeholder", "type", "disabled", "readonly", "clearable", "required"],
  "van-cell": ["title", "value", "label", "icon", "is-link", "clickable"],
  "van-cell-group": ["title", "inset", "border"],
  "van-list": ["modelValue", "loading", "finished", "error", "immediate-check", "finished-text", "offset"],
  "van-pull-refresh": ["modelValue", "loading", "success-text", "head-height"],
  "van-switch": ["modelValue", "disabled", "loading", "size", "active-color", "inactive-color"],
  "van-radio": ["modelValue", "name", "disabled"],
  "van-checkbox": ["modelValue", "name", "disabled", "shape"],
  "van-stepper": ["modelValue", "min", "max", "step", "disabled", "integer"],
  "van-popup": ["modelValue", "position", "round", "closeable", "duration", "overlay"],
  "van-dialog": ["modelValue", "title", "message", "show-cancel-button", "confirm-button-text"],
  "van-tabs": ["modelValue", "type", "sticky", "swipeable", "animated"],
  "van-tab": ["title", "name", "disabled"],
  "van-picker": ["modelValue", "columns", "title", "cancel-button-text", "confirm-button-text"],
  "van-date-picker": ["modelValue", "title", "min-date", "max-date"],
  "van-cascader": ["modelValue", "options", "title", "field-names"],
  "van-search": ["modelValue", "placeholder", "show-action", "disabled"],
  "van-uploader": ["modelValue", "accept", "multiple", "max-count", "disabled"],
  "van-empty": ["description", "image", "image-size"],
  "van-image": ["src", "width", "height", "fit", "round", "lazy-load"],
  "van-progress": ["percentage", "stroke-width", "color", "show-pivot"],
  "van-tag": ["type", "size", "plain", "round", "closable"],
  "van-notice-bar": ["text", "mode", "scrollable", "left-icon", "background"],
  "van-nav-bar": ["title", "left-text", "left-arrow", "right-text"],
  "van-form": ["label-width", "label-align", "input-align", "show-error-message"]
};

function vantTitle(name: string): string {
  return name
    .replace(/^van-/, "")
    .split("-")
    .map(part => VANT_WORDS[part] ?? part)
    .join("");
}

function vantCategory(name: string): string {
  const raw = name.replace(/^van-/, "");
  if (/(field|form|picker|calendar|cascader|checkbox|radio|rate|search|slider|stepper|switch|uploader|signature|keyboard|password|area|address|config)/.test(raw)) {
    return "表单";
  }
  if (/(dialog|toast|notify|popup|popover|action-sheet|share-sheet|loading|overlay|pull-refresh|floating)/.test(raw)) return "反馈";
  if (/(nav-bar|tabbar|tabs|tab|dropdown|index-bar|index-anchor|sidebar|action-bar|notice-bar|pagination|submit-bar|steps|step|swipe)/.test(raw)) {
    return "导航";
  }
  if (/(col|row|grid|sticky|space|divider)/.test(raw)) return "布局";
  if (/(button|cell|tag|badge|image|empty|skeleton|progress|circle|count-down|rolling|text|highlight|watermark|card|barrage|coupon|contact)/.test(raw)) {
    return "数据展示";
  }
  return "其他";
}

// ---------------------------------------------------------------------------
// 框架全局组件
// ---------------------------------------------------------------------------

/** src/components 下按文件名全局注册的组件（不含 designer 内部渲染器；图标类已剔除，IconValue 例外收录） */
const FRAMEWORK_NAMES = [
  "403",
  "403mobile",
  "404",
  "404mobile",
  "500",
  "500mobile",
  "AnnotationNode",
  "AnnotationPanel",
  "AvatarCropper",
  "CcNode",
  "CcPanel",
  "ColSetting",
  "ConditionDialog",
  "ConditionEdge",
  "ConditionExpressionHelp",
  "ConditionGroupEditor",
  "ConditionItemRow",
  "ConditionNode",
  "ConditionPanel",
  "ConditionValueInput",
  "ContextMenu",
  "Crontab",
  "ECharts",
  "EndNode",
  "ExpressionInput",
  "FieldPermEditor",
  "FieldPermRuleItem",
  "Grid",
  "GridItem",
  "HeaderSearch",
  "HttpHeader",
  "IconValue",
  "Img",
  "Imgs",
  "ImportExcel",
  "IpAddressInput",
  "JsonExportDialog",
  "KvEditor",
  "Loading",
  "LogMsg",
  "ManualNode",
  "ManualPanel",
  "MergeNode",
  "MergePanel",
  "MonacoEditor",
  "MoreSearch",
  "NoPermissionMobile",
  "NodeTooltip",
  "NumberRange",
  "Pagination",
  "ParallelNode",
  "ProTable",
  "RichTextEditor",
  "RoleConditionItemRow",
  "ScriptTriggerMatrix",
  "SearchForm",
  "SearchFormItem",
  "SegmentRuleEditor",
  "SelectDept",
  "SelectDynamicPage",
  "SelectFilter",
  "SelectIcon",
  "SelectMenu",
  "SelectOption",
  "SelectPost",
  "SelectRole",
  "SelectUser",
  "SliderCaptcha",
  "StartNode",
  "StartPanel",
  "StatusLegend",
  "SubprocessNode",
  "SubprocessPanel",
  "SwitchDark",
  "TableColumn",
  "TaskNode",
  "TaskPanel",
  "TotpDialog",
  "TreeFilter",
  "TreeFilterResize",
  "TreeFilterTab",
  "TreeFilterTabs",
  "UserAvatar",
  "ValueList",
  "VersionHistoryDialog",
  "VersionStatusTag",
  "ViewConfigSelector",
  "VoidNode",
  "WaitEventNode",
  "WaitEventPanel",
  "WorkflowCanvas",
  "WorkflowEditor",
  "day",
  "hour",
  "loginForm",
  "menuSelectDialog",
  "min",
  "month",
  "result",
  "second",
  "tabs",
  "userSelectDialog",
  "week",
  "year"
];

/** 框架组件中文标题（未列出的回退为组件名） */
const FRAMEWORK_TITLES: Record<string, string> = {
  AvatarCropper: "头像裁剪",
  ColSetting: "列设置",
  ConditionDialog: "条件配置对话框",
  ConditionExpressionHelp: "条件表达式帮助",
  ContextMenu: "右键菜单",
  Crontab: "Cron 表达式编辑器",
  ECharts: "图表",
  ExpressionInput: "表达式输入",
  FieldPermEditor: "字段权限编辑",
  Grid: "栅格布局",
  GridItem: "栅格项",
  HeaderSearch: "顶栏搜索",
  HttpHeader: "请求头编辑",
  IconValue: "图标值展示",
  Img: "图片",
  Imgs: "图片组",
  ImportExcel: "Excel 导入",
  IpAddressInput: "IP 地址输入",
  JsonExportDialog: "JSON 导出",
  KvEditor: "键值对编辑",
  LogMsg: "日志消息",
  MonacoEditor: "代码编辑器",
  MoreSearch: "更多搜索",
  NumberRange: "数字区间",
  Pagination: "分页",
  ProTable: "业务表格",
  RichTextEditor: "富文本编辑器",
  ScriptTriggerMatrix: "脚本触发矩阵",
  SearchForm: "搜索表单",
  SearchFormItem: "搜索表单项",
  SegmentRuleEditor: "分段规则编辑",
  SelectDept: "部门选择",
  SelectDynamicPage: "动态页面选择",
  SelectFilter: "筛选选择",
  SelectIcon: "图标选择",
  SelectMenu: "菜单选择",
  SelectOption: "选项选择",
  SelectPost: "岗位选择",
  SelectRole: "角色选择",
  SelectUser: "人员选择",
  SliderCaptcha: "滑块验证",
  SwitchDark: "暗色模式切换",
  TableColumn: "表格列",
  TotpDialog: "动态口令绑定",
  TreeFilter: "树形筛选",
  TreeFilterResize: "树形筛选拖拽",
  TreeFilterTab: "树形筛选页签",
  TreeFilterTabs: "树筛选页签",
  UserAvatar: "用户头像",
  ValueList: "值列表",
  VersionHistoryDialog: "版本历史",
  VersionStatusTag: "版本状态标签",
  ViewConfigSelector: "视图配置选择",
  WorkflowCanvas: "流程图画布",
  WorkflowEditor: "工作流编辑器",
  loginForm: "登录表单"
};

/** 框架内部子组件/页面级组件（不建议在在线组件模板中使用） */
const FRAMEWORK_AVOID: Record<string, string> = {
  "403": "页面级组件，由路由渲染，不建议嵌入",
  "403mobile": "页面级组件，由路由渲染，不建议嵌入",
  "404": "页面级组件，由路由渲染，不建议嵌入",
  "404mobile": "页面级组件，由路由渲染，不建议嵌入",
  "500": "页面级组件，由路由渲染，不建议嵌入",
  "500mobile": "页面级组件，由路由渲染，不建议嵌入",
  NoPermissionMobile: "页面级组件，由路由渲染，不建议嵌入",
  AnnotationNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  AnnotationPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  CcNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  CcPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  ConditionEdge: "流程图内部连线，需配合 WorkflowCanvas 使用",
  ConditionItemRow: "条件编辑器内部行，需配合 ConditionGroupEditor 使用",
  ConditionNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  ConditionPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  ConditionValueInput: "条件编辑器内部控件",
  EndNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  FieldPermRuleItem: "字段权限编辑器内部行",
  Grid: "内部布局片段，通常由页面布局消费",
  GridItem: "内部布局片段，通常由页面布局消费",
  Loading: "框架内部加载态组件，通常由 PageRenderer 消费",
  ManualNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  ManualPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  MergeNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  MergePanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  NodeTooltip: "流程图内部节点提示",
  ParallelNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  RoleConditionItemRow: "角色条件编辑器内部行",
  SearchFormItem: "需嵌套在 SearchForm 内使用",
  StartNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  StartPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  StatusLegend: "流程图内部图例",
  SubprocessNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  SubprocessPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  TaskNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  TaskPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  VoidNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  WaitEventNode: "流程图内部节点，需配合 WorkflowCanvas 使用",
  WaitEventPanel: "流程图内部面板，需配合 WorkflowCanvas 使用",
  day: "Crontab 内部片段，不建议单独使用",
  hour: "Crontab 内部片段，不建议单独使用",
  min: "Crontab 内部片段，不建议单独使用",
  month: "Crontab 内部片段，不建议单独使用",
  second: "Crontab 内部片段，不建议单独使用",
  week: "Crontab 内部片段，不建议单独使用",
  year: "Crontab 内部片段，不建议单独使用",
  loginForm: "登录页内部表单，不建议嵌入",
  menuSelectDialog: "对话框内部组件，通常由对应选择器打开",
  result: "结果页内部片段",
  tabs: "内部页签片段",
  userSelectDialog: "对话框内部组件，通常由 SelectUser 打开"
};

/** 高级用法（可渲染，但需要完整的上下文/属性） */
const FRAMEWORK_ADVANCED = new Set([
  "ConditionDialog",
  "ConditionExpressionHelp",
  "ConditionGroupEditor",
  "Crontab",
  "ECharts",
  "ExpressionInput",
  "FieldPermEditor",
  "ImportExcel",
  "JsonExportDialog",
  "MonacoEditor",
  "ProTable",
  "RichTextEditor",
  "ScriptTriggerMatrix",
  "SegmentRuleEditor",
  "TotpDialog",
  "VersionHistoryDialog",
  "WorkflowCanvas",
  "WorkflowEditor"
]);

/** 框架组件精选属性 */
const FRAMEWORK_PROPS: Record<string, string[]> = {
  ProTable: ["columns", "search", "api", "data", "height", "rowKey", "selectionMode"],
  SearchForm: ["model", "inline", "labelWidth", "size"],
  Pagination: ["currentPage", "pageSize", "total", "pageSizes", "layout", "background"],
  SelectUser: ["modelValue", "multiple", "disabled", "placeholder", "clearable"],
  SelectDept: ["modelValue", "multiple", "disabled", "placeholder", "clearable"],
  SelectPost: ["modelValue", "multiple", "disabled", "placeholder", "clearable"],
  SelectRole: ["modelValue", "multiple", "disabled", "placeholder", "clearable"],
  SelectIcon: ["iconValue", "disabled", "platform", "iconLibraries", "placeholder"],
  SelectOption: ["modelValue", "options", "disabled", "placeholder", "clearable"],
  TreeFilter: ["data", "props", "nodeKey", "defaultExpandAll", "filterable"],
  TreeFilterTabs: ["modelValue", "title", "disabled"],
  ECharts: ["option", "height", "width", "autoResize"],
  NumberRange: ["modelValue", "min", "max", "step", "precision", "disabled"],
  ValueList: ["modelValue", "disabled", "placeholder", "addLabel"],
  KvEditor: ["modelValue", "disabled", "addLabel"],
  Img: ["src", "width", "height", "fit", "preview"],
  Imgs: ["value", "disabled", "limit"],
  HttpHeader: ["modelValue", "disabled"],
  IpAddressInput: ["modelValue", "disabled", "placeholder"],
  UserAvatar: ["userId", "size", "name"],
  IconValue: ["icon", "size", "color"],
  WorkflowEditor: ["definition", "readonly", "height"],
  WorkflowCanvas: ["definition", "progress", "readonly", "height"],
  MonacoEditor: ["modelValue", "language", "theme", "height", "disabled", "readonly"]
};

/** 框架组件平台覆盖（缺省仅 PC；IconValue 内部双模渲染，PC 与移动端均可用） */
const FRAMEWORK_PLATFORMS: Record<string, PlatformType[]> = {
  IconValue: ["pc", "mobile"]
};

/** 框架组件插入片段覆盖（缺省为带闭合标签的写法；自闭合组件需显式声明） */
const FRAMEWORK_SNIPPETS: Record<string, string> = {
  IconValue: `<IconValue icon="ep:setting" :size="16" />$0`
};

function frameworkCategory(name: string): string {
  if (/(ProTable|SearchForm|SearchFormItem|MoreSearch|Pagination|TableColumn|ColSetting|ImportExcel|JsonExportDialog|VersionHistoryDialog|VersionStatusTag|ViewConfigSelector)/.test(name)) {
    return "数据";
  }
  if (/(SelectUser|SelectDept|SelectPost|SelectRole|SelectIcon|SelectOption|SelectMenu|SelectFilter|SelectDynamicPage|NumberRange|ValueList|KvEditor|HttpHeader|IpAddressInput|userSelectDialog|menuSelectDialog|loginForm|SliderCaptcha|TotpDialog|AvatarCropper)/.test(name)) {
    return "表单选择";
  }
  if (/(TreeFilter|FieldPerm|RoleCondition|Condition|SegmentRule|ScriptTrigger|Crontab|ExpressionInput|Workflow|Node|Panel|Cc|Annotation|Manual|Task|Merge|Start|End|Void|Subprocess|WaitEvent|ParallelNode|StatusLegend|NodeTooltip|ContextMenu|day|hour|min|month|second|week|year)/.test(name)) {
    return "业务";
  }
  if (/(RichTextEditor|MonacoEditor|ECharts|Img|Imgs)/.test(name)) return "编辑器与图表";
  if (/(UserAvatar|SwitchDark|HeaderSearch|IconValue|Grid|GridItem|Loading|result|tabs)/.test(name)) return "基础";
  return "其他";
}

// ---------------------------------------------------------------------------
// 组装
// ---------------------------------------------------------------------------

function makeItem(
  name: string,
  source: CatalogSource,
  title: string,
  category: string,
  platforms: PlatformType[],
  usage: CatalogUsage,
  snippet: string,
  note?: string,
  props?: string[],
  kebab?: string
): CatalogItem {
  return { name, kebab, title, source, category, platforms, usage, note, snippet, props };
}

const EP_ITEMS: CatalogItem[] = EP_NAMES.map(name => {
  const note = EP_AVOID[name] ?? EP_NESTED[name];
  const usage: CatalogUsage = EP_AVOID[name] ? "avoid" : EP_NESTED[name] ? "supported" : "recommended";
  return makeItem(
    name,
    "element-plus",
    epTitle(name),
    epCategory(name),
    ["pc"],
    usage,
    `<${name}>$0</${name}>`,
    note,
    EP_PROPS[name],
    toKebab(name)
  );
});

const VANT_ITEMS: CatalogItem[] = VANT_NAMES.map(name => {
  const note = VANT_AVOID[name] ?? VANT_NESTED[name];
  const usage: CatalogUsage = VANT_AVOID[name] ? "avoid" : VANT_NESTED[name] ? "supported" : "recommended";
  return makeItem(name, "vant", vantTitle(name), vantCategory(name), ["mobile"], usage, `<${name}>$0</${name}>`, note, VANT_PROPS[name]);
});

const FRAMEWORK_ITEMS: CatalogItem[] = FRAMEWORK_NAMES.map(name => {
  const note = FRAMEWORK_AVOID[name] ?? (FRAMEWORK_ADVANCED.has(name) ? "高级用法，需自行提供完整属性与上下文" : undefined);
  const usage: CatalogUsage = FRAMEWORK_AVOID[name] ? "avoid" : FRAMEWORK_ADVANCED.has(name) ? "supported" : "recommended";
  return makeItem(
    name,
    "framework",
    FRAMEWORK_TITLES[name] ?? name,
    frameworkCategory(name),
    FRAMEWORK_PLATFORMS[name] ?? ["pc"],
    usage,
    FRAMEWORK_SNIPPETS[name] ?? `<${name}>$0</${name}>`,
    note,
    FRAMEWORK_PROPS[name],
    toKebab(name)
  );
});

/** 完整清单（顺序：Element Plus → Vant → 框架组件） */
export const COMPONENT_CATALOG: CatalogItem[] = [...EP_ITEMS, ...VANT_ITEMS, ...FRAMEWORK_ITEMS];

/** 名称 → 条目 */
const CATALOG_BY_NAME = new Map(COMPONENT_CATALOG.map(item => [item.name, item]));

/** kebab 名称 → 条目（模板中按 kebab 写法使用时也能取到精选属性） */
const CATALOG_BY_KEBAB = new Map(COMPONENT_CATALOG.filter(item => item.kebab).map(item => [item.kebab as string, item]));

/** 小写名称 → 条目（模板里按小写写法引用时兜底） */
const CATALOG_BY_LOWER = new Map(COMPONENT_CATALOG.map(item => [item.name.toLowerCase(), item]));

/** 按名称查找清单条目（兼容 PascalCase / kebab / 小写写法） */
export function findCatalogItem(name: string): CatalogItem | undefined {
  return CATALOG_BY_NAME.get(name) ?? CATALOG_BY_KEBAB.get(name) ?? CATALOG_BY_LOWER.get(name.toLowerCase());
}

/** 词法/补全用的标签名（含 PascalCase 与 kebab 两种写法） */
export function getCatalogTagNames(): string[] {
  const names = new Set<string>();
  for (const item of COMPONENT_CATALOG) {
    names.add(item.name);
    if (item.kebab) names.add(item.kebab);
  }
  return Array.from(names);
}

/** 取组件精选属性（无登记返回空数组） */
export function getCatalogProps(name: string): string[] {
  return findCatalogItem(name)?.props ?? [];
}

/**
 * 图标类排除口径的白名单例外：IconValue 是图标「值」展示组件（iconify / Vant 双模），
 * 属于可拖入的展示组件而非图标集，需要收录进清单。
 */
const ICON_EXEMPT = new Set(["IconValue"]);

/** EP 图标集导出名：Eleme / ElemeFilled / ElementPlus 等以 El 开头，仅靠前缀收窄会误判为 EP 组件 */
const EP_ICON_NAMES = new Set(Object.keys(ElementPlusIcons));

/**
 * 开发期一致性断言：清单必须覆盖实际全局注册的组件
 * <p>只做「已注册 → 清单」方向，且按前缀收窄（El* / van-* / 框架文件名），
 * 避免把 EP 图标等未收录组件误报为缺项。图标类组件按口径排除，不参与比对（IconValue 例外）。</p>
 */
export function assertCatalogConsistency(app: App): void {
  const appComponents = (app as any)._context?.components ?? {};
  const missing: string[] = [];
  const frameworkNames = new Set(FRAMEWORK_NAMES);
  for (const name of Object.keys(appComponents)) {
    if (EP_ICON_NAMES.has(name)) continue;
    if (!ICON_EXEMPT.has(name) && (name === "icon" || /icon/i.test(name))) continue;
    const isEp = name.startsWith("El");
    const isVant = name.startsWith("van-");
    const isFramework = frameworkNames.has(name);
    if (!isEp && !isVant && !isFramework) continue;
    if (!CATALOG_BY_NAME.has(name)) missing.push(name);
  }
  if (missing.length) {
    console.warn(`[OnlineCatalog] 可用组件清单缺少已注册组件（${missing.length}）：${missing.join("、")}`);
  }
}
