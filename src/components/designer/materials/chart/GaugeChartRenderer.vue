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
    tooltip: { formatter: "{b}: {c}%" },
    series: [
      {
        type: "gauge",
        startAngle: p.value.startAngle ?? 225,
        endAngle: p.value.endAngle ?? -45,
        min: p.value.min ?? 0,
        max: p.value.max ?? 100,
        splitNumber: p.value.splitNumber ?? 10,
        pointer: { show: p.value.showPointer !== false, width: p.value.pointerWidth ?? 6 },
        progress: { show: p.value.progressShow ?? false },
        detail: { formatter: p.value.detailFormatter || "{value}%", fontSize: p.value.detailFontSize ?? 16 },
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
