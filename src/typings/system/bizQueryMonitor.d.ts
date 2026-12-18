/** ==================== 查询监控类型定义 ==================== */
/** 注意：均为全局类型声明（declare），与后端 /bizQueryMonitor 的返回结构保持一致。 */

/** 监控汇总行：同一模型 + 读场景 + 脚本版本（脚本/钩子调用才有 scriptId）的聚合结果 */
declare interface BizQueryMonitorItem {
  /** 数据模型ID */
  modelId: string;
  /** 读场景：LIST / BY_IDS / LOOKUP / AGGREGATE */
  scene: string;
  /** 脚本ID（查询脚本或钩子脚本；模型直查无值） */
  scriptId?: string;
  /** 脚本版本（脚本调用才有值） */
  scriptVersion?: number;
  /** 调用次数 */
  calls: number;
  /** 失败次数 */
  failures: number;
  /** 超时次数 */
  timeouts: number;
  /** 慢查询次数 */
  slowCalls: number;
  /** 触顶（内存分页超限截断等）次数 */
  overflowCalls: number;
  /** 平均耗时（毫秒） */
  avgMs: number;
  /** P95 耗时（毫秒） */
  p95Ms: number;
  /** 最大耗时（毫秒） */
  maxMs: number;
  /** 错误率（0~1 比值，展示时乘 100） */
  errorRate: number;
  /** 超时率（0~1 比值，展示时乘 100） */
  timeoutRate: number;
}

/** 监控汇总响应 */
declare interface BizQueryMonitorSummary {
  items: BizQueryMonitorItem[];
  /** 数据覆盖范围起点：当前租户、当前筛选下现存最早桶起点（yyyy-MM-dd HH:mm:ss；无数据为空） */
  earliestTime?: string;
  /** 数据覆盖范围终点：当前租户、当前筛选下现存最晚桶起点（yyyy-MM-dd HH:mm:ss；无数据为空） */
  latestTime?: string;
}

/** 监控筛选的模型选项（模型名称缺失时前端回退展示 modelId） */
declare interface BizQueryMonitorModelOption {
  modelId: string;
  modelCode?: string;
  modelName?: string;
}

/** 监控汇总查询参数（全部可空，空=最近 24 小时 / 不限模型 / 不限场景） */
declare interface ReqBizQueryMonitor {
  /** 开始时间（yyyy-MM-dd HH:mm:ss） */
  startTime?: string;
  /** 结束时间（yyyy-MM-dd HH:mm:ss） */
  endTime?: string;
  /** 数据模型ID */
  modelId?: string;
  /** 读场景 */
  scene?: string;
}

/** 计算监控行：同一模型 + 计算字段 + 触发阶段的留痕聚合（场景筛选不适用） */
declare interface BizCalcMonitorItem {
  /** 数据模型ID */
  modelId: string;
  /** 计算字段标识 */
  fieldKey: string;
  /** 触发阶段：TRIAL / SUBMIT / TASK_SAVE / APPLY / IMPORT / RECALC */
  stage: string;
  /** 计算次数 */
  calls: number;
  /** 失败次数 */
  failures: number;
  /** 平均耗时（毫秒） */
  avgMs: number;
  /** 最大耗时（毫秒） */
  maxMs: number;
}
