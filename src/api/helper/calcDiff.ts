/**
 * 字段计算差异确认的纯逻辑（解析后端 611 载荷、拼展示文案）。
 *
 * <p>后端 611（CALC_DIFF）的 msg 字段承载 JSON：{ message, items: [{ fieldKey, trialValue, value }] }，
 * 用 JSON 承载是为了绕开业务消息的占位符格式化；这里只做解析与文案，弹窗交互由调用方决定。</p>
 */

/** 差异确认载荷（与后端 BizCalcService.assertNoDiff 同结构） */
export interface CalcDiffItem {
  /** 字段键 */
  fieldKey: string;
  /** 试算时的值 */
  trialValue?: unknown;
  /** 本次重算得到的最终值 */
  value?: unknown;
}

/** 差异确认载荷 */
export interface CalcDiffPayload {
  /** 后端给定的提示语 */
  message?: string;
  /** 逐字段差异 */
  items: CalcDiffItem[];
}

/**
 * 解析差异载荷
 *
 * @param msg 后端消息体（可能不是 JSON）
 * @returns 差异载荷；无法解析或没有差异项时返回 null
 */
export function parseCalcDiff(msg?: string): CalcDiffPayload | null {
  if (!msg) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(msg);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const payload = parsed as CalcDiffPayload;
  if (!Array.isArray(payload.items) || payload.items.length === 0) return null;
  return payload;
}

/** 值展示文案（空值显示「空」，其余按字符串/JSON 展示） */
function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "空";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

/**
 * 拼差异确认文案（逐字段列出「试算值 → 最终值」）
 *
 * @param payload 差异载荷
 * @param nameOf  字段键 → 字段名称（取不到时回退字段键）
 * @returns 可直接展示的纯文本文案
 */
export function formatCalcDiff(payload: CalcDiffPayload, nameOf?: (fieldKey: string) => string): string {
  //单行拼接：确认框按段落渲染，换行会被折叠；逐字段用分号分隔，长文本也能读通
  const lines = payload.items.map(item => {
    const label = nameOf?.(item.fieldKey) ?? item.fieldKey;
    return `${label}：试算 ${formatValue(item.trialValue)} → 最终 ${formatValue(item.value)}`;
  });
  return `${payload.message ?? "计算值与试算结果不一致"}，确认按最终值提交？\n${lines.join("；")}`;
}
