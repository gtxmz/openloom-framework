/**
 * 渲染器映射表
 * 单独提取避免 ComponentRenderer.vue 与 index.ts 循环引用
 *
 * 所有渲染器通过 defineAsyncComponent 按需加载：
 * 每个渲染器独立成 chunk，仅当页面 Schema 中实际使用了该组件时才加载对应 JS，
 * 避免预览/渲染模式下全量加载 87 个渲染器及其依赖
 */
import { defineAsyncComponent } from "vue";
import type { Component } from "vue";

/**
 * 组件类型 -> 渲染器映射表
 * key 对应 ComponentSchema.type
 */
export const rendererMap = {
  // 表单组件
  form: defineAsyncComponent(() => import("./form/FormRenderer.vue")),
  input: defineAsyncComponent(() => import("./form/InputRenderer.vue")),
  textarea: defineAsyncComponent(() => import("./form/TextareaRenderer.vue")),
  codeBlock: defineAsyncComponent(() => import("./form/CodeBlockRenderer.vue")),
  inputNumber: defineAsyncComponent(() => import("./form/InputNumberRenderer.vue")),
  radio: defineAsyncComponent(() => import("./form/RadioRenderer.vue")),
  checkbox: defineAsyncComponent(() => import("./form/CheckboxRenderer.vue")),
  select: defineAsyncComponent(() => import("./form/SelectRenderer.vue")),
  cascader: defineAsyncComponent(() => import("./form/CascaderRenderer.vue")),
  datePicker: defineAsyncComponent(() => import("./form/DatePickerRenderer.vue")),
  timePicker: defineAsyncComponent(() => import("./form/TimePickerRenderer.vue")),
  upload: defineAsyncComponent(() => import("./form/UploadRenderer.vue")),
  imageUpload: defineAsyncComponent(() => import("./form/ImageUploadRenderer.vue")),
  slider: defineAsyncComponent(() => import("./form/SliderRenderer.vue")),
  colorPicker: defineAsyncComponent(() => import("./form/ColorPickerRenderer.vue")),
  switch: defineAsyncComponent(() => import("./form/SwitchRenderer.vue")),
  rate: defineAsyncComponent(() => import("./form/RateRenderer.vue")),
  button: defineAsyncComponent(() => import("./form/ButtonRenderer.vue")),
  inputOtp: defineAsyncComponent(() => import("./form/InputOtpRenderer.vue")),
  treeSelect: defineAsyncComponent(() => import("./form/TreeSelectRenderer.vue")),
  signature: defineAsyncComponent(() => import("./form/SignatureRenderer.vue")),
  transfer: defineAsyncComponent(() => import("./form/TransferRenderer.vue")),
  richText: defineAsyncComponent(() => import("./form/RichTextRenderer.vue")),
  selectUser: defineAsyncComponent(() => import("./form/SelectUserRenderer.vue")),
  selectDept: defineAsyncComponent(() => import("./form/SelectDeptRenderer.vue")),
  selectPost: defineAsyncComponent(() => import("./form/SelectPostRenderer.vue")),
  dynamicRows: defineAsyncComponent(() => import("./form/DynamicRowsRenderer.vue")),
  remoteSelect: defineAsyncComponent(() => import("./form/RemoteSelectRenderer.vue")),
  // 卡片列表（移动端专用，渲染器在 mobileRendererMap；此处注册仅为类型推断 + PC 回退兜底）
  cardList: defineAsyncComponent(() => import("./mobile/CardListRenderer.vue")),
  // 分类选择（移动端专用，渲染器在 mobileRendererMap；此处注册仅为类型推断 + PC 回退兜底）
  categorySelect: defineAsyncComponent(() => import("./mobile/CategorySelectRenderer.vue")),
  // 布局组件
  row: defineAsyncComponent(() => import("./layout/RowRenderer.vue")),
  col: defineAsyncComponent(() => import("./layout/ColRenderer.vue")),
  card: defineAsyncComponent(() => import("./layout/CardRenderer.vue")),
  tabs: defineAsyncComponent(() => import("./layout/TabsRenderer.vue")),
  tabPane: defineAsyncComponent(() => import("./layout/TabPaneRenderer.vue")),
  collapse: defineAsyncComponent(() => import("./layout/CollapseRenderer.vue")),
  collapseItem: defineAsyncComponent(() => import("./layout/CollapseItemRenderer.vue")),
  divider: defineAsyncComponent(() => import("./layout/DividerRenderer.vue")),
  space: defineAsyncComponent(() => import("./layout/SpaceRenderer.vue")),
  container: defineAsyncComponent(() => import("./layout/ContainerRenderer.vue")),
  header: defineAsyncComponent(() => import("./layout/HeaderRenderer.vue")),
  aside: defineAsyncComponent(() => import("./layout/AsideRenderer.vue")),
  main: defineAsyncComponent(() => import("./layout/MainRenderer.vue")),
  footer: defineAsyncComponent(() => import("./layout/FooterRenderer.vue")),
  grid: defineAsyncComponent(() => import("./layout/GridRenderer.vue")),
  floating: defineAsyncComponent(() => import("./layout/FloatingRenderer.vue")),
  dialog: defineAsyncComponent(() => import("./layout/DialogRenderer.vue")),
  scrollbar: defineAsyncComponent(() => import("./layout/ScrollbarRenderer.vue")),
  iframe: defineAsyncComponent(() => import("./layout/IframeRenderer.vue")),
  loopContainer: defineAsyncComponent(() => import("./layout/LoopContainerRenderer.vue")),
  excelSheet: defineAsyncComponent(() => import("./layout/ExcelSheetRenderer.vue")),
  // 展示组件
  elText: defineAsyncComponent(() => import("./display/ElTextRenderer.vue")),
  link: defineAsyncComponent(() => import("./display/LinkRenderer.vue")),
  icon: defineAsyncComponent(() => import("./display/IconRenderer.vue")),
  image: defineAsyncComponent(() => import("./display/ImageRenderer.vue")),
  alert: defineAsyncComponent(() => import("./display/AlertRenderer.vue")),
  tag: defineAsyncComponent(() => import("./display/TagRenderer.vue")),
  proTable: defineAsyncComponent(() => import("./display/ProTableRenderer.vue")),
  avatar: defineAsyncComponent(() => import("./display/AvatarRenderer.vue")),
  calendar: defineAsyncComponent(() => import("./display/CalendarRenderer.vue")),
  carousel: defineAsyncComponent(() => import("./display/CarouselRenderer.vue")),
  descriptions: defineAsyncComponent(() => import("./display/DescriptionsRenderer.vue")),
  statistic: defineAsyncComponent(() => import("./display/StatisticRenderer.vue")),
  tree: defineAsyncComponent(() => import("./display/TreeRenderer.vue")),
  html: defineAsyncComponent(() => import("./display/HtmlRenderer.vue")),
  markdown: defineAsyncComponent(() => import("./display/MarkdownRenderer.vue")),
  richTextDisplay: defineAsyncComponent(() => import("./display/RichTextDisplayRenderer.vue")),
  qrcode: defineAsyncComponent(() => import("./display/QRCodeRenderer.vue")),
  barcode: defineAsyncComponent(() => import("./display/BarcodeRenderer.vue")),
  videoPlayer: defineAsyncComponent(() => import("./display/VideoRenderer.vue")),
  audioPlayer: defineAsyncComponent(() => import("./display/AudioRenderer.vue")),
  tooltip: defineAsyncComponent(() => import("./display/TooltipRenderer.vue")),
  // 业务组件
  bizTable: defineAsyncComponent(() => import("./biz/BizTableRenderer.vue")),
  flowCenter: defineAsyncComponent(() => import("./biz/FlowCenterRenderer.vue")),
  // AI 组件（PC 渲染器；移动端在 mobileRendererMap）
  aiChat: defineAsyncComponent(() => import("./ai/AiChatRenderer.vue")),
  // 图表组件
  lineChart: defineAsyncComponent(() => import("./chart/LineChartRenderer.vue")),
  barChart: defineAsyncComponent(() => import("./chart/BarChartRenderer.vue")),
  pieChart: defineAsyncComponent(() => import("./chart/PieChartRenderer.vue")),
  scatterChart: defineAsyncComponent(() => import("./chart/ScatterChartRenderer.vue")),
  candlestickChart: defineAsyncComponent(() => import("./chart/CandlestickChartRenderer.vue")),
  radarChart: defineAsyncComponent(() => import("./chart/RadarChartRenderer.vue")),
  treeChart: defineAsyncComponent(() => import("./chart/TreeChartRenderer.vue")),
  sankeyChart: defineAsyncComponent(() => import("./chart/SankeyChartRenderer.vue")),
  funnelChart: defineAsyncComponent(() => import("./chart/FunnelChartRenderer.vue")),
  gaugeChart: defineAsyncComponent(() => import("./chart/GaugeChartRenderer.vue")),
  calendarChart: defineAsyncComponent(() => import("./chart/CalendarChartRenderer.vue"))
} satisfies Record<string, Component>;

/** 设计器组件类型（自动从 rendererMap 的 key 推断，新增组件无需额外维护） */
export type DesignerComponentType = keyof typeof rendererMap;
