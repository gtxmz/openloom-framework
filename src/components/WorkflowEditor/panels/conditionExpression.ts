/**
 * 条件表达式（SnEL）候选配置
 * <p>工作流条件节点面板与连线跳转条件弹窗共用：字段候选来自数据模型主表字段，
 * 运算符与关键字候选覆盖后端 ConditionExprValidator 允许的写法（不支持方法调用与 new）。</p>
 */
import type { DataModel } from "../types";
import type { ExpressionFieldOption, ExpressionOperatorOption } from "../../ExpressionInput/expressionInput";

/** 字段类型的中文显示名（候选说明栏展示） */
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

/** 条件表达式运算符与关键字候选 */
export const CONDITION_OPERATORS: ExpressionOperatorOption[] = [
  { value: "==", label: "等于", description: "值相等比较；字符串需加引号，如 type == 'A'" },
  { value: "!=", label: "不等于", description: "值不相等比较" },
  { value: ">", label: "大于", description: "仅用于数值/日期" },
  { value: "<", label: "小于", description: "仅用于数值/日期" },
  { value: ">=", label: "大于等于", description: "仅用于数值/日期" },
  { value: "<=", label: "小于等于", description: "仅用于数值/日期" },
  { value: "&&", label: "并且 AND", description: "两个条件都满足；也可写 and" },
  { value: "||", label: "或者 OR", description: "任一条件满足；也可写 or" },
  { value: "!", label: "取反 NOT", description: "对布尔表达式取反，如 !(amount > 100)" },
  {
    value: "IN",
    label: "包含于",
    description: "如 status IN ['A', 'B']，字面量数组用方括号；右侧也可写集合变量，如 '编码' IN initiator.roleCodes"
  },
  { value: "LIKE", label: "包含", description: "字符串包含判断，直接写内容，不加 %，如 name LIKE '张'" },
  { value: "null", label: "空值", description: "判空写法：status == null；字段缺省时比较结果为 false" },
  { value: "true", label: "真", description: "布尔字面量" },
  { value: "false", label: "假", description: "布尔字面量" }
];

/**
 * 流程变量候选（命名空间写法，运行时由后端 FlowConditionVars 注入）
 * <p>三个命名空间恒存在：operator=上一动作人（发起阶段=发起人）、initiator=流程发起人、
 * instance=流程实例。字段清单须与后端 FlowConditionVars 的字段常量保持一致，改一处必须同步另一处。</p>
 */
export const FLOW_VARIABLE_FIELDS: ExpressionFieldOption[] = [
  {
    value: "operator.id",
    label: "上一动作人ID",
    group: "流程变量",
    description: "上一动作人的用户ID；发起阶段等于发起人"
  },
  {
    value: "operator.grade",
    label: "上一动作人等级",
    group: "流程变量",
    description: "上一动作人的审批等级；未维护为 0，数值越大级别越高"
  },
  {
    value: "operator.superiorId",
    label: "上一动作人的上级ID",
    group: "流程变量",
    description: "上一动作人的上级用户ID；为空表示已到顶，可用 operator.superiorId == null 判断"
  },
  {
    value: "operator.account",
    label: "上一动作人账号",
    group: "流程变量",
    description: "上一动作人的登录账号；发起阶段等于发起人，可直接写 == 'zhangsan'"
  },
  {
    value: "operator.roleCodes",
    label: "上一动作人角色",
    group: "流程变量",
    description: "上一动作人的角色编码集合（含全局角色与岗位关联角色，仅启用角色）；判定写法 '编码' IN operator.roleCodes"
  },
  {
    value: "initiator.id",
    label: "发起人ID",
    group: "流程变量",
    description: "流程发起人的用户ID"
  },
  {
    value: "initiator.grade",
    label: "发起人等级",
    group: "流程变量",
    description: "流程发起人的审批等级；未维护为 0，数值越大级别越高"
  },
  {
    value: "initiator.account",
    label: "发起人账号",
    group: "流程变量",
    description: "流程发起人的登录账号；人员ID无需查库，可直接写 == 'zhangsan'"
  },
  {
    value: "initiator.roleCodes",
    label: "发起人角色",
    group: "流程变量",
    description: "流程发起人的角色编码集合（含全局角色与岗位关联角色，仅启用角色）；判定写法 '编码' IN initiator.roleCodes"
  },
  {
    value: "instance.id",
    label: "流程实例ID",
    group: "流程变量",
    description: "当前流程实例ID"
  },
  {
    value: "instance.dataId",
    label: "业务数据ID",
    group: "流程变量",
    description: "流程实例关联的业务数据ID"
  },
  {
    value: "instance.state",
    label: "实例状态",
    group: "流程变量",
    description: "当前流程实例状态（Running/Ended 等引擎状态值）"
  }
];

/**
 * 由数据模型构建条件字段候选
 * <p>只列主表字段（条件求值上下文是整行主表数据）：子表节点与子表列取不到值，列出会误导。</p>
 * @param dataModel 数据模型字段树（可为空，空时只保留整行变量与流程变量）
 * @returns 字段候选列表
 */
export function buildConditionFields(dataModel?: DataModel[]): ExpressionFieldOption[] {
  const fields: ExpressionFieldOption[] = [
    { value: "data", label: "整行数据", group: "上下文", description: "用 data.字段键 访问当前行，如 data.amount" },
    ...FLOW_VARIABLE_FIELDS
  ];
  (dataModel ?? []).forEach(node => {
    if (node.subTable) return;
    fields.push({
      value: node.fieldKey,
      label: node.label,
      group: "主表字段",
      description: `类型：${FIELD_TYPE_LABEL[node.type] ?? node.type}`
    });
  });
  return fields;
}
