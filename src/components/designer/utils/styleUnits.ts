/**
 * 样式长度单位归一化。
 *
 * CSS 的长度属性（font-size / letter-spacing / border-radius / border-width 等）必须带单位，
 * 裸数字（如 "16"）会被浏览器把整条声明丢弃。这里把纯数字统一补成 px，
 * 已带单位或关键字（auto / 100% / calc(...)）保持原样。
 */

/** 纯数字 token（支持负号与小数，如 -2、.5、1.5） */
const NUMERIC_TOKEN = /^-?(?:\d+\.?\d*|\.\d+)$/;

/** 从已写入的单位值中剥出数字（数字控件回显用），无法解析返回 undefined */
export function parseNumericLength(value: any): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** 单值长度：纯数字补 px，其余原样返回 */
export function normalizeLengthUnit(value: any): any {
  if (typeof value === "number") return `${value}px`;
  const text = String(value).trim();
  return NUMERIC_TOKEN.test(text) ? `${text}px` : text;
}

/**
 * 复合长度值（border / box-shadow / 多值 border-radius）：独立数字 token 补 px。
 * 0 无单位合法、括号内数值（rgba / calc 等）不属于长度位置，均保持原样。
 */
export function normalizeShorthandLengthUnits(value: any): any {
  if (typeof value === "number") return `${value}px`;
  const text = String(value);
  let depth = 0;
  let token = "";
  let out = "";

  const flushToken = () => {
    if (!token) return;
    out += depth === 0 && token !== "0" && NUMERIC_TOKEN.test(token) ? `${token}px` : token;
    token = "";
  };

  for (const ch of text) {
    if (ch === "(") {
      flushToken();
      depth++;
      out += ch;
    } else if (ch === ")") {
      flushToken();
      depth = Math.max(0, depth - 1);
      out += ch;
    } else if (depth > 0) {
      out += ch;
    } else if (/\s/.test(ch)) {
      flushToken();
      out += ch;
    } else {
      token += ch;
    }
  }

  flushToken();
  return out;
}
