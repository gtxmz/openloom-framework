import http from "@/api";
import type { PageResult } from "@/api/interface";
import { getEnv } from "@/config/env";

/** 组装进程日志导出压缩包的 GET 下载地址（仅在用户点击下载时打开） */
export const buildLogExportDownloadUrl = (taskId: string) => {
  const base = (getEnv("VITE_API_URL") as string) || "";
  return `${base}/log/export/download?taskId=${encodeURIComponent(taskId)}`;
};

export const logApi = () => {
  return {
    getOpLogList: params => {
      return http.post<PageResult<OpLogProps[]>>(`/log/opLog/list`, params);
    },
    getOpLogDetail: (id: string) => {
      return http.post<OpLogProps>(`/log/opLog/detail`, { id });
    },
    getOpLogPayload: (id: string, field: "body" | "result") => {
      return http.post<string>(`/log/opLog/payload`, { id, field });
    },
    getOpLogPayloadStorage: () => {
      return http.post<LogPayloadStorageProps>(`/log/opLog/payload/storage`);
    },
    cleanOpLogPayload: () => {
      return http.post<LogPayloadCleanProps>(`/log/opLog/payload/clean`);
    },
    getReqLogList: params => {
      return http.post<PageResult<ReqLogProps[]>>(`/log/reqLog/list`, params);
    },
    getReqLogDetail: (id: string) => {
      return http.post<ReqLogProps>(`/log/reqLog/detail`, { id });
    },
    getReqLogPayload: (id: string, field: "body" | "result") => {
      return http.post<string>(`/log/reqLog/payload`, { id, field });
    },
    getReqRetryLogPayload: (id: string, field: "body" | "result") => {
      return http.post<string>(`/log/reqLog/retryLog/payload`, { id, field });
    },
    getReqLogPayloadStorage: () => {
      return http.post<LogPayloadStorageProps>(`/log/reqLog/payload/storage`);
    },
    cleanReqLogPayload: () => {
      return http.post<LogPayloadCleanProps>(`/log/reqLog/payload/clean`);
    },
    getReqRetryLogList: params => {
      return http.post<Omit<ReqLogProps, "retryCount" | "finish">[]>(`/log/reqLog/retryLog`, params);
    },
    rePushReqLog: (id: string) => {
      return http.post(`/log/reqLog/rePush`, { id: id });
    },
    getErrorLog: params => {
      return http.post<PageResult<ErrorLogProps[]>>(`/log/errLog/list`, params);
    },
    getLoginLog: params => {
      return http.post<PageResult<LoginLog[]>>(`/log/loginLog/list`, params);
    },
    getWorkwxLogList: params => {
      return http.post<PageResult<WorkwxSendLogProps[]>>(`/log/workwxLog/list`, params);
    },
    getWorkwxLogDetail: (id: string) => {
      return http.post<WorkwxSendLogProps>(`/log/workwxLog/detail`, { id });
    },
    getAccessLog: params => {
      return http.post<PageResult<AccessLogProps[]>>(`/log/accessLog/list`, params);
    },
    getAccessLogDetail: (id: string) => {
      return http.post<AccessLogProps>(`/log/accessLog/detail`, { id });
    },
    getAccessLogPayload: (id: string, field: "body" | "result") => {
      return http.post<string>(`/log/accessLog/payload`, { id, field });
    },
    getAccessLogPayloadStorage: () => {
      return http.post<LogPayloadStorageProps>(`/log/accessLog/payload/storage`);
    },
    cleanAccessLogPayload: () => {
      return http.post<LogPayloadCleanProps>(`/log/accessLog/payload/clean`);
    },
    getAccessLogStatus: () => {
      return http.post<boolean>(`/log/accessLog/status`);
    },
    changeAccessLogStatus: (status: boolean) => {
      return http.post(`/log/accessLog/changeStatus`, { status });
    },
    renewal: () => {
      return http.post(`/log/realTime/renewal`);
    },
    exportInfo: () => {
      return http.post<LogExportInfo>(`/log/export/info`);
    },
    exportStart: (params: LogExportStartParams) => {
      return http.post<string>(`/log/export/start`, params);
    },
    exportCurrent: () => {
      return http.post<LogExportTask | null>(`/log/export/current`);
    },
    exportHistory: (params: ReqLogExportHistoryParams) => {
      return http.post<PageResult<LogExportTask>>(`/log/export/history`, params);
    }
  };
};
