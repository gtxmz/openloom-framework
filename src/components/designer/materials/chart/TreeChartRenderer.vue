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
    tooltip: { trigger: "item" },
    series: [
      {
        type: "tree",
        data: primaryData.value,
        top: "10%",
        bottom: "10%",
        layout: p.value.layout || "orthogonal",
        orient: p.value.orient || "LR",
        label: { show: p.value.showLabel !== false, position: "left", verticalAlign: "middle", align: "right" },
        leaves: { label: { position: "right", verticalAlign: "middle", align: "left" } },
        expandAndCollapse: p.value.expandAndCollapse ?? false,
        initialTreeDepth: p.value.initialTreeDepth ?? -1,
        symbol: p.value.symbol || "circle",
        symbolSize: p.value.symbolSize ?? 10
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
