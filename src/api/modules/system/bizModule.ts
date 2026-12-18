import http from "@/api";

/**
 * 业务模块管理 API
 */
export const bizModuleApi = () => {
  return {
    /** 获取模块列表（平铺，按排序号/名称升序） */
    getModuleList: () => {
      return http.post<BizModule[]>("/bizModule/getModuleList");
    },

    /** 新增或更新模块（有 id 为更新，无 id 为新增；system 由后端控制，前端新增恒为 false） */
    addOrUpdateModule: (module: BizModule) => {
      return http.post("/bizModule/addOrUpdateModule", module);
    },

    /** 删除模块（该模块下存在业务时后端拒绝删除） */
    deleteModule: (id: string) => {
      return http.post("/bizModule/deleteModule", { id });
    },

    /** 查询某模块下的业务列表（不分页；moduleId 为空时返回全部业务） */
    getBusinessList: (params: { moduleId?: string }) => {
      return http.post<Business[]>("/bizModule/getBusinessList", params);
    },

    /** 查询业务详情（不存在时 data 为 null） */
    getBusiness: (id: string) => {
      return http.post<Business | null>("/bizModule/getBusiness", { id });
    },

    /** 新增或更新业务（有 id 为更新，无 id 为新增） */
    addOrUpdateBusiness: (business: Business) => {
      return http.post("/bizModule/addOrUpdateBusiness", business);
    },

    /** 删除业务（业务下仍有模型/视图/打印模板/脚本/工作流/读取设置/查询脚本、存在在途流程实例或被动态页面引用时，后端拒绝并列出原因） */
    deleteBusiness: (id: string) => {
      return http.post("/bizModule/deleteBusiness", { id });
    }
  };
};
