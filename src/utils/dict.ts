// ? 系统全局字典

/**
 * @description：用户性别
 */
export const genderType = [
  { label: "男", value: 1 },
  { label: "女", value: 2 }
];

/**
 * @description：用户状态
 */
export const userStatus = [
  { label: "启用", value: 1, tagType: "success" },
  { label: "禁用", value: 0, tagType: "danger" }
];
/**
 * @description：实体类属性与数据库表字段名称之间的转换方式
 */
export const nameConversions = [
  { label: "默认", value: "DEFAULT" },
  { label: "下划线", value: "UNDERLINED" },
  { label: "大下划线", value: "UPPER_UNDERLINED" },
  { label: "小驼峰", value: "LOWER_CAMEL_CASE" },
  { label: "大驼峰", value: "UPPER_CAMEL_CASE" }
];

/**
 * @description：通知类型
 */
export const noticeType = [
  { label: "公告", value: "ANNOUNCEMENT", tagType: "warning" },
  { label: "消息", value: "MESSAGE", tagType: "" }
] as const;

/**
 * @description：通知范围类型
 */
export const scopeType = [
  { label: "全员", value: "ALL" },
  { label: "指定部门", value: "DEPT" },
  { label: "指定人员", value: "USER" }
] as const;
