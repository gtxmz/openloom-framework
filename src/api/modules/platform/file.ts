import http from "@/api";
import type { PageResult } from "@/api/interface";

export const fileApi = () => {
  return {
    deleteFile: (fileId: string) => {
      return http.post(`/file/delete`, { fileId });
    },
    getList: params => {
      return http.post<PageResult<FileProps[]>>("/file/list", params);
    }
  };
};
