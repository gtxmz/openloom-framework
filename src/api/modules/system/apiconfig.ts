import http from "@/api";

export const apiConfig = () => {
  return {
    getClientList: () => {
      return http.post<ApiClient[]>("/apiConfig/clientList");
    },
    getSimpleClientList: () => {
      return http.post<SimpleApiClient[]>("/apiConfig/simpleClientList");
    },
    addOrUpdateClient: (client: ApiClient) => {
      return http.post("/apiConfig/addOrUpdateClient", client);
    },
    deleteClient: (ids: string[]) => {
      return http.post("/apiConfig/deleteClient", ids);
    },
    getList: param => {
      return http.post<ApiConfig[]>("/apiConfig/list", param);
    },
    getLabelValueList: () => {
      return http.post<LabelValue[]>("/apiConfig/labelValueList");
    },
    addOrUpdate: (config: ApiConfig) => {
      return http.post("/apiConfig/addOrUpdate", config);
    },
    deleteConfig: (ids: string[]) => {
      return http.post("/apiConfig/delete", ids);
    }
  };
};
