import http from "@/api";
import type { PageResult } from "@/api/interface";

export const tokenApi = () => {
  return {
    getList: (params: any) => {
      return http.post<PageResult<Token>>("/token/list", params);
    },
    addOrUpdate: (data: Token) => {
      return http.post("/token/addOrUpdate", data);
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post("/token/changeStatus", { id, enable });
    },
    delete: (id: string) => {
      return http.post("/token/delete", { id });
    },
    refreshPerms: (userId: string) => {
      return http.post("/token/refreshPerms", { userId });
    },
    refreshCache: () => {
      return http.post("/token/refreshCache");
    }
  };
};
