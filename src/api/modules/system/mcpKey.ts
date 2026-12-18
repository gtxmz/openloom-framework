import http from "@/api";
import type { PageResult } from "@/api/interface";

export const mcpKeyApi = () => {
  return {
    getList: (params: McpKeyQueryParams) => {
      return http.post<PageResult<McpKey>>("/mcpKey/list", params);
    },
    getById: (id: string) => {
      return http.get<McpKey>(`/mcpKey/getById?id=${id}`);
    },
    // 新建返回明文密钥（仅此一次），编辑只返回ID
    save: (data: McpKeySaveParams) => {
      return http.post<McpKeySaveResult>("/mcpKey/save", data);
    },
    delete: (ids: string[]) => {
      return http.post("/mcpKey/delete", ids);
    },
    // 授权勾选树（服务 → 工具）
    grantTree: () => {
      return http.post<McpKeyGrantServer[]>("/mcpKey/grantTree");
    }
  };
};