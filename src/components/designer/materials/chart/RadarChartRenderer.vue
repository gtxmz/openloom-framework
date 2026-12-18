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

const { primaryData, secondaryData, loading, fetchData, getData, setData, setLoading, getLoading } = useChartInit(
  chartRef,
  () => ({
    title: buildTitleOption(p.value.title, p.value),
    tooltip: {},
    legend: p.value.showLegend !== false ? { bottom: 0 } : undefined,
    radar: { indicator: secondaryData.value, shape: p.value.radarShape || "polygon" },
    series: [
      {
        type: "radar",
        data: primaryData.value,
        areaStyle: p.value.showArea ? {} : undefined,
        symbol: p.value.symbol || "circle",
        symbolSize: p.value.symbolSize ?? 6,
        lineStyle: { width: p.value.lineWidth ?? 2 },
        label: { show: p.value.showLabel ?? false }
      }
    ]
  }),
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
