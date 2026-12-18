/**
 * 业务列表导出的前端契约收敛（PC 端）。
 *
 * 导出已改为异步任务：提交后由后端后台生成文件，前端在导出设置弹窗内轮询「已处理行数」，
 * 完成后从本人导出历史下载（window.open 直下数据流，不经 axios 内存）：
 * - 导出方案由组件属性面板绑定（exportPlanIds），列表未绑定任何导出方案时不显示导出按钮；
 * - 导出列以本次勾选为准（初值取方案 exportColumns，为空导出全部可导出字段），后端请求列优先于方案列；
 * - 行数上限不下发具体平台值，由后端取「平台上限、方案上限与请求上限的较小值」，超限报错而不截断；
 * - 查询条件以本次导出设置为准（初值取列表当前条件），平台注入条件原样透传；
 * - 下载地址必须拼 API 基址（window.open 不经 axios 实例），缺失时会得到同源相对路径而 404。
 */

import { getEnv } from "@/config/env";

/**
 * 生成导出文件下载地址（GET 新窗口直下数据流）。
 *
 * 与 http 实例不同，window.open 不经过 axios baseURL，故此处显式拼 VITE_API_URL；
 * 后端接口为任务化后的 /bizData/exportDownload，仅任务发起人本人可下载。
 *
 * @param taskId 导出任务ID（本人已完成任务）
 * @returns 可直接交给 window.open 的完整地址
 */
export function buildExportDownloadUrl(taskId: string): string {
  const base = (getEnv("VITE_API_URL") as string) || "";
  return `${base}/bizData/exportDownload?taskId=${encodeURIComponent(String(taskId))}`;
}

/**
 * 生成导出文件名：业务/模型名 + 时间戳
 *
 * @param name 业务或模型显示名（为空时用「数据」）
 * @returns 形如「订单_20261029153012.xlsx」
 */
export function buildExportFileName(name?: string): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${(name || "数据").replace(/[\\/:*?"<>|]/g, "_")}_${stamp}.xlsx`;
}
