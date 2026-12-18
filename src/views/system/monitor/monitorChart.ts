import type { ECOption } from "@/components/ECharts/config";

/**
 * 系统监控趋势图配置（实时看板与历史抽屉共用）
 */
export interface MonitorChartPoint {
  /** 时间戳（毫秒） */
  time: number;
  /** CPU使用率（%） */
  cpuUsage: number;
  /** 内存使用率（%） */
  memUsage: number;
  /** 磁盘使用率（%） */
  diskUsage: number;
  /** 堆已用（MB） */
  heapMb: number;
  /** 非堆已用（MB） */
  nonHeapMb: number;
  /** 元空间已用（MB） */
  metaspaceMb: number;
  /** GC次数增量（与上一点之间的新增次数） */
  gcCount: number;
  /** GC耗时增量（毫秒，与上一点之间的新增耗时） */
  gcTime: number;
  /** 老年代/Full GC次数增量（与上一点之间的新增次数） */
  oldGcCount: number;
  /** 老年代/Full GC耗时增量（毫秒，与上一点之间的新增耗时） */
  oldGcTime: number;
}

const timeAxis = () => ({
  type: "time" as const,
  axisLabel: { formatter: "{HH}:{mm}", hideOverlap: true }
});

/** 资源使用率：CPU / 内存 / 磁盘 */
export const buildResourceOption = (points: MonitorChartPoint[]): ECOption => ({
  animation: false,
  tooltip: { trigger: "axis" },
  legend: { top: 0 },
  grid: { left: 56, right: 24, top: 36, bottom: 36 },
  xAxis: timeAxis(),
  yAxis: { type: "value", min: 0, max: 100, axisLabel: { formatter: "{value}%" } },
  series: [
    { name: "CPU", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.cpuUsage]) },
    { name: "内存", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.memUsage]) },
    { name: "磁盘", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.diskUsage]) }
  ]
});

/** 内存分布：堆 / 非堆 / 元空间（MB） */
export const buildMemoryOption = (points: MonitorChartPoint[]): ECOption => ({
  animation: false,
  tooltip: { trigger: "axis" },
  legend: { top: 0 },
  grid: { left: 64, right: 24, top: 36, bottom: 36 },
  xAxis: timeAxis(),
  yAxis: { type: "value", min: 0, axisLabel: { formatter: "{value} MB" } },
  series: [
    { name: "堆已用", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.heapMb]) },
    { name: "非堆已用", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.nonHeapMb]) },
    { name: "元空间已用", type: "line", showSymbol: false, smooth: true, data: points.map(p => [p.time, p.metaspaceMb]) }
  ]
});

/** GC：相邻采样间隔内的新增次数与耗时双轴（累计值不画） */
export const buildGcOption = (points: MonitorChartPoint[]): ECOption => ({
  animation: false,
  tooltip: { trigger: "axis" },
  legend: { top: 0, itemGap: 18 },
  grid: { left: 58, right: 66, top: 48, bottom: 36 },
  xAxis: timeAxis(),
  yAxis: [
    {
      type: "value",
      name: "次数",
      nameLocation: "middle",
      nameGap: 36,
      nameRotate: 90,
      nameTextStyle: { color: "#909399" },
      min: 0,
      minInterval: 1
    },
    {
      type: "value",
      name: "耗时(ms)",
      nameLocation: "middle",
      nameGap: 44,
      nameRotate: 90,
      nameTextStyle: { color: "#909399" },
      min: 0,
      splitNumber: 3
    }
  ],
  series: [
    { name: "GC次数", type: "line", yAxisIndex: 0, showSymbol: false, data: points.map(p => [p.time, p.gcCount]) },
    {
      name: "Full GC次数",
      type: "line",
      yAxisIndex: 0,
      showSymbol: false,
      data: points.map(p => [p.time, p.oldGcCount])
    },
    { name: "GC耗时", type: "line", yAxisIndex: 1, showSymbol: false, data: points.map(p => [p.time, p.gcTime]) }
  ]
});
