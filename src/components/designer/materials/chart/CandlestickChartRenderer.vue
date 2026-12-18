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

const isDesign = computed(() => props.mode === "design");
const chartRef = ref<HTMLElement | null>(null);
const p = computed(() => props.schema.props || {});

const currentDevice = useCurrentDevice();
const chartStyle = computed(() => ({
  width: p.value.width || "100%",
  height: resolveChartHeight(p.value, currentDevice.value)
}));

function calcMA(data: any[][], day: number): (string | number)[] {
  const result: (string | number)[] = [];
  for (let i = 0; i < data.length; i++) {
    if (i < day - 1) {
      result.push("-");
      continue;
    }
    let sum = 0;
    for (let j = 0; j < day; j++) sum += data[i - j][1];
    result.push(+(sum / day).toFixed(2));
  }
  return result;
}

const { primaryData, secondaryData, loading, fetchData, getData, setData, setLoading, getLoading } = useChartInit(
  chartRef,
  () => {
    const series: any[] = [
      {
        type: "candlestick",
        data: primaryData.value,
        ...(p.value.upColor || p.value.downColor
          ? {
              itemStyle: {
                ...(p.value.upColor ? { color: p.value.upColor } : {}),
                ...(p.value.downColor ? { color0: p.value.downColor } : {})
              }
            }
          : {}),
        ...(p.value.showMarkLine
          ? {
              markLine: { data: [{ type: "average", name: "均值" }] }
            }
          : {})
      }
    ];
    if (p.value.showMA5 && Array.isArray(primaryData.value) && primaryData.value.length > 0) {
      series.push({
        type: "line",
        data: calcMA(primaryData.value, 5),
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 1 }
      });
    }
    return {
      title: buildTitleOption(p.value.title, p.value),
      tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
      xAxis: { type: "category", data: secondaryData.value },
      yAxis: { type: "value", scale: p.value.yAxisScale !== false },
      ...(p.value.showDataZoom ? { dataZoom: [{ type: "inside" }, { type: "slider" }] } : {}),
      series
    };
  },
  () => isDesign.value,
  {
    props,
    defaultPrimaryData: p.value.seriesData ?? [],
    defaultSecondaryData: p.value.xAxisData ?? []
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
