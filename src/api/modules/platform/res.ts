import http from "@/api";
import type { ResDto, ResGlobal, ResType } from "@/typings/platform/res";

export const resApi = () => {
  return {
    getSimpleTree: () => {
      return http.post<SimpleTreeType[]>("/res/getSimpleTree");
    },
    getTree: (params?: any) => {
      return http.post<ResType[]>("/res/getTree", params);
    },
    getResList: (params?: any) => {
      return http.post<ResType[]>(`/res/getList`, params);
    },
    deleteRes: (ids: string[]) => {
      return http.post(`/res/delete`, ids);
    },
    changeGlobal: (params: ResGlobal) => {
      return http.post("/res/changeGlobal", params);
    },
    changeStatus: (id: string, disabled: boolean) => {
      return http.post("/res/changeStatus", { id, disabled });
    },
    addOrUpdate: (params: Partial<ResType>) => {
      return http.post(`/res/addOrUpdate`, params);
    },
    getUsersByRes: (params?: any) => {
      return http.post<ResPermUser[]>(`/res/getUsersByRes`, params);
    },
    getByUser: (userId: string) => {
      return http.post<ResDto[]>(`/res/getByUser`, { userId });
    },
    getDisabledByUser: (id: string) => {
      return http.post<string[]>("/res/getDisabledByUser", { userId: id });
    },
    operate: (userId: string, resId: string, type: string, includeSub: boolean) => {
      return http.post("/res/operate", { userId, resId, type, includeSub });
    }
  };
};
