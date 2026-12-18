<template>
  <div class="chart-placeholder" :style="placeholderStyle">
    <div class="chart-placeholder__inner">
      <svg class="chart-placeholder__icon" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- 折线图图标 -->
        <path d="M6 38V10" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path d="M6 38H42" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path
          d="M10 30L18 20L26 26L38 12"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle cx="10" cy="30" r="2.5" fill="currentColor" />
        <circle cx="18" cy="20" r="2.5" fill="currentColor" />
        <circle cx="26" cy="26" r="2.5" fill="currentColor" />
        <circle cx="38" cy="12" r="2.5" fill="currentColor" />
      </svg>
      <span class="chart-placeholder__label">{{ title }}</span>
      <span class="chart-placeholder__type">{{ chartTypeName }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    title?: string;
    chartType?: string;
    width?: string;
    height?: string;
  }>(),
  {
    title: "图表",
    chartType: "chart",
    width: "100%",
    height: "400px"
  }
);

const chartTypeNames: Record<string, string> = {
  lineChart: "折线图",
  barChart: "柱状图",
  pieChart: "饼图",
  scatterChart: "散点图",
  candlestickChart: "K线图",
  radarChart: "雷达图",
  treeChart: "树图",
  sankeyChart: "桑基图",
  funnelChart: "漏斗图",
  gaugeChart: "仪表盘",
  calendarChart: "日历图"
};

const chartTypeName = computed(() => chartTypeNames[props.chartType] || "图表");

const placeholderStyle = computed(() => ({
  width: props.width,
  height: props.height
}));
</script>

<style scoped>
.chart-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed #d0d5dd;
  border-radius: 6px;
  background: linear-gradient(135deg, #f8f9fb 0%, #f0f2f5 100%);
  min-height: 120px;
  user-select: none;
  pointer-events: none;
}

.chart-placeholder__inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  opacity: 0.55;
}

.chart-placeholder__icon {
  width: 40px;
  height: 40px;
  color: #909399;
}

.chart-placeholder__label {
  font-size: 14px;
  font-weight: 500;
  color: #606266;
}

.chart-placeholder__type {
  font-size: 12px;
  color: #909399;
}
</style>
