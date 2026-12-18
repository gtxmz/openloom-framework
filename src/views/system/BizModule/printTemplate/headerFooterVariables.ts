/**
 * 打印模板页眉页脚占位符候选
 * <p>占位符语法为 `{变量}`：内置 page/pages/date/time 与主表字段字段键；
 * 由设计器页眉页脚弹窗以占位符模式（prefix="{")接入通用表达式输入框。</p>
 */
import type { DataModel } from "@/components/WorkflowEditor/types";
import type { ExpressionFieldOption } from "@/components/ExpressionInput/expressionInput";

/** 内置变量候选 */
const BUILTIN_VARIABLES: ExpressionFieldOption[] = [
  { value: "page", label: "当前页", group: "内置变量", description: "渲染时替换为当前页码" },
  { value: "pages", label: "总页数", group: "内置变量", description: "渲染时替换为总页数" },
  { value: "date", label: "日期", group: "内置变量", description: "渲染时的日期（年-月-日）" },
  { value: "time", label: "时间", group: "内置变量", description: "渲染时的时间（时:分:秒）" }
];

/**
 * 构建页眉页脚占位符候选
 * @param dataModel 数据模型字段树（只取主表字段；子表字段随明细行变化，不能用于页眉页脚）
 * @returns 候选列表：内置变量在前，主表字段在后
 */
export function buildHeaderFooterFields(dataModel?: DataModel[]): ExpressionFieldOption[] {
  const fields = (dataModel ?? [])
    .filter(node => !node.subTable)
    .map(node => ({
      value: node.fieldKey,
      label: node.label,
      group: "主表字段",
      description: `占位符：{${node.fieldKey}}`
    }));
  return [...BUILTIN_VARIABLES, ...fields];
}
