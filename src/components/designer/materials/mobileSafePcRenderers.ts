/**
 * 移动端可直接复用的 PC 渲染器白名单。
 *
 * 移动端 App 不注册 Element Plus，因此 PC 渲染器只有在源码完全不依赖 EP 时才允许在移动端直用
 * （图表、无交互展示类、EP-free 布局容器）；其余一律交给 FallbackRenderer（只读值 + 明确提示），
 * 避免出现「未知组件」或 EP 空壳。白名单由 mobileFallback.test.ts 守护：
 * 新增条目必须同时满足"源码无 element-plus / <el-"，改动导致引入 EP 会直接红灯。
 */
import { defineAsyncComponent } from "vue";
import type { Component } from "vue";

/**
 * 组件类型 → 渲染器源码路径（相对本文件）。
 * 单测按此路径读取源码核验无 EP 依赖，也是懒加载映射表的唯一事实源。
 */
export const MOBILE_SAFE_PC_RENDERER_FILES = {
  // 图表组件（基于 useChart + ECharts，无 EP）
  lineChart: "./chart/LineChartRenderer.vue",
  barChart: "./chart/BarChartRenderer.vue",
  pieChart: "./chart/PieChartRenderer.vue",
  scatterChart: "./chart/ScatterChartRenderer.vue",
  candlestickChart: "./chart/CandlestickChartRenderer.vue",
  radarChart: "./chart/RadarChartRenderer.vue",
  treeChart: "./chart/TreeChartRenderer.vue",
  sankeyChart: "./chart/SankeyChartRenderer.vue",
  funnelChart: "./chart/FunnelChartRenderer.vue",
  gaugeChart: "./chart/GaugeChartRenderer.vue",
  calendarChart: "./chart/CalendarChartRenderer.vue",
  // 展示组件（纯展示 / 三方库渲染，无 EP）
  audioPlayer: "./display/AudioRenderer.vue",
  barcode: "./display/BarcodeRenderer.vue",
  html: "./display/HtmlRenderer.vue",
  markdown: "./display/MarkdownRenderer.vue",
  richTextDisplay: "./display/RichTextDisplayRenderer.vue",
  // 布局组件（仅 DOM 包装，无 EP；移动端缺少同名 Vant 渲染器）
  grid: "./layout/GridRenderer.vue",
  iframe: "./layout/IframeRenderer.vue",
  loopContainer: "./layout/LoopContainerRenderer.vue",
  tabPane: "./layout/TabPaneRenderer.vue",
  collapseItem: "./layout/CollapseItemRenderer.vue",
  // 类 Excel 表格：设计态交互全部为原生元素，运行态纯 CSS Grid，源码不依赖 EP
  excelSheet: "./layout/ExcelSheetRenderer.vue"
} as const;

/** 白名单渲染器懒加载入口（每项独立 chunk，仅移动端实际用到时才加载） */
const rendererModules = import.meta.glob<Component>(["./chart/*.vue", "./display/*.vue", "./layout/*.vue"]);

/** 组件类型 → 异步渲染器（供 ComponentRenderer 移动端分派使用） */
export const mobileSafePcRenderers: Record<string, Component> = Object.fromEntries(
  Object.entries(MOBILE_SAFE_PC_RENDERER_FILES).map(([type, file]) => [type, defineAsyncComponent(rendererModules[file])])
);
