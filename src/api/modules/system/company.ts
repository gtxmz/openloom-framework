import http from "@/api";

export const companyApi = () => {
  return {
    getList: param => {
      return http.post<Company[]>("/company/list", param);
    },
    addOrUpdate: (company: Company) => {
      return http.post("/company/addOrUpdate", company);
    },
    changeStatus: (id: string, enable: boolean) => {
      return http.post("/company/changeStatus", { id, enable });
    }
  };
};
