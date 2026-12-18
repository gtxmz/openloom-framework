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
  () => ({
    title: buildTitleOption(p.value.title, p.value),
    tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
    legend: p.value.showLegend !== false ? { bottom: 0 } : undefined,
    series: [
      {
        type: "funnel",
        left: "10%",
        width: "80%",
        top: 60,
        bottom: 40,
        sort: p.value.sort || "descending",
        orient: p.value.orient || "vertical",
        gap: p.value.gap ?? 2,
        align: p.value.funnelAlign || "center",
        label: { show: p.value.showLabel ?? true, position: p.value.labelPosition || "inside" },
        data: primaryData.value
      }
    ]
  }),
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
