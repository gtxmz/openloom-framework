import type { OnlineCompExample } from "./types";

const CHART_LAB_SOURCE = `<template>
  <div class="chart-lab">
    <div class="chart-lab__head">
      <span class="chart-lab__title">{{ title }}</span>
      <span class="chart-lab__hint">{{ smooth ? "平滑" : "折线" }} / {{ showLegend ? "显示图例" : "隐藏图例" }}</span>
    </div>
    <ECharts :option="option" :height="height" />
    <div class="chart-lab__limits">
      <span>左轴范围：{{ leftRange }}</span>
      <span>右轴范围：{{ rightRange }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  title: { type: String, default: "双轴对比图" },
  categories: { type: Array, default: () => [] },
  series: { type: [Array, String], default: () => [] },
  rawData: { type: Object, default: () => ({}) },
  leftMin: { type: Object, default: () => ({ type: "auto", value: null, code: "" }) },
  leftMax: { type: Object, default: () => ({ type: "auto", value: null, code: "" }) },
  rightMin: { type: Object, default: () => ({ type: "auto", value: null, code: "" }) },
  rightMax: { type: Object, default: () => ({ type: "auto", value: null, code: "" }) },
  smooth: { type: Boolean, default: true },
  showLegend: { type: Boolean, default: true },
  height: { type: Number, default: 320 },
  color: { type: String, default: "#409eff" }
});

const palette = ["#409eff", "#67c23a", "#e6a23c", "#f56c6c"];

const seriesList = computed(() => {
  if (Array.isArray(props.series)) return props.series;
  if (typeof props.series === "string" && props.series.trim()) {
    try {
      const parsed = JSON.parse(props.series);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return [];
});

const axisData = computed(() => (props.categories.length ? props.categories : props.rawData.categories || []));

const primaryData = computed(() =>
  seriesList.value.filter(item => (item.yAxisIndex || 0) === 0).flatMap(item => item.data || [])
);
const secondaryData = computed(() =>
  seriesList.value.filter(item => item.yAxisIndex === 1).flatMap(item => item.data || [])
);

function resolveLimit(config, ctx) {
  if (!config || config.type === "auto") return undefined;
  if (config.type === "fixed") return typeof config.value === "number" ? config.value : undefined;
  if (config.type === "function" && config.code) {
    try {
      return new Function("ctx", config.code)(ctx) ?? undefined;
    } catch (e) {
      console.warn("[chart-lab] Y 轴界限函数执行失败", e);
      return undefined;
    }
  }
  return undefined;
}

const ctx = computed(() => ({
  primaryData: primaryData.value,
  secondaryData: secondaryData.value,
  props: props,
  seriesConfig: seriesList.value
}));

const leftRange = computed(() => {
  const min = resolveLimit(props.leftMin, ctx.value);
  const max = resolveLimit(props.leftMax, ctx.value);
  return (min ?? "自动") + " ~ " + (max ?? "自动");
});

const rightRange = computed(() => {
  const min = resolveLimit(props.rightMin, ctx.value);
  const max = resolveLimit(props.rightMax, ctx.value);
  return (min ?? "自动") + " ~ " + (max ?? "自动");
});

const option = computed(() => ({
  color: [props.color].concat(palette.slice(1)),
  tooltip: { trigger: "axis" },
  legend: { show: props.showLegend, top: 0 },
  grid: { left: 12, right: 12, top: props.showLegend ? 36 : 16, bottom: 8, containLabel: true },
  xAxis: { type: "category", boundaryGap: false, data: axisData.value },
  yAxis: [
    {
      type: "value",
      name: "数量",
      min: resolveLimit(props.leftMin, ctx.value),
      max: resolveLimit(props.leftMax, ctx.value)
    },
    {
      type: "value",
      name: "占比",
      min: resolveLimit(props.rightMin, ctx.value),
      max: resolveLimit(props.rightMax, ctx.value),
      axisLabel: { formatter: "{value}%" }
    }
  ],
  series: seriesList.value.map((item, index) => ({
    name: item.name || "系列" + (index + 1),
    type: item.type || "line",
    yAxisIndex: item.yAxisIndex || 0,
    smooth: props.smooth,
    stack: item.stack || undefined,
    areaStyle: item.area ? { opacity: 0.15 } : undefined,
    symbolSize: item.type === "scatter" ? 8 : 4,
    data: item.data || []
  }))
}));
<\/script>

<style scoped>
.chart-lab {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  background: #fff;
}
.chart-lab__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}
.chart-lab__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.chart-lab__hint {
  font-size: 12px;
  color: #909399;
}
.chart-lab__limits {
  display: flex;
  gap: 16px;
  margin-top: 6px;
  font-size: 12px;
  color: #606266;
}
</style>
`;

