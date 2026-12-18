<template>
  <div ref="chartRef" class="chart-renderer" :style="chartStyle">
    <ChartLoadingMask :loading="loading" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { useChartInit, resolveYAxisLimit, buildTitleOption, resolveChartHeight } from "./useChart";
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

const { primaryData, secondaryData, resolvedSeriesData, loading, fetchData, getData, setData, setLoading, getLoading } =
  useChartInit(
    chartRef,
    () => {
      // 解析多系列配置
      let seriesList: any[];
      let legendNames: string[] = [];

      try {
        const rawConfig = p.value.seriesConfig;
        const config = typeof rawConfig === "string" ? JSON.parse(rawConfig || "[]") : rawConfig;
        if (Array.isArray(config) && config.length > 0) {
          // 多系列模式
          seriesList = config.map((s: any, i: number) => {
            // 根据数据来源选择数据源
            let seriesData: any[];
            if (s.dataSource === "api") {
              // 接口数据模式：只使用已解析的接口数据
              seriesData = Array.isArray(resolvedSeriesData.value[i]) ? resolvedSeriesData.value[i] : [];
            } else {
              // 静态数据模式：使用静态数据，回退到 primaryData
              seriesData = Array.isArray(s.data) ? s.data : primaryData.value;
            }
            return {
              name: s.name || `系列${i + 1}`,
              type: s.type && s.type !== "follow" ? s.type : "line",
              data: seriesData,
              smooth: s.smooth ?? p.value.smooth ?? false,
              step: s.step || p.value.step || undefined,
              showSymbol: s.showSymbol ?? p.value.showSymbol ?? true,
              symbol: s.symbol || p.value.symbol || "circle",
              symbolSize: s.symbolSize ?? p.value.symbolSize ?? 8,
              areaStyle: s.areaStyle || (p.value.showArea ? {} : undefined),
              stack: s.stack || undefined,
              yAxisIndex: s.yAxisIndex ?? 0,
              lineStyle: {
                // 颜色为空时不设置（undefined），ECharts 自动分配系列色（与点颜色一致）；空字符串会被视为无效颜色渲染为黑色
                color: s.color || s.lineColor || p.value.lineColor || undefined,
                width: s.lineWidth ?? p.value.lineWidth ?? 2,
                type: s.lineType || p.value.lineType || "solid"
              },
              label: {
                show: s.showLabel ?? p.value.showLabel ?? false,
                position: s.labelPosition || p.value.labelPosition || "top"
              },
              markPoint:
                s.showMarkPoint || p.value.showMarkPoint
                  ? {
                      data: [
                        { type: "max", name: "最大值" },
                        { type: "min", name: "最小值" }
                      ]
                    }
                  : undefined,
              markLine:
                s.showMarkLine || p.value.showMarkLine
                  ? {
                      data: [{ type: "average", name: "平均值" }]
                    }
                  : undefined
            };
          });
          legendNames = seriesList.map((s: any) => s.name);
        } else {
          // 单系列模式（向后兼容）
          throw "fallback";
        }
      } catch {
        // 单系列向后兼容
        seriesList = [
          {
            name: p.value.seriesName || "系列1",
            type: "line",
            data: primaryData.value,
            smooth: p.value.smooth ?? false,
            step: p.value.step || undefined,
            showSymbol: p.value.showSymbol ?? true,
            symbol: p.value.symbol || "circle",
            symbolSize: p.value.symbolSize ?? 8,
            areaStyle: p.value.showArea ? {} : undefined,
            lineStyle: {
              // 颜色为空时不设置（undefined），ECharts 自动分配系列色
              color: p.value.lineColor || undefined,
              width: p.value.lineWidth ?? 2,
              type: p.value.lineType || "solid"
            },
            label: {
              show: p.value.showLabel ?? false,
              position: p.value.labelPosition || "top"
            },
            markPoint: p.value.showMarkPoint
              ? {
                  data: [
                    { type: "max", name: "最大值" },
                    { type: "min", name: "最小值" }
                  ]
                }
              : undefined,
            markLine: p.value.showMarkLine
              ? {
                  data: [{ type: "average", name: "平均值" }]
                }
              : undefined
          }
        ];
        legendNames = [p.value.seriesName || "系列1"];
      }

      // 双Y轴支持
      const hasDualYAxis = p.value.enableDualYAxis;

      // 解析 seriesConfig 用于函数上下文
      let parsedSeriesConfig: any[] = [];
      try {
        const raw = p.value.seriesConfig;
        const parsed = typeof raw === "string" ? JSON.parse(raw || "[]") : raw;
        if (Array.isArray(parsed)) parsedSeriesConfig = parsed;
      } catch {
        /* ignore */
      }

      // 构建图表上下文（传给 Y 轴界限函数）
      const chartCtx = {
        primaryData: primaryData.value,
        secondaryData: secondaryData.value,
        resolvedSeriesData: resolvedSeriesData.value,
        props: p.value,
        axisIndex: 0,
        seriesConfig: parsedSeriesConfig
      };

      // 解析 Y 轴上下限
      const yAxisMin = resolveYAxisLimit(p.value.yAxisMinConfig, chartCtx);
      const yAxisMax = resolveYAxisLimit(p.value.yAxisMaxConfig, chartCtx);
      const yAxis2Min = resolveYAxisLimit(p.value.yAxis2MinConfig, { ...chartCtx, axisIndex: 1 });
      const yAxis2Max = resolveYAxisLimit(p.value.yAxis2MaxConfig, { ...chartCtx, axisIndex: 1 });

      const yAxisConfig = hasDualYAxis
        ? [
            { type: "value", name: p.value.yAxisName || "", scale: p.value.yAxisScale ?? false, min: yAxisMin, max: yAxisMax },
            { type: "value", name: p.value.yAxis2Name || "", scale: p.value.yAxis2Scale ?? false, min: yAxis2Min, max: yAxis2Max }
          ]
        : {
            type: "value",
            scale: p.value.yAxisScale ?? false,
            min: yAxisMin,
            max: yAxisMax
          };

      return {
        title: buildTitleOption(p.value.title, p.value),
        tooltip: { trigger: "axis" },
        legend: p.value.showLegend ? { data: legendNames } : undefined,
        xAxis: {
          type: p.value.xAxisType || "category",
          data: secondaryData.value
        },
        yAxis: yAxisConfig,
        dataZoom: p.value.showDataZoom ? [{ type: "slider" }] : undefined,
        series: seriesList
      };
    },
    () => isDesign.value,
    {
      props,
      defaultPrimaryData: [],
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
