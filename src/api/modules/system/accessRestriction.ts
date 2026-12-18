import http from "@/api";
export const accessRestrictionApi = () => {
  return {
    getList: () => {
      return http.post("/ar/list");
    },
    refresh: () => {
      return http.post("/ar/refresh");
    },
    viewCache: () => {
      return http.post<any>("/ar/viewCache");
    },
    addOrUpdate: (data: AccessRestriction) => {
      return http.post("/ar/addOrUpdate", data);
    },
    delete: (ids: string[]) => {
      return http.post("/ar/delete", ids);
    }
  };
};
