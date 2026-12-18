import http from "@/api";

export const workwxAppApi = () => {
  return {
    getList: () => {
      return http.post<WorkwxApp[]>("/workwxApp/list");
    },
    save: (data: WorkwxApp) => {
      return http.post<string>("/workwxApp/save", data);
    },
    delete: (id: string) => {
      return http.post("/workwxApp/delete", { id });
    }
  };
};
