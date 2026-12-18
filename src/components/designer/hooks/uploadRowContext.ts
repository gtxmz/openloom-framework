import type { UploadContext } from "./useUploadContext";

/** 业务列表单元格行级文件上下文的构造输入 */
export interface BizRowUploadContextInput {
  /** 单元格渲染模式 */
  mode?: "design" | "preview" | "render";
  /** 行主键 */
  rowId?: unknown;
  /** 业务主模型ID */
  modelId?: string;
  /** 当前分享页ID（非分享场景为空） */
  sharePageId?: string | null;
}

/**
 * 构造业务列表单元格的行级文件上下文。
 *
 * <p>附件在业务表单上传时登记为 `BIZ_DATA(行ID, 模型ID)`，单元格按行注入后才能命中记录。
 * 三种情况不注入：设计态与示例数据行（`design-1`）没有真实记录；分享页匿名身份无法通过
 * BIZ_DATA 校验，注入反而会把页面级（PAGE）本可读取的附件变成不可读。</p>
 *
 * @param input 行上下文输入
 * @return 只读的 BIZ_DATA 上下文；不满足注入条件时为 null
 */
export function buildBizRowUploadContext(input: BizRowUploadContextInput): UploadContext | null {
  if (input.mode === "design") return null;
  if (input.sharePageId) return null;
  const id = input.rowId;
  if (id === undefined || id === null || id === "") return null;
  const idText = String(id);
  if (!/^\d+$/.test(idText)) return null;
  return {
    type: "BIZ_DATA",
    id: idText,
    ...(input.modelId ? { modelId: input.modelId } : {}),
    readonly: true
  };
}
