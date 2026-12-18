/**
 * 业务数据值的归一化与比较——后端 `com.open.loom.core.domain.bizData.BizValueKeys` 的 TS 孪生实现。
 *
 * 两端必须逐字一致：条件求值把两侧值都归一成字符串后再比较，任何差异都会让
 * 「前端判可编辑、后端判越权」同时成立。改动本文件必须同步改 Java 侧并补齐
 * `field-perm-cases.json` 用例（该文件是双端共享的唯一真源）。
 */

/** 十进制字面量：整数/小数/科学计数，与 `new BigDecimal(text)` 的可接受范围对齐 */
const DECIMAL_RE = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
/**
 * 指数位数上限：超出即放弃数值归一，退化为字符串比较。
 * Java 侧对超大指数会直接撑爆内存，浏览器这里必须提前止步。
 */
const MAX_SCALE = 10000;

/** 十进制解析结果：negative 符号位、digits 无前导零无尾零的有效数字、scale 小数位数（可为负） */
interface DecimalParts {
  negative: boolean;
  digits: string;
  scale: number;
}

/**
 * 解析十进制文本，等价于 `new BigDecimal(text)` 后 `stripTrailingZeros()` 的结果。
 * 不可解析或指数超限时返回 null。
 */
function parseDecimalParts(text: string): DecimalParts | null {
  const matched = DECIMAL_RE.exec(text.trim());
  if (!matched) return null;
  const [, sign, intPart, fracPart, expPart] = matched;
  const raw = (intPart ?? "") + (fracPart ?? "");
  if (raw === "") return null;

  let scale = (fracPart?.length ?? 0) - (expPart ? Number(expPart) : 0);
  let digits = raw.replace(/^0+/, "");
  if (digits === "") return { negative: false, digits: "0", scale: 0 };

  let trail = 0;
  while (trail < digits.length - 1 && digits[digits.length - 1 - trail] === "0") trail++;
  if (trail > 0) {
    digits = digits.slice(0, digits.length - trail);
    scale -= trail;
  }
  if (!Number.isSafeInteger(scale) || Math.abs(scale) > MAX_SCALE) return null;
  // BigDecimal.compareTo 视 -0 与 0 相等，符号位对零无意义
  return { negative: sign === "-" && digits !== "0", digits, scale };
}

/** 按 BigDecimal.toPlainString() 的规则拼装（永不使用科学计数法） */
function formatPlain(parts: DecimalParts): string {
  const { negative, digits, scale } = parts;
  const prefix = negative ? "-" : "";
  if (scale === 0) return prefix + digits;
  if (scale < 0) return prefix + digits + "0".repeat(-scale);
  return digits.length > scale
    ? prefix + digits.slice(0, digits.length - scale) + "." + digits.slice(digits.length - scale)
    : prefix + "0." + "0".repeat(scale - digits.length) + digits;
}

/**
 * 十进制文本归一为 `BigDecimal.stripTrailingZeros().toPlainString()` 的等价结果，
 * 使 `100.50`/`100.5`/`1.0`/`1` 这类等价写法折叠成同一个键。不可解析时返回 null，
 * 由调用方退化为字符串比较。
 */
export function toPlainDecimal(text: string): string | null {
  const parts = parseDecimalParts(text);
  return parts === null ? null : formatPlain(parts);
}

/**
 * 归一化字符串的大小比较：两侧均可解析为十进制时按数值比较，否则按 UTF-16 码元字典序
 * （对齐 Java 的 `String.compareTo`，因此这里不能用 localeCompare）。
 *
 * @returns 负数 a<b、0 相等、正数 a>b
 */
export function compareNormalized(a: string, b: string): number {
  const pa = parseDecimalParts(a);
  const pb = parseDecimalParts(b);
  if (pa === null || pb === null) return a < b ? -1 : a > b ? 1 : 0;
  if (pa.negative !== pb.negative) return pa.negative ? -1 : 1;

  // 对齐到同一 scale 后，等长数字串的字典序即数值序
  const scale = Math.max(pa.scale, pb.scale);
  const da = (pa.digits + "0".repeat(scale - pa.scale)).replace(/^0+/, "") || "0";
  const db = (pb.digits + "0".repeat(scale - pb.scale)).replace(/^0+/, "") || "0";
  const magnitude = da.length !== db.length ? da.length - db.length : da < db ? -1 : da > db ? 1 : 0;
  const cmp = magnitude === 0 ? 0 : magnitude > 0 ? 1 : -1;
  return pa.negative ? -cmp : cmp;
}

