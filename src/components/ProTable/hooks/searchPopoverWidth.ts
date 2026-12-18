import type { ColumnProps } from "@/components/ProTable/interface";

/**
 * 查询弹层宽度按列内控件定档，不用统一宽度：
 * - 默认 264：其余控件宽度都是 100%，跟随弹层自适应，够用
 * - 300：EP 原生自带 300~350 的日期类范围控件（daterange 350 / monthrange 300 / quarterrange 300）
 * - 340：EP 原生 400 的 datetimerange，要装下两段「日期 + 时间」文本
 *
 * 弹层左右内边距由 el-popover 提供（12px × 2），控件实际可用宽 = 档位 − 24。
 */
const DEFAULT_WIDTH = 264;
const DATE_RANGE_WIDTH = 300;
const DATETIME_RANGE_WIDTH = 340;

const DATE_RANGE_TYPES = ["daterange", "monthrange", "quarterrange"];
const DATETIME_RANGE_TYPES = ["datetimerange"];

/** 一组查询列所需的弹层宽度（多列取最宽的一档） */
export const resolvePopoverWidth = (columns: ColumnProps<object>[]): number => {
  let width = DEFAULT_WIDTH;
  for (const column of columns) {
    const search = column.search;
    // 只有日期选择器这一族带固定宽，其它控件一律 100% 自适应
    if (search?.el !== "date-picker") continue;
    const type = search.props?.type;
    if (DATETIME_RANGE_TYPES.includes(type)) width = Math.max(width, DATETIME_RANGE_WIDTH);
    else if (DATE_RANGE_TYPES.includes(type)) width = Math.max(width, DATE_RANGE_WIDTH);
  }
  return width;
};
