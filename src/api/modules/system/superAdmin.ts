import http from "@/api";

export const superAdminApi = () => {
  return {
    getList: (params: any) => {
      return http.post<SysAdminItem[]>("/admin/list", params);
    },
    add: (data: { account: string; name: string; totpCode: string }) => {
      return http.post<string>("/admin/add", data);
    }
  };
};
