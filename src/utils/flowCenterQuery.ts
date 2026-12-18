/**
 * 流程中心查询层（PC 渲染器 / PC 事宜详情页 / 移动端渲染器共用）
 *
 * 查询参数口径的唯一事实源：与 `flowCenterDetail/index.vue` 原 requestApi 逐字对齐，
 * 只做两件事——按事宜分派接口、把空值归一为不传（避免空串/空数组改变后端语义）。
 * `moduleId` 仅用于前端收窄业务下拉，永不提交。
 */
import { flowApi } from "@/api/modules/system/flow";
import type { PageResult } from "@/api/interface";

/** 流程中心 5 个事宜 */
export type FlowCenterTabKey = "todo" | "done" | "cc" | "overdue" | "mine";

/** 事宜定义 */
export interface FlowCenterTabDef {
  key: FlowCenterTabKey;
  label: string;
  /** 3 = 标题 | 发起人 | 日期；2 = 组合标题 | 附加列 */
  columns: 2 | 3;
  /** 标签名是否附带数量（PC 口径：仅待办/抄送/超时） */
  showCount: boolean;
}

/** 事宜定义（标签文本与顺序与 PC 流程中心一致） */
export const FLOW_CENTER_TAB_DEFS: readonly FlowCenterTabDef[] = [
  { key: "todo", label: "待办事宜", columns: 3, showCount: true },
  { key: "done", label: "已办事宜", columns: 2, showCount: false },
  { key: "cc", label: "抄送事宜", columns: 3, showCount: true },
  { key: "overdue", label: "超时流程", columns: 3, showCount: true },
  { key: "mine", label: "我的请求", columns: 2, showCount: false }
];

/** 流程中心查询条件（5 个事宜共享一套） */
export interface FlowCenterFilterState {
  /** 流程标题关键词 */
  keyword?: string;
  /** 模块：仅前端收窄业务下拉，永不提交 */
  moduleId?: string;
  /** 业务 */
  businessId?: string;
  /** 工作流 */
  workflowId?: string;
  /** 当前节点名称（模糊） */
  currentNodeNames?: string;
  /** 创建日期范围（yyyy-MM-dd 两元素数组） */
  startDateRange?: string[];
  /** 接收日期范围（yyyy-MM-dd 两元素数组） */
  receiveDateRange?: string[];
  /** 操作时间范围（yyyy-MM-dd 两元素数组；仅已办提交） */
  operateDateRange?: string[];
  /** 实例状态码（单值；我的请求提交时数组化） */
  state?: string;
}

/** 空查询条件 */
export function createEmptyFlowCenterFilter(): FlowCenterFilterState {
  return {};
}

/** 分页参数 */
export interface FlowCenterPageQuery {
  pageNum: number;
  pageSize: number;
}

/** 事宜对应的接口名 */
export type FlowCenterRequestApi = "taskPage" | "ccPage" | "instancePage";

/** 一次事宜查询的接口与参数 */
export interface FlowCenterPageRequest {
  api: FlowCenterRequestApi;
  params: Record<string, any>;
}

/** 空串视为未填（保持原值不做 trim，与 PC 输入直传口径一致） */
function textParam(value?: string | null): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** 日期范围只认完整的两元素区间；空数组/残缺数组视为未填 */
function rangeParam(value?: string[] | null): string[] | undefined {
  return Array.isArray(value) && value.length === 2 && !!value[0] && !!value[1] ? value : undefined;
}

/**
 * 构造事宜分页请求（纯函数）：
 * - 待办：taskPage(state=PENDING)、已办：taskPage(state=DONE) + 操作时间、超时：taskPage(overdue=true)，三者状态筛选参数名为 instanceState；
 * - 抄送：ccPage(state)；我的请求：instancePage(state 数组)。
 */
