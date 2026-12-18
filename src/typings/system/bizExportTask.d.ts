/* ==================== 业务列表导出任务类型定义 ==================== */

/** 导出任务状态（与后端 BizExportTaskStatus 一致） */
declare type BizExportTaskStatus = "RUNNING" | "DONE" | "FAILED";

/** 进行中的导出任务快照（导出设置弹窗轮询展示「已处理 N 行」） */
declare interface BizExportTask {
  /** 任务ID */
  taskId: string;
  /** 发起人用户ID */
  userId?: string;
  /** 发起人姓名 */
  userName?: string;
  /** 数据模型ID */
  modelId: string;
  /** 模型名称 */
  modelName?: string;
  /** 导出方案ID（为空表示模型直查） */
  planId?: string;
  /** 方案名称 */
  planName?: string;
  /** 取数方式：MODEL=模型直查 / HOOK=钩子加工 / SCRIPT=查询脚本（准备阶段为空） */
  mode?: string;
  /** 任务状态 */
  status: BizExportTaskStatus;
  /** 已处理行数 */
  processedRows: number;
  /** 下载文件名（完成后才有值） */
  fileName?: string;
  /** 失败原因 */
  error?: string;
}

/** 导出历史单条记录（仅创建人本人可见） */
declare interface BizExportTaskVO {
  /** 记录ID（与任务ID相同） */
  id: string;
  /** 发起人用户ID */
  userId?: string;
  /** 发起人姓名 */
  userName?: string;
  /** 数据模型ID */
  modelId: string;
  /** 模型名称 */
  modelName?: string;
  /** 导出方案ID（为空表示模型直查） */
  planId?: string;
  /** 方案名称 */
  planName?: string;
  /** 任务状态 */
  status: BizExportTaskStatus;
  /** 已处理行数 */
  processedRows: number;
  /** 下载文件名（完成后才有值） */
  fileName?: string;
  /** 失败原因 */
  error?: string;
  /** 发起时间 */
  createTime: string;
  /** 完成/失败时间 */
  updateTime?: string;
}

/** 导出历史分页结果 */
declare interface BizExportTaskPageResult {
  data: BizExportTaskVO[];
  total: number;
}

/** 导出历史分页入参 */
declare interface ReqBizExportHistoryParams extends ReqPage {}

/** 发起导出任务入参（结构与后端 BizDataExportQuery 一致，JSON 结构字段以字符串下发） */
declare interface ReqBizExportStartParams {
  /** 数据模型ID */
  modelId: string;
  /** 导出方案ID（为空走模型直查） */
  planId?: string;
  /** 导出字段键（逗号分隔；为空导出全部可导出字段） */
  columns?: string;
  /** 筛选条件（JSON 数组串） */
  filters?: string;
  /** 排序条件（JSON 数组串） */
  orders?: string;
  /** 查询参数值（JSON 对象串） */
  params?: string;
  /** 关键字（仅脚本/钩子方式消费） */
  keyword?: string;
  /** 平台注入条件（JSON 数组串） */
  injectedFilters?: string;
  /** 本次导出的行数上限（由后端与平台/方案上限取较小值） */
  maxRows?: number;
}
