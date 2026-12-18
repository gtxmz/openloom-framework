import http from "@/api";

export const datasourceApi = () => {
  return {
    getList: () => {
      return http.post<DataSource[]>("/master/dyDataSource/list");
    },
    getDataSourceConfigs: () => {
      return http.post<DataSourceConfig[]>("/master/dyDataSource/getDataSourceConfigs");
    },
    add: (data: DataSource) => {
      return http.post("/master/dyDataSource/add", data);
    },
    update: (data: DataSource) => {
      return http.post("/master/dyDataSource/update", data);
    },
    start: (id: string) => {
      return http.post("/master/dyDataSource/start", { id });
    },
    stop: (id: string) => {
      return http.post("/master/dyDataSource/stop", { id });
    },
    delete: (id: string) => {
      return http.post("/master/dyDataSource/delete", { id });
    }
  };
};
