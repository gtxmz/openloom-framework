import http from "@/api";

export const configApi = () => {
  return {
    getList: param => {
      return http.post<Config[]>("/config/list", param);
    },
    addOrUpdate: (config: Config) => {
      return http.post("/config/addOrUpdate", config);
    },
    deleteConfig: (id: string) => {
      return http.post("/config/delete", { id });
    },
    reloadCache: () => {
      return http.post("/config/reloadCache");
    },
    batchUpdate: (configs: SimpleConfig[]) => {
      return http.post("/config/batchUpdate", configs);
    }
  };
};
