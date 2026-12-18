import http from "@/api";
import type { DeptType } from "@/typings/platform/dept";

export const deptApi = () => {
  return {
    getSimpleTree: (compId?: string) => {
      return http.post<SimpleTreeType[]>(`/dept/getSimpleTree` + (compId ? `?compId=${compId}` : ""));
    },
    getPostList: params => {
      return http.post<DeptType[]>(`/dept/getList`, params);
    },
    deletePosts: (ids: string[]) => {
      return http.post(`/dept/delete`, { ids: ids });
    },
    addOrUpdate: (params: DeptType) => {
      return http.post(`/dept/addOrUpdate`, params);
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post(`/dept/changeStatus`, { id, enable });
    }
  };
};