const CHART_LAB_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        title: "双轴对比图",
        color: "#409eff",
        height: 320,
        smooth: true,
        showLegend: true,
        categories: ["一月", "二月", "三月", "四月", "五月", "六月"],
        series: [
          { name: "销售额（万元）", type: "bar", yAxisIndex: 0, data: [120, 182, 150, 208, 176, 240] },
          { name: "目标（万元）", type: "line", yAxisIndex: 0, area: true, data: [130, 170, 160, 200, 190, 230] },
          { name: "完成率（%）", type: "line", yAxisIndex: 1, data: [92, 107, 94, 104, 93, 104] }
        ],
        leftMin: { type: "auto", value: null, code: "" },
        leftMax: { type: "fixed", value: 260, code: "" },
        rightMin: { type: "function", value: null, code: "return Math.min(...(ctx.secondaryData || [0])) - 10;" },
        rightMax: { type: "auto", value: null, code: "" },
        rawData: {
          source: "manual",
          categories: ["一月", "二月", "三月"],
          rows: [
            { name: "销售额（万元）", type: "bar", data: [120, 182, 150] },
            { name: "完成率（%）", type: "line", data: [92, 107, 94] }
          ]
        }
      }
    },
    propConfigs: [
      {
        name: "title",
        label: "标题",
        type: "input",
        defaultValue: "双轴对比图",
        placeholder: "图表标题",
        tips: "input 控件"
      },
      { name: "color", label: "主色", type: "color", defaultValue: "#409eff", tips: "color 控件：十六进制色值" },
      { name: "height", label: "高度", type: "number", defaultValue: 320, min: 200, max: 720, step: 20, tips: "number 控件：min/max/step 三参" },
      { name: "smooth", label: "平滑曲线", type: "switch", defaultValue: true },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: true },
      {
        name: "categories",
        label: "X 轴分类",
        type: "json",
        defaultValue: ["一月", "二月", "三月", "四月", "五月", "六月"],
        tips: "json 控件：字符串数组",
        description: "X 轴刻度数据"
      },
      {
        name: "series",
        label: "数据系列",
        type: "series-config",
        defaultValue: [
          { name: "销售额（万元）", type: "bar", yAxisIndex: 0, data: [120, 182, 150, 208, 176, 240] },
          { name: "目标（万元）", type: "line", yAxisIndex: 0, area: true, data: [130, 170, 160, 200, 190, 230] },
          { name: "完成率（%）", type: "line", yAxisIndex: 1, data: [92, 107, 94, 104, 93, 104] }
        ],
        tips: "每项支持 name / type / data / yAxisIndex / area / stack",
        description: "series-config：多系列、柱线混排、面积填充、双轴归属"
      },
      {
        name: "leftMin",
        label: "左轴最小值",
        type: "y-axis-limit",
        axisIndex: 0,
        limitType: "min",
        axisName: "数量",
        defaultValue: { type: "auto", value: null, code: "" },
        tips: "自动：交给 ECharts；固定值：填数字；函数：返回数值"
      },
      {
        name: "leftMax",
        label: "左轴最大值",
        type: "y-axis-limit",
        axisIndex: 0,
        limitType: "max",
        axisName: "数量",
        defaultValue: { type: "fixed", value: 260, code: "" },
        tips: "固定值模式：输入 260 后左轴上限即为 260"
      },
      {
        name: "rightMin",
        label: "右轴最小值",
        type: "y-axis-limit",
        axisIndex: 1,
        limitType: "min",
        axisName: "占比",
        defaultValue: { type: "function", value: null, code: "return Math.min(...(ctx.secondaryData || [0])) - 10;" },
        tips: "函数模式：入参 ctx 含 primaryData / secondaryData / props / seriesConfig",
        description: "函数返回值直接作为右轴下限"
      },
      {
        name: "rightMax",
        label: "右轴最大值",
        type: "y-axis-limit",
        axisIndex: 1,
        limitType: "max",
        axisName: "占比",
        defaultValue: { type: "auto", value: null, code: "" }
      },
      {
        name: "rawData",
        label: "结构化数据",
        type: "json",
        defaultValue: {
          source: "manual",
          categories: ["一月", "二月", "三月"],
          rows: [
            { name: "销售额（万元）", type: "bar", data: [120, 182, 150] },
            { name: "完成率（%）", type: "line", data: [92, 107, 94] }
          ]
        },
        tips: "json 控件：对象可嵌套，用于演示结构化配置",
        description: "categories 为空时回退读取 rawData.categories"
      }
    ],
    eventConfigs: [],
    methods: [{ name: "getOption", label: "读取图表配置", description: "返回当前 ECharts option" }]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "chart-lab",
  name: "图表参数全览",
  code: "chart-lab",
  description:
    "series-config 多系列 / 柱线混排 / 面积 / 双轴归属，y-axis-limit 自动-固定值-函数三种模式（左轴 max、右轴 min），json 结构化数据。",
  meta: CHART_LAB_META,
  sourcePc: CHART_LAB_SOURCE,
  sourceMobile: ""
};

export default example;
