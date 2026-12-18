import http from "@/api";

/**
 * 外部只读模型数据源 API（sys_biz_ext_source，与数据模型一对一）。
 *
 * 外部模型不建表、不参与表同步，读走动态数据源连接池；写入与绑定可编辑工作流由后端拦截。
 * 模型本身（名称/编码/模型类型/storageType）仍由 bizDesignApi().addOrUpdateDataModel 保存，
 * 本工厂只维护外部源配置（数据源/对象类型/对象名/租户隔离列）。
 */
export const bizExtSourceApi = () => {
  return {
    /** 查询模型的外部源配置（模型非外部只读时返回空） */
    get: (modelId: string) => {
      return http.post<BizExtSource | null>("/bizExtSource/getByModelId", { modelId });
    },

    /** 新增或更新外部源配置（按 modelId 一对一；外部模型恒只读） */
    save: (source: BizExtSource) => {
      return http.post("/bizExtSource/save", source);
    }
  };
};
