import type { MonitorChartPoint } from "./monitorChart";

/**
 * 系统监控数值格式化与时间解析（实时看板与历史抽屉共用）
 */
export const toNumber = (value?: number | string | null): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

/** 后端本地时间（"yyyy-MM-dd HH:mm:ss" 或 ISO）转时间戳 */
export const parseDate = (value?: string | null): number => {
  if (!value) return NaN;
  return Date.parse(value.includes("T") ? value : value.replace(" ", "T"));
};

/** 百分比：非法值按 0，结果限制在 0~100，保留一位小数 */
export const pct = (value?: number | string | null): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num * 10) / 10));
};

export const formatBytes = (value?: number | string | null): string => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let size = num;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }
  return index === 0 || size >= 100 ? `${Math.round(size)} ${units[index]}` : `${size.toFixed(1)} ${units[index]}`;
};

export const formatDuration = (millis?: number | string | null): string => {
  const seconds = Math.floor(toNumber(millis) / 1000);
  if (seconds <= 0) return "—";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天${hours}小时`;
  if (hours > 0) return `${hours}小时${minutes}分`;
  return `${minutes}分钟`;
};

/**
 * 快照/曲线点转图表点：时间取服务端时间戳，字节统一换算成 MB
 * <p>GC 两个字段取与上一点的差值（累计值只在指标卡与明细表展示），首点无前值按 0；计数器回退（应用重启）也按 0</p>
 *
 * @param item 当前采样点
 * @param prev 上一个采样点，缺省表示首点
 * @returns 图表点
 */
export const toChartPoint = (
  item: MonitorSnapshot | MonitorSeriesPoint,
  prev?: MonitorSnapshot | MonitorSeriesPoint
): MonitorChartPoint => ({
  time: toNumber(item.timeMillis) || parseDate(item.time),
  cpuUsage: pct(item.cpuUsage),
  memUsage: pct(item.memUsage),
  diskUsage: pct(item.diskUsage),
  heapMb: Math.round(toNumber(item.heapUsed) / 1048576),
  nonHeapMb: Math.round(toNumber(item.nonHeapUsed) / 1048576),
  metaspaceMb: Math.round(toNumber(item.metaspaceUsed) / 1048576),
  gcCount: prev ? Math.max(0, Math.round(toNumber(item.gcCount) - toNumber(prev.gcCount))) : 0,
  gcTime: prev ? Math.max(0, Math.round(toNumber(item.gcTime) - toNumber(prev.gcTime))) : 0,
  oldGcCount: prev ? Math.max(0, Math.round(toNumber(item.oldGcCount) - toNumber(prev.oldGcCount))) : 0,
  oldGcTime: prev ? Math.max(0, Math.round(toNumber(item.oldGcTime) - toNumber(prev.oldGcTime))) : 0
});
