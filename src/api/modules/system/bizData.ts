import http from "@/api";
import type { PageSchema } from "@/components/designer/types";

/**
 * 通用业务数据运行时 API（按数据模型配置即可读写业务数据，供设计器物料/动态页面调用）
 */
export const bizDataApi = () => {
  return {
    /** 业务数据分页（filters/orders 字段经模型白名单校验） */
    page: (params: ReqBizDataPageParams) => {
      return http.post<BizDataPageResult>("/bizData/page", params);
    },

    /** 业务数据详情（含内置字段） */
    get: (params: { modelId: string; id: string }) => {
      return http.post<Record<string, any>>("/bizData/get", params);
    },

    /** 新增业务数据（自动生成单据号；startFlow 必填，同事务发起流程。数据修改走流程任务办理/编辑流程） */
    save: (data: BizDataSaveParams) => {
      return http.post<BizDataSaveResult>("/bizData/save", data);
    },

    /**
     * 保存发起草稿（新增场景的「保存」）：不写业务主表，只创建 DRAFT 实例 + 开始节点待办，
     * 载荷写入未生效数据；sourceDraftId 命中已有草稿时幂等返回既有实例与任务。不做必填校验。
     */
    saveDraft: (data: BizDataSaveDraftParams) => {
      return http.post<BizDraftSaveResult>("/bizData/saveDraft", data);
    },

    /** 删除流程提交（对已有数据发起删除流程：审批通过后删除业务数据；需业务 delete 权限位；活跃实例时后端拒绝） */
    deleteSubmit: (data: BizDataDeleteSubmitParams) => {
      return http.post<BizDataSaveResult>("/bizData/deleteSubmit", data);
    },

    /** 流程编辑提交（对已有数据发起编辑流程：修改先入暂存，审批通过后写入正式数据；需业务 flowEdit 权限位；活跃实例时后端拒绝） */
    editSubmit: (data: BizDataEditSubmitParams) => {
      return http.post<BizDataSaveResult>("/bizData/editSubmit", data);
    },

    /** 业务数据变更记录分页（流程表单/详情页「数据变更」页签数据源，id 倒序） */
    changes: (params: ReqBizDataChangePageParams) => {
      return http.post<BizDataChangePageResult>("/bizData/changes", params);
    },

    /**
     * 发起表单：绑工作流返回开始节点视图（含合并后 schema），未绑按模型字段自动生成；fields 始终为主表模型字段。
     * dataId 非空为流程编辑场景：返回现有数据行（data）与乐观锁基线（dataVersion）
     * device 为移动端标识：移动端优先取开始节点移动视图、未配置时回落PC视图
     */
    getStartForm: (params: { businessId: string; workflowId?: string; dataId?: string; device?: "pc" | "mobile" }) => {
      return http.post<BizStartForm>("/bizData/getStartForm", params);
    },

    /** 运行态视图 schema（按业务+视图编码/版本取合并后的结构；普通用户可用，page/get/start 任一权限） */
    getViewSchema: (params: { businessId: string; code: string; version?: number }) => {
      return http.post<PageSchema>("/bizData/getViewSchema", params);
    },

    /** 字段库内去重值（distinct 非空值，上限 500），供查询下拉选项 */
    searchOptions: (params: { modelId: string; field: string }) => {
      return http.post<string[]>("/bizData/searchOptions", params);
    },

    /**
     * 选择器分页查询（走 LOOKUP 场景的查询方案：关键字远程搜索 + 服务端/内存分页）
     * @param params 方案ID、关键字与分页参数（modelId 供后端校验方案归属，未快照时可省略）
     */
    lookup: (params: ReqBizDataLookupParams) => {
      return http.post<BizDataLookupResult>("/bizData/lookup", params);
    },

    /**
     * 运行态导出方案选项（业务列表导出设置弹窗）：返回平台导出行数上限与绑定方案的摘要。
     * 只返回导出所需的列与上限，业务用户无需查询方案管理权限。
     * @param params 主模型ID与属性面板绑定的导出方案ID清单
     */
    exportPlans: (params: { modelId: string; planIds: string[] }) => {
      return http.post<BizExportPlanOptions>("/bizData/exportPlans", params);
    },

    /**
     * 运行态列表方案视图（业务列表组件）：返回方案能力声明与查询参数定义。
     * 只返回运行态渲染所需内容，业务用户无需查询方案管理权限。
     * @param params 主模型ID与属性面板绑定的列表方案ID
     */
    listPlanView: (params: { modelId: string; planId: string }) => {
      return http.post<BizQueryPlanRuntimeView>("/bizData/listPlanView", params);
    },

    /**
     * 发起导出任务（异步）：立即返回任务ID，后台逐批生成文件。
     * 全局同一时刻仅允许一个导出任务，重复提交会失败并提示被谁锁定。
     * @param params 导出请求（列与条件以 JSON 串下发，结构见 ReqBizExportStartParams）
     */
    exportStart: (params: ReqBizExportStartParams) => {
      return http.post<string>("/bizData/exportStart", params);
    },

    /** 本人进行中的导出任务（无则 null；关闭弹窗后任务继续，可重入查看） */
    exportCurrent: () => {
      return http.post<BizExportTask | null>("/bizData/exportCurrent", {});
    },

    /** 本人导出历史分页（创建时间倒序） */
    exportHistory: (params: ReqBizExportHistoryParams) => {
      return http.post<BizExportTaskPageResult>("/bizData/exportHistory", params);
    },

    /** 一键清空本人导出历史（仅终态记录，进行中任务不受影响；托管文件一并删除） */
    exportClear: () => {
      return http.post<void>("/bizData/exportClear", {});
    }
  };
};
