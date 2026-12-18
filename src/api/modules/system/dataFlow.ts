import http from "@/api";
import type { PageResult } from "@/api/interface";
import type {
  DfMaterializeBudget,
  DfNodeTypeMeta,
  DfNotifyChannel,
  DfNotifyChannelType
} from "@/components/DataFlowEditor/types/meta";

/**
 * 数据处理流设计/运行辅助接口。
 * <p>流程定义的保存与发布由宿主完成（动态接口 / 定时任务），本模块不提供流管理端点。</p>
 */
export const dataFlow = () => {
  return {
    /** 节点库：按场景下发（API 含「接口输出」；TASK 不含），缺省 API；options 可关闭全局弹错/加载（帮助中心自包含拉取） */
    nodeTypes: (scene: DataFlowOwnerType = "API", options?: { silent?: boolean; loading?: boolean }) => {
      return http.post<DfNodeTypeMeta[]>("/dataflow/nodeTypes", { scene }, options);
    },
    /** 物化预算上限（关联/聚合/排序/行列转换的内存约束，界面展示与运行同源；静默失败由调用方降级） */
    materializeBudget: () => {
      return http.post<DfMaterializeBudget>("/dataflow/materializeBudget", {}, { silent: true, loading: false });
    },
    /** 校验内联定义（结构 + 场景规则） */
    validate: (params: { definition: string; scene: DataFlowOwnerType }) => {
      return http.post<DataFlowValidateResult>("/dataflow/validate", params);
    },
    /** 试运行：直接以编辑中定义执行，不落运行实例，写节点自动转 dry-run */
    testRun: (params: DataFlowTestRunParams) => {
      return http.post<DataFlowTestResult>("/dataflow/testRun", params);
    },
    /** 取消运行中实例（返回是否命中运行中实例） */
    cancel: (runId: string) => {
      return http.post<boolean>("/dataflow/cancel", { runId });
    },
    /** 分页查询运行记录（按宿主 ownerType/ownerId 过滤） */
    runList: (param: any) => {
      return http.post<PageResult<DataFlowRun>>("/dataflow/runList", param);
    },
    runDetail: (id: string) => {
      return http.post<DataFlowRun>(`/dataflow/runDetail?id=${id}`);
    },
    /** 节点级运行记录（运行记录页节点时间轴） */
    runNodes: (runId: string) => {
      return http.post<DataFlowRunNode[]>("/dataflow/runNodes", { runId });
    },
    /** 运行日志（传 afterId 时只取该日志之后的增量；不传取最近一批） */
    runLogs: (runId: string, afterId?: string) => {
      const query = `runId=${encodeURIComponent(runId)}${afterId ? `&afterId=${encodeURIComponent(afterId)}` : ""}`;
      return http.post<DataFlowRunLog[]>(`/dataflow/runLogs?${query}`);
    },
    /** 读取节点样例数据（PayloadStore 正文） */
    readSample: (nodeRecordId: string) => {
      return http.post<string>(`/dataflow/readSample?nodeRecordId=${nodeRecordId}`);
    },
    /** 节点预览：按单节点当前配置取少量数据（限行/限时、只读、缺变量按 NULL 绑定并回告） */
    preview: (params: DataFlowPreviewParams) => {
      return http.post<DataFlowPreviewResult>("/dataflow/preview", params);
    },
    /** 可选命名空间清单（选表控件第一级：目录 + 模式） */
    metaNamespaces: (dsName?: string) => {
      return http.post<DataFlowNamespace[]>("/dataflow/meta/namespaces", { dsName });
    },
    /** 命名空间内的表/视图清单（选表控件第二级） */
    metaTables: (params: { dsName?: string; catalog?: string; schema?: string; keyword?: string }) => {
      return http.post<DataFlowTableMeta[]>("/dataflow/meta/tables", params);
    },
    /** 表的真实列清单（选表模式列勾选用；options 可关闭全局弹错/加载） */
    metaColumns: (
      params: { dsName?: string; catalog?: string; schema?: string; table: string },
      options?: { silent?: boolean; loading?: boolean }
    ) => {
      return http.post<DataFlowColumnMeta[]>("/dataflow/meta/columns", params, options);
    },
    /** 更新目标表：按列定义创建表或补列（只 CREATE TABLE / ADD COLUMN，不修改既有列） */
    syncTableColumns: (params: DataFlowSyncColumnsParams) => {
      return http.post<DataFlowSyncColumnsResult>("/dataflow/meta/syncTableColumns", params);
    },
    /** 通知渠道实例清单（options 可关闭全局弹错/加载：控件初始化静默、管理弹窗主动加载弹错） */
    notifyChannelList: (options?: { silent?: boolean; loading?: boolean }) => {
      return http.post<DfNotifyChannel[]>("/dataflow/notifyChannel/list", {}, options);
    },
    /** 通知渠道类型（参数表单字段由后端发送器声明） */
    notifyChannelTypes: (options?: { silent?: boolean; loading?: boolean }) => {
      return http.post<DfNotifyChannelType[]>("/dataflow/notifyChannel/types", {}, options);
    },
    /** 保存通知渠道实例（有 id 更新，无 id 新增；params 按类型参数表单组织） */
    notifyChannelSave: (params: DfNotifyChannel) => {
      return http.post<string>("/dataflow/notifyChannel/save", params);
    },
    /** 删除通知渠道实例（逻辑删除） */
    notifyChannelDelete: (id: string) => {
      return http.post<boolean>("/dataflow/notifyChannel/delete", { id });
    }
  };
};
