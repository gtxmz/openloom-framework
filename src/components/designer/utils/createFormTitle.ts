import dayjs from "dayjs";

/** 新增页标题支持的业务变量（属性面板变量面板与此一致） */
export const CREATE_FORM_TITLE_VARIABLE_KEYS = ["businessName", "userName", "userRealName"] as const;

export type CreateFormTitleVariableKey = (typeof CREATE_FORM_TITLE_VARIABLE_KEYS)[number];

/** 日期片段可选格式：与业务单据号规则同口径，另补时间、月、日、日期时间 */
export const CREATE_FORM_TITLE_DATE_FORMATS = [
  "yyyy-MM-dd",
  "yyyy-MM-dd HH:mm:ss",
  "HH:mm:ss",
  "yyyy",
  "yyyy-MM",
  "yyyyMM",
  "yyyyMMdd",
  "MM",
  "dd"
] as const;

export type CreateFormTitleDateFormat = (typeof CREATE_FORM_TITLE_DATE_FORMATS)[number];

export interface CreateFormTitleContext {
  businessName?: string;
  userName?: string;
  userRealName?: string;
}

/** 占位语法 {token}：token 为业务变量 key 或日期格式串 */
const PLACEHOLDER_PATTERN = /\{([^{}]+)\}/g;

export const isCreateFormTitleVariableKey = (token: string): token is CreateFormTitleVariableKey =>
  (CREATE_FORM_TITLE_VARIABLE_KEYS as readonly string[]).includes(token);

export const isCreateFormTitleDateFormat = (token: string): token is CreateFormTitleDateFormat =>
  (CREATE_FORM_TITLE_DATE_FORMATS as readonly string[]).includes(token);

/** yyyy→YYYY、dd→DD；MM（月）与 mm（分）在两套格式中含义一致，不转换 */
const toDayjsFormat = (format: string): string => format.replace(/yyyy/g, "YYYY").replace(/dd/g, "DD");

/**
 * 渲染新增页标题模板：{businessName}/{userName}/{userRealName} 取上下文，
 * {日期格式串} 按当前时间格式化（如 {yyyyMMdd}），其余占位原样保留。
 */
export const renderTitleTemplate = (
  template: string,
  context: CreateFormTitleContext = {},
  now: dayjs.Dayjs = dayjs()
): string => {
  const values: Record<CreateFormTitleVariableKey, string> = {
    businessName: context.businessName ?? "",
    userName: context.userName ?? "",
    userRealName: context.userRealName ?? ""
  };
  return template.replace(PLACEHOLDER_PATTERN, (raw, token: string) => {
    if (isCreateFormTitleDateFormat(token)) return now.format(toDayjsFormat(token));
    if (isCreateFormTitleVariableKey(token)) return values[token];
    return raw;
  });
};
