/**
 * 数据模型树查找工具
 * 数据模型在业务视图设计页由 DESIGNER_DATA_MODEL_KEY 注入，结构为 DataModel[]（子表为 children 节点）
 */

import type { DataModel } from "@/components/WorkflowEditor/types";

/** 按节点 id 递归查找模型字段节点（含子表节点），未命中返回 null */
export function findModelNodeById(models: DataModel[], id: string): DataModel | null {
  for (const model of models) {
    if (model.id === id) return model;
    if (model.children?.length) {
      const found = findModelNodeById(model.children, id);
      if (found) return found;
    }
  }
  return null;
}