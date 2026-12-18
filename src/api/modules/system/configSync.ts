import http from "@/api";
import type { PageResult } from "@/api/interface";
import { getEnv } from "@/config/env";

export const configSyncApi = () => {
  return {
    /** 当前部署角色状态（正式区/测试区） */
    status: () => {
      return http.post<ConfigSyncStatus>("/configSync/status");
    },
    /** 目标环境列表 */
    sources: () => {
      return http.post<ConfigSyncSource[]>("/configSync/sources");
    },
    /** 新增或更新目标环境 */
    saveSource: (data: ConfigSyncSource) => {
      return http.post("/configSync/source/save", data);
    },
    /** 删除目标环境 */
    deleteSource: (id: string) => {
      return http.post("/configSync/source/delete", { id });
    },
    /** 候选清单（entries 为空表示全量对象都作为入口） */
    candidates: (entries: ConfigSyncItemRef[]) => {
      return http.post<ConfigSyncCandidatesResult>("/configSync/candidates", { entries });
    },
    /** 候选清单差异比对（先认证正式区，再逐对象对比内容摘要） */
    candidateDiff: (data: ConfigSyncCandidateDiffQuery) => {
      return http.post<ConfigSyncCandidateDiffResult>("/configSync/candidates/diff", data);
    },
    /** 预检（携正式区超管凭据，dry-run 不落库） */
    preview: (data: ConfigSyncRemoteRequest) => {
      return http.post<ConfigSyncPreviewResult>("/configSync/preview", data);
    },
    /** 执行（携正式区超管凭据，整包落库） */
    execute: (data: ConfigSyncRemoteRequest) => {
      return http.post<ConfigSyncApplyResult>("/configSync/execute", data);
    },
    /** 导出离线包（返回托管文件 ID） */
    exportPackage: (entries: ConfigSyncItemRef[]) => {
      return http.post<ConfigSyncExportResult>("/configSync/export", { entries });
    },
    /** 下载离线包（GET 新窗口直下，不经 axios 内存） */
    downloadExport: (fileId: string) => {
      const base = (getEnv("VITE_API_URL") as string) || "";
      window.open(`${base}/configSync/export/download?fileId=${encodeURIComponent(fileId)}`, "_blank");
    },
    /** 上传离线包（系统页无文件上下文，走专用上传入口） */
    uploadImport: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return http.post<string>("/configSync/import/upload", formData);
    },
    /** 离线包预检 */
    importPreview: (fileId: string) => {
      return http.post<ConfigSyncPreviewResult>("/configSync/import/preview", { fileId });
    },
    /** 离线包执行（需当前超管动态码二次确认） */
    importApply: (fileId: string, totpCode: string) => {
      return http.post<ConfigSyncApplyResult>("/configSync/import/apply", { fileId, totpCode });
    },
    /** 初始化清零（仅冻结的正式区可用） */
    bootstrap: (totpCode: string, confirmText: string) => {
      return http.post<ConfigSyncBootstrapResult>("/configSync/bootstrap", { totpCode, confirmText });
    },
    /** 同步记录分页（测试区与正式区各自只看本库记录） */
    logPage: (params: ReqConfigSyncLogParams) => {
      return http.post<PageResult<ConfigSyncLog>>("/configSync/log/page", params);
    },
    /** 同步记录详情（含明细与提示项 JSON） */
    logDetail: (id: string) => {
      return http.post<ConfigSyncLogDetail>("/configSync/log/detail", { id });
    }
  };
};
