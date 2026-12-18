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
    const year = p.value.calendarYear || new Date().getFullYear();
    return {
      title: buildTitleOption(p.value.title, p.value),
      tooltip: { trigger: "item" },
      ...(p.value.showVisualMap !== false
        ? {
            visualMap: {
              min: p.value.visualMapMin ?? 0,
              max: p.value.visualMapMax ?? 1000,
              calculable: true,
              orient: "horizontal",
              left: "center",
              bottom: 0
            }
          }
        : {}),
      calendar: {
        range: String(year),
        cellSize: ["auto", p.value.cellSize ?? 13],
        orient: p.value.orient || "horizontal",
        top: 60,
        bottom: 50,
        monthLabel: {
          nameMap: ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
        },
        dayLabel: {
          nameMap: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"],
          firstDay: p.value.firstDay ?? 0
        }
      },
      series: [
        {
          type: "heatmap",
          coordinateSystem: "calendar",
          data: primaryData.value
        }
      ]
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
