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
    tooltip: { trigger: "item" },
    animation: false,
    series: [
      {
        type: "sankey",
        orient: p.value.orient || "horizontal",
        nodeWidth: p.value.nodeWidth ?? 20,
        nodeGap: p.value.nodeGap ?? 8,
        layoutIterations: p.value.layoutIterations ?? 32,
        data: primaryData.value,
        links: secondaryData.value,
        emphasis: { focus: "adjacency" },
        label: { show: p.value.showLabel !== false, position: p.value.labelPosition || "left" },
        lineStyle: { color: p.value.lineColor || "gradient", curveness: p.value.curveness ?? 0.5 },
        animation: false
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
