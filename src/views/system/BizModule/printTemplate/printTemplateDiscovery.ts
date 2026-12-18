/**
 * 打印模板发现
 * <p>打印入口需要在打开对话框之前判断「当前数据是否命中模板」，否则按钮只能无条件出现、
 * 点了才知道没有模板。这里把「节点绑定 → 工作流绑定 → 业务全部」的逐级回退口径抽出来，
 * 供入口预检与打印对话框共用，避免两处规则漂移。</p>
 */
import { bizDesignApi } from "@/api/modules/system/bizDesign";

/** 模板匹配上下文 */
export interface PrintTemplateMatchContext {
  /** 业务 ID */
  businessId: string;
  /** 当前工作流 ID（有值才参与流程级匹配） */
  workflowId?: string;
  /** 当前流程节点 ID（与工作流 ID 同时有值才参与节点级匹配） */
  nodeId?: string;
}

/**
 * 匹配当前数据可用的打印模板
 * <p>节点绑定优先（refId = `workflowId:nodeId`，避免跨流程节点 ID 重名串用）；
 * 节点未绑定回退工作流级；仍未绑定回退业务下全部启用模板。只返回启用中的模板。</p>
 * @param context 匹配上下文
 * @returns 可用模板列表（无模板时为空数组）
 */
export async function loadPrintTemplates(context: PrintTemplateMatchContext): Promise<BizPrintTemplate[]> {
  const { businessId, workflowId, nodeId } = context;
  if (!businessId) return [];
  if (workflowId && nodeId) {
    const bound = await bizDesignApi().getBoundPrintTemplates("NODE", `${workflowId}:${nodeId}`);
    const nodeTemplates = (bound.data ?? []).filter(template => template.enable !== false);
    if (nodeTemplates.length) return nodeTemplates;
  }
  if (workflowId) {
    const bound = await bizDesignApi().getBoundPrintTemplates("FLOW", workflowId);
    const flowTemplates = (bound.data ?? []).filter(template => template.enable !== false);
    if (flowTemplates.length) return flowTemplates;
  }
  const res = await bizDesignApi().getPrintTemplateList(businessId);
  return (res.data ?? []).filter(template => template.enable !== false);
}
