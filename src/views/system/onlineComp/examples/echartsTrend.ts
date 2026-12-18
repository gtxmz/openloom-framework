import type { OnlineCompExample } from "./types";

const ECHARTS_TREND_SOURCE = `<template>
  <div class="trend-card">
    <div class="trend-card__header">
      <span class="trend-card__title">{{ title }}</span>
      <span class="trend-card__tag">{{ chartType === "bar" ? "柱状图" : "折线图" }}</span>
    </div>
    <ECharts :option="option" :height="height" />
  </div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  title: { type: String, default: "访问趋势" },
  chartType: { type: String, default: "line" },
  color: { type: String, default: "#409eff" },
  categories: { type: Array, default: () => [] },
  series: { type: [Array, String], default: () => [] },
  smooth: { type: Boolean, default: true },
  showLegend: { type: Boolean, default: true },
  maxValue: { type: Object, default: () => ({ type: "auto", value: null, code: "" }) },
  height: { type: Number, default: 300 }
});

const palette = ["#409eff", "#67c23a", "#e6a23c", "#f56c6c", "#909399"];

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

const axisMax = computed(() => {
  const conf = props.maxValue;
  if (conf && conf.type === "fixed" && typeof conf.value === "number") return conf.value;
  return undefined;
});

const option = computed(() => ({
  color: [props.color].concat(palette.slice(1)),
  tooltip: { trigger: "axis" },
  legend: { show: props.showLegend, top: 0 },
  grid: { left: 12, right: 16, top: props.showLegend ? 36 : 16, bottom: 8, containLabel: true },
  xAxis: {
    type: "category",
    boundaryGap: props.chartType === "bar",
    data: props.categories
  },
  yAxis: { type: "value", max: axisMax.value },
  series: seriesList.value.map((item, index) => ({
    name: item.name || "系列" + (index + 1),
    type: item.type === "bar" || item.type === "line" ? item.type : props.chartType,
    smooth: props.smooth,
    areaStyle: props.chartType === "line" && item.area !== false ? { opacity: 0.08 } : undefined,
    data: item.data || []
  }))
}));
<\/script>

<style scoped>
.trend-card {
  padding: 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fff;
}
.trend-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}
.trend-card__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.trend-card__tag {
  padding: 1px 8px;
  border-radius: 10px;
  background: #ecf5ff;
  font-size: 12px;
  color: #409eff;
}
</style>
`;

const ECHARTS_TREND_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        title: "访问趋势",
        chartType: "line",
        color: "#409eff",
        height: 300,
        smooth: true,
        showLegend: true,
        categories: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
        maxValue: { type: "fixed", value: 260, code: "" },
        series: [
          { name: "访问量", data: [120, 200, 150, 80, 70, 110, 130] },
          { name: "下单量", data: [60, 90, 80, 40, 35, 55, 70] }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "访问趋势" },
      {
        name: "chartType",
        label: "图表类型",
        type: "radio",
        defaultValue: "line",
        options: [
          { label: "折线图", value: "line" },
          { label: "柱状图", value: "bar" }
        ]
      },
      { name: "color", label: "主色", type: "color", defaultValue: "#409eff" },
      { name: "categories", label: "X 轴分类", type: "json", description: "字符串数组，长度与系列数据一致" },
      {
        name: "series",
        label: "数据系列",
        type: "series-config",
        defaultValue:
          '[{"name":"访问量","data":[120,200,150,80,70,110,130]},{"name":"下单量","data":[60,90,80,40,35,55,70]}]',
        description: "每项支持 name / data / type（line 或 bar）/ area"
      },
      { name: "smooth", label: "平滑曲线", type: "switch", defaultValue: true },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: true },
      {
        name: "maxValue",
        label: "Y 轴上限",
        type: "y-axis-limit",
        axisIndex: 0,
        limitType: "max",
        axisName: "数值",
        defaultValue: { type: "fixed", value: 260, code: "" },
        tips: "自动：交给 ECharts 计算；固定值：指定上限"
      },
      { name: "height", label: "图表高度", type: "number", defaultValue: 300, min: 180, max: 640, step: 20 }
    ],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "echarts-trend",
  name: "趋势图表",
  code: "echarts-trend",
  description: "PC 图表：全局 ECharts 组件 + series-config / y-axis-limit / json / color 控件。",
  meta: ECHARTS_TREND_META,
  sourcePc: ECHARTS_TREND_SOURCE,
  sourceMobile: ""
};

export default example;
