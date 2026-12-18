/**
 * 计算字段公式的输入候选配置
 * <p>字段候选来自本模型字段（排除字段自身，避免自引用），并补齐后端支持的
 * $user / $userName / $now 变量；运算符覆盖四则运算、比较、逻辑与三元表达式。</p>
 */
import type { ExpressionFieldOption, ExpressionOperatorOption } from "@/components/ExpressionInput/expressionInput";

/** 计算字段公式可用的字段元信息（只取候选需要的部分） */
export interface CalcFieldMeta {
  /** 字段标识（写入公式的变量名） */
  fieldKey: string;
  /** 字段中文名 */
  name: string;
  /** 字段类型（用于候选说明） */
  type?: string;
  /** 是否派生字段（由其它公式算出，仍可作为本字段的依赖） */
  derived?: boolean;
}

/** 字段类型中文名 */
const FIELD_TYPE_LABEL: Record<string, string> = {
  TEXT: "短文本",
  LONG_TEXT: "长文本",
  CODE: "编码/字典",
  BILL_NO: "单据号",
  INTEGER: "整数",
  DECIMAL: "小数",
  DATE: "日期",
  TIME: "时间",
  DATETIME: "日期时间",
  BOOLEAN: "布尔值",
  ID: "主键",
  ARRAY_MAX: "数组",
  ARRAY_1000: "数组",
  OBJECT: "引用模型"
};

/** 计算字段公式系统变量 */
const CALC_VARIABLES: ExpressionFieldOption[] = [
  { value: "$user", label: "当前用户ID", group: "变量", description: "当前登录用户 ID" },
  { value: "$userName", label: "当前用户姓名", group: "变量", description: "当前登录用户姓名" },
  { value: "$now", label: "当前时间", group: "变量", description: "表达式求值时的服务器时间" }
];

/** 计算字段公式运算符候选（按优先级排列：算术 → 比较 → 逻辑 → 三元） */
export const CALC_OPERATORS: ExpressionOperatorOption[] = [
  { value: "+", label: "加", description: "数值相加，如 qty + adjustQty" },
  { value: "-", label: "减", description: "数值相减" },
  { value: "*", label: "乘", description: "数值相乘，如 qty * price" },
  { value: "/", label: "除", description: "数值相除，除数为 0 时按空值处理" },
  { value: "%", label: "取余", description: "数值取余" },
  { value: "==", label: "等于", description: "相等比较，字符串需加引号" },
  { value: "!=", label: "不等于", description: "不相等比较" },
  { value: ">", label: "大于", description: "数值/日期比较" },
  { value: "<", label: "小于", description: "数值/日期比较" },
  { value: ">=", label: "大于等于", description: "数值/日期比较" },
  { value: "<=", label: "小于等于", description: "数值/日期比较" },
  { value: "&&", label: "并且 AND", description: "两个条件都满足" },
  { value: "||", label: "或者 OR", description: "任一条件满足" },
  { value: "!", label: "取反 NOT", description: "对布尔表达式取反" },
  { value: "?", label: "三元-条件", description: "条件 ? 值1 : 值2，如 amount > 1000 ? \"大额\" : \"普通\"" },
  { value: ":", label: "三元-否则", description: "与 ? 配对使用" },
  { value: "null", label: "空值", description: "判空：字段 == null" }
];

/**
 * 构建计算字段公式的字段候选
 * @param fields 本模型字段列表（可从接口按需加载）
 * @param selfKey 当前正在配置的字段标识（排除自身，避免自引用）
 * @returns 字段候选（本模型字段在前，系统变量在后）
 */
export function buildCalcFields(fields: CalcFieldMeta[], selfKey?: string): ExpressionFieldOption[] {
  const result: ExpressionFieldOption[] = fields
    .filter(field => field.fieldKey && field.fieldKey !== selfKey)
    .map(field => ({
      value: field.fieldKey,
      label: field.name,
      group: "本模型字段",
      description: `类型：${FIELD_TYPE_LABEL[field.type ?? ""] ?? field.type ?? "未知"}${field.derived ? "（派生字段）" : ""}`
    }));
  return [...result, ...CALC_VARIABLES];
}
