import http from "@/api";
import type { PageResult } from "@/api/interface";

/**
 * 轻量工作流 API（令牌驱动引擎：待办/实例/表单/进度/意见 + 审批操作 + 代码任务）
 */
export const flowApi = () => {
  return {
    /** 我的待办/已办任务分页 */
    taskPage: (params: ReqFlowTaskPageParams) => {
      return http.post<PageResult<Record<string, any>>>("/flow/taskPage", params);
    },

    /** 抄送事宜分页（流程中心/详情页；恒为当前用户未查看的抄送，查看后不再出现） */
    ccPage: (params: ReqFlowCcPageParams) => {
      return http.post<PageResult<Record<string, any>>>("/flow/ccPage", params);
    },

    /** 标记待办任务已查看（流程中心：NEW 标记消除；幂等） */
    markTaskRead: (params: { taskId: string }) => {
      return http.post("/flow/markTaskRead", params);
    },

    /** 标记抄送已查看（流程中心：查看后从抄送列表消失；幂等） */
    markCcRead: (params: { ccId: string }) => {
      return http.post("/flow/markCcRead", params);
    },

    /** 业务下的工作流下拉选项（详情页工作流名称筛选；普通用户可用） */
    workflowOptions: (params: { businessId: string }) => {
      return http.post<FlowWorkflowOption[]>("/flow/workflowOptions", params);
    },

    /** 流程实例分页（我发起的） */
    instancePage: (params: ReqFlowInstancePageParams) => {
      return http.post<PageResult<Record<string, any>>>("/flow/instancePage", params);
    },

    /** 流程实例管理分页（全量实例，流程干预入口） */
    adminInstancePage: (params: ReqFlowInstancePageParams) => {
      return http.post<PageResult<Record<string, any>>>("/flow/adminInstancePage", params);
    },

    /** 管理端待办分页（超管：按人查全租户 PENDING 待办；ProTable 自带局部 loading，关闭全局遮罩） */
    adminTaskPage: (params: ReqFlowAdminTaskPageParams) => {
      return http.post<PageResult<Record<string, any>>>("/flow/adminTaskPage", params, { loading: false });
    },

    /** 管理员批量转办（超管：跨实例把指定待办统一转交给目标人，返回成功数与失败明细） */
    adminTransfer: (params: ReqFlowAdminTransferParams) => {
      return http.post<FlowAdminTransferResult>("/flow/adminTransfer", params);
    },

    /** 任务处理表单（表单 + 权限 + 进度 + 意见一次返回；device=pc|mobile 选视图） */
    taskForm: (params: { taskId: string; device?: string }) => {
      return http.post<FlowFormData>("/flow/taskForm", params);
    },

    /** 实例表单（页面身份由服务端判定：当前登录人在本实例还有待办则返回办理口径，否则只读详情；device=pc|mobile 选视图） */
    instanceDetail: (params: {
      instanceId: string;
      device?: string;
      detailViewCode?: string;
      detailViewVersion?: string;
      /** 指定办理的待办任务（同实例多条待办时页面内切换用，缺省取最新一条） */
      taskId?: string;
    }) => {
      return http.post<FlowFormData>("/flow/instanceDetail", params);
    },

    /** 业务数据关联的最新流程实例摘要（含当前用户待办任务ID） */
    instanceByData: (params: { modelId: string; dataId: string }) => {
      return http.post<FlowInstanceSummary>("/flow/instanceByData", params);
    },

    /** 业务数据的全部流程实例列表（id 倒序；详情页「历次流程」切换条数据源，建档+各次编辑流程都在内） */
    instanceListByData: (params: { modelId: string; dataId: string }) => {
      return http.post<FlowInstanceListItem[]>("/flow/instanceListByData", params);
    },

    /** 流程进度（生效定义 + 节点状态，供流程图只读渲染） */
    progress: (params: { instanceId: string }) => {
      return http.post<FlowProgress>("/flow/progress", params);
    },

    /** 处理意见/操作记录分页（id 倒序=最新在前；含待办停留时长 durationMillis） */
    recordPage: (params: ReqFlowRecordPageParams) => {
      return http.post<PageResult<FlowRecord>>("/flow/records", params);
    },

    /** 「由上一节点指定人员」探测（只读，模拟本次提交推进：返回将到达的 prev 人工节点清单；无候选/异常时返回空数组） */
    probePrevAssignees: (params: FlowProbePrevParams) => {
      return http.post<FlowPrevAssignee[]>("/flow/probePrevAssignees", params);
    },

    /** 批准（保存节点表单 + 推进流程）；返回 true=实例仍有我的办理中任务，false=已无我的任务 */
    approve: (data: FlowOperateParams) => {
      return http.post<boolean>("/flow/approve", data);
    },

    /** 退回（按节点策略：上一步/发起人/指定节点）；返回 true=实例仍有我的办理中任务，false=已无我的任务 */
    reject: (data: FlowOperateParams) => {
      return http.post<boolean>("/flow/reject", data);
    },

    /** 转办（单人，原任务取消） */
    transfer: (data: FlowOperateParams) => {
      return http.post("/flow/transfer", data);
    },

    /** 加签（仅会签，多人） */
    addSign: (data: FlowOperateParams) => {
      return http.post("/flow/addSign", data);
    },

    /** 抄送（多人，物化抄送并通知） */
    cc: (data: FlowOperateParams) => {
      return http.post("/flow/cc", data);
    },

    /**
     * 保存（仅保存表单，不推进流程）
     *
     * @returns 写入后的数据行版本号（longAsString 序列化为字符串）。保存不重新加载页面，
     *          前端靠它校准本地乐观锁基线：改动不相交时后端会自动重放到当前版本，版本号可能一次跳几级
     */
    save: (data: FlowOperateParams) => {
      return http.post<string>("/flow/save", data);
    },

    /** 作废（实例终止，全部任务取消） */
    void: (data: FlowOperateParams) => {
      return http.post("/flow/void", data);
    },

    /** 重提交（发起人被退回后重新提交，令牌从开始节点重新前进） */
    submit: (data: FlowOperateParams) => {
      return http.post("/flow/submit", data);
    },

    /**
     * 删除开始节点任务对应的流程实例：DRAFT/REJECTED 是否可删由开始节点 deletePolicy 实时决定；
     * 新增数据流程（已入库）连业务数据一并删除，编辑流程只放弃本次修改、业务行保留旧值
     */
    cancelDraft: (params: { taskId: string; instanceId: string }) => {
      return http.post("/flow/cancelDraft", params);
    },

    /** 触发等待事件（恢复 WAITING_EVENT 令牌） */
    triggerEvent: (params: { eventName: string; instanceId?: string }) => {
      return http.post("/flow/triggerEvent", params);
    },

    /** 强制跳转（流程干预：取消在途任务，令牌直达目标人工节点） */
    forceJump: (data: FlowInterveneParams) => {
      return http.post("/flow/forceJump", data);
    },

    /** 强制结束（流程干预：实例置为"强制结束"终态） */
    forceEnd: (data: FlowInterveneParams) => {
      return http.post("/flow/forceEnd", data);
    },

    /** 当前流程定义原文（超管：实例引用版本的实时定义JSON，用于问题分析） */
    instanceDefinition: (params: { instanceId: string }) => {
      return http.post<string>("/flow/instanceDefinition", params);
    }
  };
};