/**
 * 值的字符串形式：Date 按本地时区格式化为 `yyyy-MM-dd HH:mm:ss`（秒精度），其余走 String()。
 * 对应 Java 侧对 LocalDateTime/LocalDate/LocalTime 的格式化处理。
 */
export function valueKey(value: unknown): string {
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
      `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ` +
      `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
    );
  }
  return String(value);
}

/**
 * 集合值对比键：逐项字符串化 trim 后逗号 join，跳过空项；全空归一为空。
 * 元素本身是对象/数组时两端字符串形态不同（Java `{a=1}` vs JS `[object Object]`），
 * 但都非空，因此空/非空判定仍然一致——这是唯一被依赖的性质。
 */
export function joinKey(values: unknown[]): string | null {
  const parts = values.map(v => (v === null || v === undefined ? "" : valueKey(v).trim())).filter(s => s !== "");
  return parts.length === 0 ? null : parts.join(",");
}

/** 数组类型字段（数组(max)/数组(1000)）：库内按 JSON 数组文本存储，读写自动序列化/反序列化 */
export function isArrayType(type: string | undefined): boolean {
  return type === "ARRAY_MAX" || type === "ARRAY_1000";
}

/**
 * 解析数组类型字段的 JSON 数组文本（非数组形态/非法 JSON 返回 null，由调用方回退常规文本处理）。
 * 对应 Java 侧 `BizValueKeys.parseJsonArray`。
 */
export function parseJsonArray(text: string): unknown[] | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 数值型字段类型（含雪花ID引用） */
export function isNumericType(type: string | undefined): boolean {
  return type === "INTEGER" || type === "DECIMAL" || type === "ID";
}

/** 日期型字段类型 */
export function isDateType(type: string | undefined): boolean {
  return type === "DATE" || type === "DATETIME" || type === "TIME";
}

/**
 * 变更对比键：null/空白/嵌套结构归一为 null；数值型（INTEGER/DECIMAL/ID 或值本身为 number）
 * 忽略类型与精度；BOOLEAN 宽松解析字面量；日期型统一空格分隔秒精度；数组逗号 join；其余 trim 后字符串。
 */
export function normalizedKey(type: string | undefined, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return joinKey(value);
  // 对应 Java 的 instanceof Map：普通对象（表单里 ID/OBJECT 字段的 {id,label} 形态）不参与比较
  if (typeof value === "object" && !(value instanceof Date)) return null;

  //数组类型：磁盘 JSON 数组文本与运行时集合统一按元素序列归一（'["1","2"]' ≡ ["1","2"]），否则变更审计误判
  if (isArrayType(type) && typeof value === "string") {
    const parsed = parseJsonArray(value);
    if (parsed !== null) return joinKey(parsed);
  }

  let text = valueKey(value).trim();
  if (text === "") return null;

  if (isNumericType(type) || typeof value === "number") {
    const plain = toPlainDecimal(text);
    if (plain !== null) return plain;
  }
  if (type === "BOOLEAN") {
    const lower = text.toLowerCase();
    if (text === "1" || lower === "true") return "true";
    if (text === "0" || lower === "false") return "false";
  }
  if (isDateType(type)) {
    text = text.replace(/T/g, " ");
    const dot = text.indexOf(".");
    if (dot > 0) text = text.slice(0, dot);
  }
  return text;
}

/**
 * 条件求值专用的归一化：在 normalizedKey 之上补一层 BOOLEAN 宽松解析。
 *
 * normalizedKey 的数值分支先于布尔分支执行，于是 `normalizedKey("BOOLEAN", 1)` 得到 "1"
 * 而 `normalizedKey("BOOLEAN", true)` 得到 "true"——同一语义的两种存法会被判为不等。
 * 条件配置里用户填的是 true/false，而数据库列可能是 tinyint，这里必须抹平差异。
 *
 * normalizedKey 本身不能改：后端变更审计 diff 依赖它的现有行为（对应 Java 侧
 * `FieldPermEvaluator.normalizeForCompare`，两边的补丁都只加在求值器内）。
 */
export function normalizeForCompare(type: string | undefined, value: unknown): string | null {
  if (type === "BOOLEAN" && value !== null && value !== undefined) {
    const text = valueKey(value).trim();
    if (text !== "") {
      const lower = text.toLowerCase();
      if (text === "1" || lower === "true") return "true";
      if (text === "0" || lower === "false") return "false";
    }
  }
  return normalizedKey(type, value);
}
