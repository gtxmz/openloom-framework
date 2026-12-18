import http from "@/api";

/**
 * 查询监控 API（按时间/模型/场景聚合脚本与钩子的调用量、异常与耗时）
 */
export const bizQueryMonitorApi = () => {
  return {
    /** 查询监控汇总（入参为空时后端按最近 24 小时统计） */
    getSummary: (params: ReqBizQueryMonitor) => {
      return http.post<BizQueryMonitorSummary>("/bizQueryMonitor/summary", params);
    },

    /** 监控筛选的模型选项（后端未提供该接口时调用方降级为展示模型 ID） */
    getModelOptions: () => {
      return http.post<BizQueryMonitorModelOption[]>("/bizQueryMonitor/modelOptions");
    },

    /** 计算监控（按模型/字段/阶段聚合留痕；场景筛选不适用，仅按时间与模型统计） */
    getCalcSummary: (params: ReqBizQueryMonitor) => {
      return http.post<BizCalcMonitorItem[]>("/bizQueryMonitor/calcSummary", params);
    }
  };
};
