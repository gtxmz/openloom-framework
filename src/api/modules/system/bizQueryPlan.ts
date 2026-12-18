import http from "@/api";
import type { PageResult } from "@/api/interface";

/**
 * 业务查询方案 API（按模型 + 读场景配置取数方式与能力声明，平台设计端使用）
 */
export const bizQueryPlanApi = () => {
  return {
    /** 查询某模型下的全部方案（读取设置页场景清单，按场景+排序号升序） */
    getModelPlans: (params: { modelId: string }) => {
      return http.post<BizQueryPlanListDTO[]>("/bizQueryPlan/getModelPlans", params);
    },

    /** 查询方案分页列表 */
    getPageList: (params: ReqBizQueryPlanParams) => {
      return http.post<PageResult<BizQueryPlanListDTO>>("/bizQueryPlan/getPageList", params);
    },

    /** 查询方案详情（JSON 配置列已解析为结构化列表） */
    getById: (params: { id: string }) => {
      return http.post<BizQueryPlanDTO>("/bizQueryPlan/getById", params);
    },

    /** 被引用模型的按标识批量取数解析状态（引用字段属性展示「正常/不可用」） */
    getByIdsStatus: (params: { modelId: string }) => {
      return http.post<BizQueryByIdsStatus>("/bizQueryPlan/getByIdsStatus", params);
    },

    /** 新增或更新查询方案 */
    addOrUpdate: (data: BizQueryPlanDTO) => {
      return http.post("/bizQueryPlan/addOrUpdate", data);
    },

    /** 删除查询方案 */
    delete: (params: { id: string }) => {
      return http.post("/bizQueryPlan/delete", params);
    },

    /** 启用/停用查询方案 */
    updateEnabled: (params: { id: string; enabled: boolean }) => {
      return http.post("/bizQueryPlan/updateEnabled", params);
    },

    /** 平台导出行数上限（系统配置 open-loom.biz.export.max-rows，缺失时取平台默认值） */
    exportLimit: () => {
      return http.post<number>("/bizQueryPlan/exportLimit");
    }
  };
};
