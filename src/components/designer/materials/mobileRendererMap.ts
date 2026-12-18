/**
 * 移动端渲染器映射表
 * 映射组件类型到 Vant 4 移动端渲染器
 * 与 rendererMap.ts 结构一致，使用 defineAsyncComponent 按需加载
 */
import { defineAsyncComponent } from "vue";
import type { Component } from "vue";

/**
 * 组件类型 -> 移动端渲染器映射表
 * key 对应 ComponentSchema.type
 * 仅包含支持 mobile 平台的组件
 */
export const mobileRendererMap = {
  // 表单组件
  form: defineAsyncComponent(() => import("./mobile/FormRenderer.vue")),
  input: defineAsyncComponent(() => import("./mobile/InputRenderer.vue")),
  textarea: defineAsyncComponent(() => import("./mobile/TextareaRenderer.vue")),
  codeBlock: defineAsyncComponent(() => import("./mobile/CodeBlockRenderer.vue")),
  inputNumber: defineAsyncComponent(() => import("./mobile/InputNumberRenderer.vue")),
  radio: defineAsyncComponent(() => import("./mobile/RadioRenderer.vue")),
  checkbox: defineAsyncComponent(() => import("./mobile/CheckboxRenderer.vue")),
  select: defineAsyncComponent(() => import("./mobile/SelectRenderer.vue")),
  cascader: defineAsyncComponent(() => import("./mobile/CascaderRenderer.vue")),
  datePicker: defineAsyncComponent(() => import("./mobile/DatePickerRenderer.vue")),
  timePicker: defineAsyncComponent(() => import("./mobile/TimePickerRenderer.vue")),
  slider: defineAsyncComponent(() => import("./mobile/SliderRenderer.vue")),
  switch: defineAsyncComponent(() => import("./mobile/SwitchRenderer.vue")),
  rate: defineAsyncComponent(() => import("./mobile/RateRenderer.vue")),
  button: defineAsyncComponent(() => import("./mobile/ButtonRenderer.vue")),
  upload: defineAsyncComponent(() => import("./mobile/UploadRenderer.vue")),
  imageUpload: defineAsyncComponent(() => import("./mobile/ImageUploadRenderer.vue")),
  search: defineAsyncComponent(() => import("./mobile/SearchRenderer.vue")),
  area: defineAsyncComponent(() => import("./mobile/AreaRenderer.vue")),
  treeSelect: defineAsyncComponent(() => import("./mobile/TreeSelectRenderer.vue")),
  categorySelect: defineAsyncComponent(() => import("./mobile/CategorySelectRenderer.vue")),
  numberKeyboard: defineAsyncComponent(() => import("./mobile/NumberKeyboardRenderer.vue")),
  signature: defineAsyncComponent(() => import("./mobile/SignatureRenderer.vue")),
  colorPicker: defineAsyncComponent(() => import("./mobile/ColorPickerRenderer.vue")),
  inputOtp: defineAsyncComponent(() => import("./mobile/InputOtpRenderer.vue")),
  transfer: defineAsyncComponent(() => import("./mobile/TransferRenderer.vue")),
  richText: defineAsyncComponent(() => import("./mobile/RichTextRenderer.vue")),
  // 组织与远程选择（移动端弹层实现，值形态与 PC 完全一致）
  selectUser: defineAsyncComponent(() => import("./mobile/SelectUserRenderer.vue")),
  selectDept: defineAsyncComponent(() => import("./mobile/SelectDeptRenderer.vue")),
  selectPost: defineAsyncComponent(() => import("./mobile/SelectPostRenderer.vue")),
  remoteSelect: defineAsyncComponent(() => import("./mobile/RemoteSelectRenderer.vue")),
  // 明细表（Vant 卡片式行编辑）
  dynamicRows: defineAsyncComponent(() => import("./mobile/DynamicRowsRenderer.vue")),
  // 布局组件
  row: defineAsyncComponent(() => import("./mobile/RowRenderer.vue")),
  col: defineAsyncComponent(() => import("./mobile/ColRenderer.vue")),
  tabs: defineAsyncComponent(() => import("./mobile/TabsRenderer.vue")),
  collapse: defineAsyncComponent(() => import("./mobile/CollapseRenderer.vue")),
  divider: defineAsyncComponent(() => import("./mobile/DividerRenderer.vue")),
  navBar: defineAsyncComponent(() => import("./mobile/NavBarRenderer.vue")),
  tabbar: defineAsyncComponent(() => import("./mobile/TabbarRenderer.vue")),
  actionBar: defineAsyncComponent(() => import("./mobile/ActionBarRenderer.vue")),
  gridNav: defineAsyncComponent(() => import("./mobile/GridNavRenderer.vue")),
  gridItem: defineAsyncComponent(() => import("./mobile/GridItemRenderer.vue")),
  swipeCell: defineAsyncComponent(() => import("./mobile/SwipeCellRenderer.vue")),
  indexBar: defineAsyncComponent(() => import("./mobile/IndexBarRenderer.vue")),
  sidebar: defineAsyncComponent(() => import("./mobile/SidebarRenderer.vue")),
  sticky: defineAsyncComponent(() => import("./mobile/StickyRenderer.vue")),
  // 展示组件
  image: defineAsyncComponent(() => import("./mobile/ImageRenderer.vue")),
  alert: defineAsyncComponent(() => import("./mobile/AlertRenderer.vue")),
  tag: defineAsyncComponent(() => import("./mobile/TagRenderer.vue")),
  carousel: defineAsyncComponent(() => import("./mobile/CarouselRenderer.vue")),
  icon: defineAsyncComponent(() => import("./mobile/IconRenderer.vue")),
  qrcode: defineAsyncComponent(() => import("./mobile/QRCodeRenderer.vue")),
  calendar: defineAsyncComponent(() => import("./mobile/CalendarRenderer.vue")),
  cell: defineAsyncComponent(() => import("./mobile/CellRenderer.vue")),
  noticeBar: defineAsyncComponent(() => import("./mobile/NoticeBarRenderer.vue")),
  empty: defineAsyncComponent(() => import("./mobile/EmptyRenderer.vue")),
  steps: defineAsyncComponent(() => import("./mobile/StepsRenderer.vue")),
  progress: defineAsyncComponent(() => import("./mobile/ProgressRenderer.vue")),
  circle: defineAsyncComponent(() => import("./mobile/CircleRenderer.vue")),
  countdown: defineAsyncComponent(() => import("./mobile/CountdownRenderer.vue")),
  badge: defineAsyncComponent(() => import("./mobile/BadgeRenderer.vue")),
  watermark: defineAsyncComponent(() => import("./mobile/WatermarkRenderer.vue")),
  shareSheet: defineAsyncComponent(() => import("./mobile/ShareSheetRenderer.vue")),
  actionSheet: defineAsyncComponent(() => import("./mobile/ActionSheetRenderer.vue")),
  skeleton: defineAsyncComponent(() => import("./mobile/SkeletonRenderer.vue")),
  popover: defineAsyncComponent(() => import("./mobile/PopoverRenderer.vue")),
  textEllipsis: defineAsyncComponent(() => import("./mobile/TextEllipsisRenderer.vue")),
  imagePreview: defineAsyncComponent(() => import("./mobile/ImagePreviewRenderer.vue")),
  addressList: defineAsyncComponent(() => import("./mobile/AddressListRenderer.vue")),
  addressEdit: defineAsyncComponent(() => import("./mobile/AddressEditRenderer.vue")),
  contactCard: defineAsyncComponent(() => import("./mobile/ContactCardRenderer.vue")),
  cardList: defineAsyncComponent(() => import("./mobile/CardListRenderer.vue")),
  mobileDialog: defineAsyncComponent(() => import("./mobile/MobileDialogRenderer.vue")),
  // 业务组件（卡片列表形态，与 PC 端表格形态按平台区分）
  bizTable: defineAsyncComponent(() => import("./mobile/BizTableRenderer.vue")),
  // 流程中心（移动端 Vant 版：标签 + 触底分页 + 筛选弹层）
  flowCenter: defineAsyncComponent(() => import("./mobile/FlowCenterRenderer.vue")),
  // AI 组件（移动端 Vant 版）
  aiChat: defineAsyncComponent(() => import("./mobile/AiChatRenderer.vue"))
} satisfies Record<string, Component>;

/** 移动端渲染器组件类型 */
export type MobileRendererType = keyof typeof mobileRendererMap;
