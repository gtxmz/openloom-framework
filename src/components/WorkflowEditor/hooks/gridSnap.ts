/**
 * 画布坐标吸附：以网格尺寸为单位对齐节点位置。
 */

/**
 * 坐标吸附到最近的网格点
 *
 * @param value 坐标值
 * @param size  网格尺寸；不传（或非正数）时原样返回（工作流编辑器保持无吸附）
 * @returns 吸附后的坐标
 */
export const snapCoord = (value: number, size?: number): number =>
  size && size > 0 ? Math.round(value / size) * size : value;
