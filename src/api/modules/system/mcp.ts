import http from "@/api";
import type { PageResult } from "@/api/interface";

export const mcpApi = () => {
  return {
    getList: (params: any) => {
      return http.post<PageResult<McpServer>>("/mcpServer/list", params);
    },
    getById: (id: string) => {
      return http.get<McpServer>(`/mcpServer/getById?id=${id}`);
    },
    save: (data: McpServer) => {
      return http.post<string>("/mcpServer/save", data);
    },
    delete: (ids: string[]) => {
      return http.post("/mcpServer/delete", ids);
    },
    // 工具挂载
    toolList: (serverId: string) => {
      return http.post<McpTool[]>("/mcpServer/toolList", { serverId });
    },
    toolSave: (data: McpTool) => {
      return http.post<string>("/mcpServer/toolSave", data);
    },
    toolDelete: (ids: string[]) => {
      return http.post("/mcpServer/toolDelete", ids);
    },
    // 取 MCP 内建接口定义（编辑工具回显；非 MCP 来源不返回）
    toolApiGetById: (apiId: string) => {
      return http.get<DynamicApi>(`/mcpServer/toolApi/getById?apiId=${apiId}`);
    },
    // 管理态试调（超管；与协议端点共用同一调用服务）
    debugToolList: (serverKey: string) => {
      return http.post<McpToolView[]>("/mcpApi/tools/list", { serverKey });
    },
    debugToolCall: (data: McpToolCallParams) => {
      return http.post<McpToolCallResult>("/mcpApi/tools/call", data);
    },
    // 在线会话（超管；serverKey 为空返回全部服务的会话）
    sessionList: (serverKey?: string) => {
      return http.post<McpSession[]>("/mcpServer/sessionList", { serverKey });
    },
    // MCP 调用日志（超管；不依赖全局接口日志开关）
    callLogList: (params: McpCallLogQueryParams) => {
      return http.post<PageResult<McpCallLog>>("/log/mcpLog/list", params);
    },
    // 调用日志参数原文全文（已转存为正文文件时由文件服务读取）
    callLogPayload: (id: string) => {
      return http.post<string>("/log/mcpLog/payload", { id });
    }
  };
};