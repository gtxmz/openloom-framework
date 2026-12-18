import http from "@/api";

export const schemaSyncApi = () => {
  return {
    /** 扫描全部受管平台表的结构差异（只读） */
    scan: () => {
      return http.post<SchemaScanResult>("/schemaSync/scan");
    },
    /** 低代码数据模型清单与同步状态（只读） */
    bizModels: () => {
      return http.post<SchemaBizModelDiff[]>("/schemaSync/bizModels");
    },
    /** 执行勾选的差异项（SQL 由后端重扫后生成，前端只回传结构指纹） */
    execute: (data: SchemaExecuteParams) => {
      return http.post<SchemaExecuteResult>("/schemaSync/execute", data);
    }
  };
};
