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

const { primaryData, loading, fetchData, getData, setData, setLoading, getLoading } = useChartInit(
  chartRef,
  () => {
    const inner = p.value.innerRadius ?? 0;
    const outer = p.value.outerRadius ?? 65;
    const legendPos = p.value.legendPosition || "bottom";
    return {
      title: buildTitleOption(p.value.title, p.value),
      tooltip: { trigger: "item" },
      legend: p.value.showLegend !== false ? { [legendPos]: 0 } : undefined,
      series: [
        {
          type: "pie",
          radius: inner > 0 ? [`${inner}%`, `${outer}%`] : `${outer}%`,
          roseType: p.value.roseType ? "area" : false,
          label: { show: p.value.showLabel ?? true, position: p.value.labelPosition || "outside" },
          labelLine: { show: p.value.showLabelLine ?? true },
          emphasis: { scale: p.value.emphasisScale ?? true },
          data: primaryData.value
        }
      ]
    };
  },
  () => isDesign.value,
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
