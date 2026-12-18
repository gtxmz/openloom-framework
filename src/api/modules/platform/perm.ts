import http from "@/api";
import type { PageResult } from "@/api/interface";

export const permApi = () => {
  return {
    getByUser: (id: string) => {
      return http.post<Menu.MenuOptions[]>("/perm/getByUser", { userId: id });
    },
    getDisabledByUser: (id: string) => {
      return http.post<string[]>("/perm/getDisabledByUser", { userId: id });
    },
    operate: (userId: string, menuId: string, type: string) => {
      return http.post("/perm/operate", { userId, menuId, type });
    },
    getByMenu: (param?: any) => {
      return http.post<PermUser[]>("/perm/getByMenu", param);
    },
    getBizPermByUser: (param: BizPermUserQuery) => {
      return http.post<PageResult<BizPermRow>>("/perm/getBizPermByUser", param);
    },
    getUsersByBizPerm: (param: BizPermBizQuery) => {
      return http.post<PageResult<BizPermUserRow>>("/perm/getUsersByBizPerm", param);
    },
    exportStart: (types: PermExportType[]) => {
      return http.post<string>("/perm/exportStart", { types });
    },
    exportCurrent: () => {
      return http.post<PermExportTask | null>("/perm/exportCurrent");
    },
    exportHistory: (param?: any) => {
      return http.post<PageResult<PermExportRecord>>("/perm/exportHistory", param);
    },
    exportClear: () => {
      return http.post("/perm/exportClear");
    },
    // 导出文件走 GET 新窗口直下数据流（不经 axios 驻留内存，与用户导出同机制），文件名取后端 Content-Disposition
    exportDownload: (taskId: string) => {
      window.open(`/api/perm/exportDownload?taskId=${encodeURIComponent(taskId)}`, "_blank");
    }
  };
};
