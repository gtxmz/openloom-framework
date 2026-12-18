/**
 * 业务视图字段名合规校验
 *
 * 规则：控件的字段名只能来自数据模型字段——有字段名的组件必须绑定 modelFieldId，
 * 且字段名必须与该模型字段的 fieldKey 完全一致（字段已删除同样视为不合规）。
 *
 * 与后端 BizDesignService#assertModelOnlyFieldNames 同一判据，前端用于保存前阻断。
 */
import type { DataModel } from "@/components/WorkflowEditor/types";
import type { ComponentSchema, PageSchema } from "../types";
import { collectChildArrays } from "./componentSlots";

/**
 * 字段名不指向模型字段的组件类型：其 field 是数据项键等非模型语义（如循环容器的数据项字段），
 * 自身及整棵子树的字段名都不参与「必须绑定模型字段」校验。
 * 与后端 BizDesignService#FIELD_NAME_FREE_COMPONENT_TYPES 孪生，两端须同步修改。
 */
export const FIELD_NAME_FREE_TYPES: ReadonlySet<string> = new Set(["loopContainer"]);

/** 字段名不合规原因 */
export type FieldSourceIssueReason = "unbound" | "missingField" | "mismatch";

/** 一条不合规记录 */
export interface FieldSourceIssue {
  /** 组件 id */
  componentId: string;
  /** 组件标签（用于提示定位） */
  label: string;
  /** 组件当前字段名 */
  field: string;
  /** 不合规原因 */
  reason: FieldSourceIssueReason;
  /** 模型字段键（mismatch 时用于提示期望值） */
  modelFieldKey?: string;
}

/** 递归建立字段索引（id → 字段，含子表字段） */
function indexFields(models: DataModel[], map: Map<string, DataModel>): void {
  for (const model of models) {
    map.set(String(model.id), model);
    if (model.children?.length) indexFields(model.children, map);
  }
}

/**
 * 收集字段名不合规的组件
 *
 * @param schema 待校验的页面 schema（普通视图请传合并后的结果）
 * @param models 数据模型（用于把 modelFieldId 解析为字段键）
 * @returns 不合规记录列表，空数组表示通过
 */
export function collectFieldSourceIssues(schema: PageSchema | undefined, models: DataModel[]): FieldSourceIssue[] {
  const issues: FieldSourceIssue[] = [];
  if (!schema?.components?.length) return issues;
  const fieldMap = new Map<string, DataModel>();
  indexFields(models ?? [], fieldMap);

  const walk = (components: ComponentSchema[]) => {
    for (const comp of components) {
      //循环容器等：field 是数据项键，自身与整棵子树豁免
      if (FIELD_NAME_FREE_TYPES.has(comp.type)) continue;
      const field = (comp.field ?? "").trim();
      if (field) {
        const modelFieldId = comp.modelFieldId ? String(comp.modelFieldId) : "";
        if (!modelFieldId) {
          issues.push({ componentId: comp.id, label: comp.label || comp.type, field, reason: "unbound" });
        } else {
          const modelField = fieldMap.get(modelFieldId);
          if (!modelField) {
            issues.push({ componentId: comp.id, label: comp.label || comp.type, field, reason: "missingField" });
          } else if (modelField.fieldKey !== field) {
            issues.push({
              componentId: comp.id,
              label: comp.label || comp.type,
              field,
              reason: "mismatch",
              modelFieldKey: modelField.fieldKey
            });
          }
        }
      }
      collectChildArrays(comp).forEach(({ children }) => children.forEach(child => walk([child])));
    }
  };
  walk(schema.components);
  return issues;
}

/** 把不合规记录转成提示文案（只列前若干条，避免弹窗过长） */
export function formatFieldSourceIssues(issues: FieldSourceIssue[], maxItems = 5): string {
  const lines = issues.slice(0, maxItems).map(issue => {
    if (issue.reason === "unbound") return `·「${issue.label}」字段名「${issue.field}」未绑定数据模型字段`;
    if (issue.reason === "missingField") return `·「${issue.label}」绑定的数据模型字段已不存在`;
    return `·「${issue.label}」字段名「${issue.field}」与模型字段「${issue.modelFieldKey}」不一致`;
  });
  if (issues.length > maxItems) lines.push(`· 其余 ${issues.length - maxItems} 项略`);
  return lines.join("\n");
}
