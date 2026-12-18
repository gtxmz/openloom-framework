<template>
  <div ref="chartRef" class="chart-renderer" :style="chartStyle">
    <ChartLoadingMask :loading="loading" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { useChartInit, buildTitleOption, resolveChartHeight } from "./useChart";
import { useCurrentDevice } from "../../hooks/useDesigner";
import ChartLoadingMask from "./ChartLoadingMask.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: string;
  modelValue?: any;
  eventHandlers?: Record<string, Function>;
  style?: Record<string, any>;
}>();

const chartRef = ref<HTMLElement | null>(null);
const p = computed(() => props.schema.props || {});

const currentDevice = useCurrentDevice();
const chartStyle = computed(() => ({
  width: p.value.width || "100%",
  height: resolveChartHeight(p.value, currentDevice.value)
}));

const { primaryData, loading, fetchData, getData, setData, setLoading, getLoading } = useChartInit(
  chartRef,
  () => {
    const itemStyle: Record<string, any> = {};
    if (p.value.pointColor) itemStyle.color = p.value.pointColor;
    if ((p.value.opacity ?? 1) !== 1) itemStyle.opacity = p.value.opacity;
    const series: Record<string, any> = {
      name: p.value.seriesName || "系列1",
      type: "scatter",
      data: primaryData.value,
      symbolSize: p.value.symbolSize ?? 10,
      symbol: p.value.symbol || "circle",
      label: { show: p.value.showLabel === true },
      itemStyle,
      markLine: p.value.showMarkLine ? { data: [{ type: "average" }] } : undefined
    };
    return {
      title: buildTitleOption(p.value.title, p.value),
      tooltip: { trigger: "item" },
      legend: p.value.showLegend ? { data: [p.value.seriesName || "系列1"] } : undefined,
      xAxis: { type: "value", name: p.value.xAxisName || undefined },
      yAxis: { type: "value", name: p.value.yAxisName || undefined },
      dataZoom: p.value.showDataZoom ? [{ type: "slider" }, { type: "slider", yAxisIndex: 0 }] : undefined,
      series: [series]
    };
  },
  () => props.mode === "design",
  {
    props,
    defaultPrimaryData: p.value.seriesData ?? []
  },
  props.eventHandlers
);

defineExpose({
  fetchData,
  getData,
  setData,
  setLoading,
  getLoading
});
</script>

<style scoped>
.chart-renderer {
  position: relative;
  min-height: 200px;
}
</style>
