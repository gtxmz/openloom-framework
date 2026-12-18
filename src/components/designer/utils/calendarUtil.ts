/**
 * 日历图数据生成工具
 * 用于在组件拖拽创建时生成初始日历数据，避免渲染时动态生成（幽灵数据）
 */

/** 生成指定年份的日历示例数据（3个月，每月7天） */
export function generateCalendarData(year: number | string): [string, number][] {
  const data: [string, number][] = [];
  const y = Number(year) || new Date().getFullYear();
  for (let m = 0; m < 3; m++) {
    for (let d = 1; d <= 7; d++) {
      const date = new Date(Date.UTC(y, m, d)).toISOString().split("T")[0];
      data.push([date, Math.floor(Math.random() * 1000)]);
    }
  }
  return data;
}
