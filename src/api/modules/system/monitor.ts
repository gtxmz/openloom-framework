import http from "@/api";

/**
 * 系统监控 API（实时看板与历史数据）
 */
export const monitorApi = () => {
  return {
    /** 实时快照：不查库，本节点按需刷新（5秒内复用缓存），其他节点读分钟任务写入的缓存 */
    live: (params: ReqMonitorLive) => {
      return http.post<MonitorLive>("/monitor/live", params);
    },

    /** 实时趋势回填：读取后端内存中最近30分钟的采样点（监控未开启时为空） */
    trend: (params: ReqMonitorTrend) => {
      return http.post<MonitorSeriesPoint[]>("/monitor/live/trend", params);
    },

    /** 历史采样分页查询（只返回标量列） */
    historyList: (params: ReqMonitorHistory) => {
      return http.post<MonitorHistoryPage>("/monitor/history/list", params);
    },

    /** 历史曲线（服务端按时间桶聚合，最多720点） */
    historySeries: (params: ReqMonitorSeries) => {
      return http.post<MonitorSeriesPoint[]>("/monitor/history/series", params);
    }
  };
};