export function buildFlowCenterPageRequest(
  tab: FlowCenterTabKey,
  page: FlowCenterPageQuery,
  filter: FlowCenterFilterState = {}
): FlowCenterPageRequest {
  const params: Record<string, any> = { pageNum: page.pageNum, pageSize: page.pageSize };
  const keyword = textParam(filter.keyword);
  const businessId = textParam(filter.businessId);
  const workflowId = textParam(filter.workflowId);
  const currentNodeNames = textParam(filter.currentNodeNames);
  const startDateRange = rangeParam(filter.startDateRange);
  const receiveDateRange = rangeParam(filter.receiveDateRange);
  const operateDateRange = rangeParam(filter.operateDateRange);
  const state = textParam(filter.state);
  if (keyword) params.keyword = keyword;
  if (businessId) params.businessId = businessId;
  if (workflowId) params.workflowId = workflowId;
  if (currentNodeNames) params.currentNodeNames = currentNodeNames;
  if (startDateRange) params.startDateRange = startDateRange;
  if (receiveDateRange) params.receiveDateRange = receiveDateRange;

  switch (tab) {
    case "todo":
      params.state = "PENDING";
      if (state) params.instanceState = state;
      return { api: "taskPage", params };
    case "done":
      params.state = "DONE";
      if (state) params.instanceState = state;
      if (operateDateRange) params.operateDateRange = operateDateRange;
      return { api: "taskPage", params };
    case "overdue":
      params.overdue = true;
      if (state) params.instanceState = state;
      return { api: "taskPage", params };
    case "cc":
      if (state) params.state = state;
      return { api: "ccPage", params };
    default:
      if (state) params.state = [state];
      return { api: "instancePage", params };
  }
}

/** 按事宜查询一页数据（返回行数组与总数） */
export async function requestFlowCenterPage(
  tab: FlowCenterTabKey,
  page: FlowCenterPageQuery,
  filter: FlowCenterFilterState = {}
): Promise<PageResult<Record<string, any>>> {
  const { api, params } = buildFlowCenterPageRequest(tab, page, filter);
  const client = flowApi();
  const res =
    api === "taskPage"
      ? await client.taskPage(params as ReqFlowTaskPageParams)
      : api === "ccPage"
        ? await client.ccPage(params as ReqFlowCcPageParams)
        : await client.instancePage(params as ReqFlowInstancePageParams);
  const result = res.data;
  return {
    data: result?.data ?? [],
    total: result?.total ?? 0,
    pageNum: page.pageNum,
    pageSize: page.pageSize
  };
}

/** 取事宜的全量数量（不带查询条件；仅用于标签数量） */
export async function requestFlowCenterCount(tab: FlowCenterTabKey): Promise<number> {
  const result = await requestFlowCenterPage(tab, { pageNum: 1, pageSize: 1 });
  return result.total;
}

/** 日期取 yyyy-MM-dd（后端时间为 yyyy-MM-dd HH:mm:ss 字符串） */
export function flowCenterDateOnly(value: any): string {
  const text = String(value ?? "");
  return text ? text.slice(0, 10) : "";
}

/** 组合串：标题 - 申请人 - 提交日期（已办/我的请求首列） */
export function flowCenterComboTitle(title: any, initiator: any, date: any): string {
  return [title, initiator, flowCenterDateOnly(date)]
    .map(value => String(value ?? ""))
    .filter(Boolean)
    .join(" - ");
}

/** 行标题：已办/我的请求为组合串，其余为流程标题 */
export function flowCenterRowTitle(tab: FlowCenterTabKey, row: Record<string, any>): string {
  if (tab === "done") return flowCenterComboTitle(row.instanceTitle, row.initiatorName, row.submitTime);
  if (tab === "mine") return flowCenterComboTitle(row.title, row.initiatorName, row.startTime);
  return String(row.instanceTitle ?? "");
}

/** 2 列事宜的附加列：已办=办结时间（与「按我审批时间倒序」口径一致）；我的请求=发起者名称 */
export function flowCenterRowExtra(tab: FlowCenterTabKey, row: Record<string, any>): string {
  if (tab === "done") return String(row.finishTime ?? "");
  return String(row.initiatorName ?? "");
}

/** 未查看判定（仅待办/抄送/超时展示加粗与 NEW；查看后抄送/超时从列表消失） */
export function flowCenterRowUnread(tab: FlowCenterTabKey, row: Record<string, any>): boolean {
  return (tab === "todo" || tab === "cc" || tab === "overdue") && row.isRead === false;
}

/** 草稿行判定（任务行带 instanceState；草稿实例无业务行，列表上加「草稿」标记） */
export function flowCenterRowDraft(tab: FlowCenterTabKey, row: Record<string, any>): boolean {
  return (tab === "todo" || tab === "overdue") && row.instanceState === "DRAFT";
}
