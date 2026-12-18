/**
 * 流程流转记录（处理意见）的纯逻辑。
 *
 * PC 的 FlowRecordList 与移动端处理意见列表共用：记录行整形、待办停留时长文案、
 * 富文本/纯文本判定与意见判空口径完全一致。
 */
import { sanitizeHtml } from "@/utils/sanitizeHtml";

/** 展示停留时长的动作（任务完成类：从上一动作到本次动作的等待即该环节待办停留） */
export const DURATION_ACTIONS = new Set([
  "approve",
  "reject",
  "transfer",
  "addSign",
  "void",
  "auto_pass",
  "auto_reject",
  "submit",
  "submit_first"
]);

/** 富文本判定：含常见富文本标签走标准排版；无标签为存量纯文本，用 pre-wrap 保留换行 */
const RICH_COMMENT_RE = /<(?:p|div|br|span|img|table|ul|ol|li|h[1-6]|strong|em|a|blockquote|video|audio|pre|code)[\s/>]/i;

/** 记录行展示模型（泛微版式：接收人独立行，时间行尾声 [节点名 / 动作] 标签） */
export interface FlowRecordItem {
  id: string;
  operatorId: string;
  userName: string;
  operatorDept: string;
  commentHtml: string;
  richComment: boolean;
  targets: { id: string; name: string }[];
  time: string;
  duration: string;
  tagText: string;
}

/**
 * 待办停留时长文本化（毫秒 → 天/小时/分钟）。
 *
 * @param ms 毫秒数
 * @returns 时长展示文本（不足 1 分钟返回"不足1分钟"）
 */
export function formatFlowDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "不足1分钟";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}天`);
  if (hours > 0) parts.push(`${hours}小时`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}分钟`);
  return parts.join("");
}

/** 意见是否为富文本（含富文本标签）；false 表示存量纯文本，展示时保留换行 */
export function isRichRecordComment(comment?: string | null): boolean {
  return !!comment && RICH_COMMENT_RE.test(comment);
}

/**
 * 处理意见文本化判空：空富文本（`<p><br></p>`、`<p>&nbsp;</p>` 等）文本化后为空视为未填；
 * 仅含图片/表格等媒体（无文字）不算空。批准一键提交、退回/作废必填校验与清空判断共用。
 *
 * @param html 富文本 HTML（或存量纯文本）
 * @returns 规范化的意见：未填写返回 undefined，否则原样返回
 */
export function normalizeFlowComment(html?: string | null): string | undefined {
  const raw = (html ?? "").trim();
  if (!raw) return undefined;
  const text = raw
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;?/gi, " ")
    .replace(/&#160;/g, " ")
    .trim();
  if (!text && !/<img|<table|<video|<audio/i.test(raw)) return undefined;
  return raw;
}

/**
 * 记录行数据整形。
 *
 * @param r 后端记录行
 * @returns 展示行（意见已消毒，媒体标签保留）
 */
export function toFlowRecordItem(r: FlowRecord): FlowRecordItem {
  const actionLabel = r.actionLabel || r.action || "";
  const nodeName = r.nodeName ?? "";
  const comment = r.comment ?? "";
  const duration =
    r.durationMillis != null && r.action && DURATION_ACTIONS.has(r.action) ? formatFlowDuration(r.durationMillis) : "";
  return {
    id: r.id,
    operatorId: r.operatorId ?? "",
    userName: r.operatorName || "系统",
    operatorDept: r.operatorDept ?? "",
    commentHtml: comment ? sanitizeHtml(comment) : "",
    richComment: isRichRecordComment(comment),
    targets: (r.targetNames ?? []).map((name, i) => ({ id: r.targetIds?.[i] ?? "", name })),
    time: r.createTime ?? "",
    duration,
    tagText: nodeName ? `${nodeName} / ${actionLabel}` : actionLabel
  };
}
