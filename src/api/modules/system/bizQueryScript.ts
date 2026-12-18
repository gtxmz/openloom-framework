import http from "@/api";
import type { PageResult } from "@/api/interface";

/**
 * 业务查询脚本 API（设计端查询脚本管理：编辑、编译校验、试运行、版本发布与回滚）
 */
export const bizQueryScriptApi = () => {
  return {
    /** 查询脚本分页列表 */
    getPageList: (params: ReqQueryScriptParams) => {
      return http.post<PageResult<QueryScriptVO>>("/bizQueryScript/page", params);
    },

    /** 查询脚本详情（含脚本内容与声明区） */
    getById: (params: { id: string }) => {
      return http.post<QueryScriptVO>("/bizQueryScript/getById", params);
    },

    /** 新增或更新查询脚本（后端保存时做编译校验与能力声明校验；返回脚本ID，供「保存并发布」续接） */
    addOrUpdate: (data: QueryScript) => {
      return http.post<string>("/bizQueryScript/addOrUpdate", data);
    },

    /** 删除查询脚本 */
    delete: (params: { id: string }) => {
      return http.post("/bizQueryScript/delete", params);
    },

    /** 查询脚本版本分页列表 */
    getPageVersions: (params: { scriptId: string; pageNum: number; pageSize: number }) => {
      return http.post<PageResult<QueryScriptVersion>>("/bizQueryScript/pageVersions", params);
    },

    /** 发布脚本当前内容（生成新版本） */
    publish: (params: { id: string }) => {
      return http.post("/bizQueryScript/publish", params);
    },

    /** 回滚到指定版本 */
    rollback: (params: { id: string; version: number }) => {
      return http.post("/bizQueryScript/rollback", params);
    },

    /** 查询绑定了该脚本的查询方案（发布/删除前的影响提示） */
    getAffectedPlans: (params: { id: string }) => {
      return http.post<BizQueryPlanListDTO[]>("/bizQueryScript/affectedPlans", params);
    },

    /** 试运行脚本（不落库，返回行数据与列对照告警） */
    debug: (params: QueryScriptDebugQuery) => {
      return http.post<QueryScriptDebugResult>("/bizQueryScript/debug", params);
    }
  };
};
