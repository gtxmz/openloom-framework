/**
 * 在线组件可用平台 SDK
 * 保存时 import 白名单仅放行 "vue" 与 "@open-loom.com/sdk"，其余裸模块直接报错。
 */

import http from "@/api/index";
import type { ResultData } from "@/api/interface";
import { bizDataApi } from "@/api/modules/system/bizData";
import { flowApi } from "@/api/modules/system/flow";
import { Message } from "@/utils/message";
import { buildFileContextHeaders, buildFileUrl } from "@/utils/fileContext";
import { dyDictApi } from "@/api/modules/system/dict";
import { aiChatApi } from "@/api/modules/system/ai";
import { useAiChatStream } from "@/components/designer/materials/ai/useAiChatStream";

/** 平台消息提示（PC 用 Element Plus，移动端用 Vant，自动按运行环境切换） */
export interface OnlineComponentUi {
  success(message: string): void;
  error(message: string): void;
  warning(message: string): void;
  info(message: string): void;
  notify(type: "primary" | "success" | "warning" | "error", message: string, title?: string, duration?: number): Promise<void>;
  confirm(message: string, title?: string, options?: Record<string, any>): Promise<any>;
}

/**
 * 平台 HTTP 封装的公开形态
 * 用显式接口收窄类型，避免注入对象把内部请求类（含私有成员）带给产物声明
 */
export interface OnlineComponentHttp {
  get<T>(url: string, params?: object, object?: object): Promise<ResultData<T>>;
  post<T>(url: string, params?: object | string, object?: object): Promise<ResultData<T>>;
  put<T>(url: string, params?: object, object?: object): Promise<ResultData<T>>;
  delete<T>(url: string, params?: any, object?: object): Promise<ResultData<T>>;
  download(url: string, params?: object, object?: object): Promise<BlobPart>;
}

/** 行权限（表单页写入 __rowPerm 的运行时结构；未下发表示不限制） */
export interface OnlineRowPerm {
  create: boolean;
  update: boolean;
  delete: boolean;
}

/** 列权限项（表单页写入 __columnPerms 的运行时结构） */
export interface OnlineColumnPerm {
  perm?: string | null;
  required?: boolean;
}

/** 明细容器从平台接收权限所需的最小 props 形态 */
export interface OnlinePermProps {
  __rowPerm?: Partial<OnlineRowPerm> | null;
  __columnPerms?: Record<string, OnlineColumnPerm> | null;
}

/** 列是否可写（未配置或 REQUIRED/EDITABLE） */
function isColumnWritable(perm?: string | null): boolean {
  return perm === undefined || perm === null || perm === "REQUIRED" || perm === "EDITABLE";
}

/**
 * 明细容器行列权限工具（纯函数，可直接在 SFC 模板中调用）。
 * 口径与平台内置明细容器一致：未下发权限时不限制；update=false 时已保存行锁定。
 */
export const onlinePerm = {
  /** 行权限：未下发视为全允许 */
  row(props: OnlinePermProps): OnlineRowPerm {
    const raw = props?.__rowPerm;
    return {
      create: raw?.create !== false,
      update: raw?.update !== false,
      delete: raw?.delete !== false
    };
  },
  /** 是否可新增/复制行 */
  canCreateRow(props: OnlinePermProps): boolean {
    return onlinePerm.row(props).create;
  },
  /** 是否可删除行 */
  canDeleteRow(props: OnlinePermProps): boolean {
    return onlinePerm.row(props).delete;
  },
  /** 行是否锁定：整表 update=false 时已保存行（有 id）不可编辑，新行仍可填写 */
  isRowLocked(props: OnlinePermProps, row: unknown): boolean {
    if (onlinePerm.row(props).update) return false;
    const id = (row as { id?: unknown } | null | undefined)?.id;
    return id !== undefined && id !== null && id !== "";
  },
  /** 列是否可写（未配置的列按可写处理） */
  isColumnWritable(props: OnlinePermProps, field: string): boolean {
    return isColumnWritable(props?.__columnPerms?.[field]?.perm);
  },
  /** 列是否隐藏 */
  isColumnHidden(props: OnlinePermProps, field: string): boolean {
    return props?.__columnPerms?.[field]?.perm === "HIDDEN";
  }
};

/** 业务数据筛选算子（与后端 BizDataFilterOp 枚举一致） */
export type OnlineBizFilterOp =
  | "eq"
  | "ne"
  | "like"
  | "gt"
  | "ge"
  | "lt"
  | "le"
  | "in"
  | "notIn"
  | "between"
  | "isNull"
  | "isNotNull"
  | "fset"
  | "jset";

/** 业务数据筛选条件（field 必须为模型字段名，后端做白名单校验） */
export interface OnlineBizFilter {
  field: string;
  op?: OnlineBizFilterOp;
  value?: any;
  /** between 算子的第二个值 */
  value2?: any;
}

/** 业务数据排序 */
export interface OnlineBizOrder {
  field: string;
  dir?: "asc" | "desc";
}

/** 业务数据分页查询参数 */
export interface OnlineBizQueryParams {
  /** 主表模型 ID（业务列表通常来自 props.modelId） */
  modelId: string;
  pageNum?: number;
  pageSize?: number;
  filters?: OnlineBizFilter[];
  orders?: OnlineBizOrder[];
  /** 平台注入条件（关联列表按主表记录注入，后端二次校验） */
  injectedFilters?: OnlineBizFilter[];
  /** 查询方案 ID（为空走模型默认查询） */
  planId?: string;
  /** 查询方案参数值 */
  params?: Record<string, any>;
}

/** 业务数据分页结果 */
export interface OnlineBizPageResult {
  data: Record<string, any>[];
  total: number;
  /** 总数语义（仅查询方案取数时返回；缺省视为精确） */
  totalMode?: string;
  /** 方案执行告警 */
  warnings?: string[];
  /** 方案能力声明（filter/sort/exactTotal/export/keyword） */
  capabilities?: string[];
  [key: string]: any;
}

/** 业务数据详情参数 */
export interface OnlineBizDetailParams {
  modelId: string;
  id: string;
}

/** 新增业务数据参数（数据修改走流程任务办理或编辑流程） */
export interface OnlineBizSaveParams {
  modelId: string;
  /** 表单数据（key=数据库字段名） */
  data: Record<string, any>;
  /** 发起工作流（必填，平台不允许无工作流直接新增） */
  startFlow: { workflowId: string; title?: string; nextAssignees?: Record<string, string[]> };
  draftId?: string;
  /** 已移除、待保存后清理的附件 ID */
  removedFileIds?: string[];
}

/** 流程编辑提交参数（修改先入暂存，审批通过后生效） */
export interface OnlineBizEditParams {
  modelId: string;
  dataId: string;
  workflowId: string;
  data: Record<string, any>;
  /** 乐观锁基线版本号（详情行返回的版本值） */
  version?: string;
  nextAssignees?: Record<string, string[]>;
  removedFileIds?: string[];
}

/** 删除流程提交参数（审批通过后删除业务数据） */
export interface OnlineBizDeleteParams {
  modelId: string;
  dataId: string;
  workflowId: string;
  title?: string;
  reason?: string;
  nextAssignees?: Record<string, string[]>;
}

/** 保存发起草稿参数（不写业务主表，只落未生效数据） */
export interface OnlineBizSaveDraftParams {
  businessId: string;
  workflowId: string;
  data: Record<string, any>;
  sourceDraftId?: string;
  removedFileIds?: string[];
}

/** 保存结果 */
export interface OnlineBizSaveResult {
  id: string;
  billNo?: string;
  flowRelId?: string;
  instanceId?: string;
}

/** 草稿保存结果 */
export interface OnlineBizSaveDraftResult {
  dataId?: string;
  instanceId?: string;
  taskId?: string;
  version?: string;
}

/** 字段候选参数（库内去重值，上限 500） */
export interface OnlineBizOptionsParams {
  modelId: string;
  field: string;
}

/** 选择器查询参数（LOOKUP 场景查询方案） */
export interface OnlineBizLookupParams {
  modelId?: string;
  planId: string;
  keyword?: string;
  parentValue?: string;
  pageNum?: number;
  pageSize?: number;
}

/** 选择器选项行 */
export interface OnlineBizLookupItem {
  label: string;
  value: any;
  parentValue?: string;
  hasChildren?: boolean;
  children?: OnlineBizLookupItem[];
  [key: string]: any;
}

/** 选择器查询结果 */
export interface OnlineBizLookupResult {
  data: OnlineBizLookupItem[];
  total: number;
  totalMode?: string;
  warnings?: string[];
  /** FLAT / TREE */
  optionFormat?: string;
  /** PAGED / FULL / LAZY */
  loadMode?: string;
  keywordEnabled?: boolean;
  [key: string]: any;
}

/** 变更记录分页参数 */
export interface OnlineBizChangeParams {
  modelId: string;
  dataId: string;
  pageNum?: number;
  pageSize?: number;
}

/** 变更记录分页结果 */
export interface OnlineBizChangesResult {
  data: Array<Record<string, any>>;
  total: number;
  [key: string]: any;
}

/** 发起表单参数（dataId 非空为流程编辑场景） */
export interface OnlineBizStartFormParams {
  businessId: string;
  workflowId?: string;
  dataId?: string;
  device?: "pc" | "mobile";
}

/** 发起表单结果（视图 schema + 模型字段 + 现有数据行） */
export interface OnlineBizStartForm {
  /** view=工作流节点视图 / auto=按模型字段自动生成 */
  source: "view" | "auto";
  code?: string;
  version?: number;
  viewId?: string;
  modelId?: string;
  /** 合并后的视图结构（source=view） */
  schema?: any;
  /** 主表模型字段 */
  fields?: any[];
  /** 子表模型 key 列表（动态行按此 key 随主表数据提交） */
  subModelKeys?: string[];
  /** 现有数据行（流程编辑场景） */
  data?: Record<string, any>;
  /** 现有数据行乐观锁版本号 */
  dataVersion?: string;
  [key: string]: any;
}

/** 运行态视图 schema 参数 */
export interface OnlineBizViewSchemaParams {
  businessId: string;
  code: string;
  version?: number;
}

/** 业务数据读写能力（按模型配置读写业务数据，鉴权与拦截器同平台页面） */
export interface OnlineComponentBiz {
  /** 分页查询（filters/orders 经后端模型白名单校验） */
  query(params: OnlineBizQueryParams): Promise<OnlineBizPageResult>;
  /** 单条详情（含内置字段与子表行） */
  detail(params: OnlineBizDetailParams): Promise<Record<string, any>>;
  /** 新增并拉起工作流 */
  save(params: OnlineBizSaveParams): Promise<OnlineBizSaveResult>;
  /** 流程编辑提交（审批通过后生效） */
  edit(params: OnlineBizEditParams): Promise<OnlineBizSaveResult>;
  /** 删除流程提交（审批通过后删除） */
  remove(params: OnlineBizDeleteParams): Promise<OnlineBizSaveResult>;
  /** 保存发起草稿（不落业务主表） */
  saveDraft(params: OnlineBizSaveDraftParams): Promise<OnlineBizSaveDraftResult>;
  /** 字段库内去重值（下拉候选） */
  options(params: OnlineBizOptionsParams): Promise<string[]>;
  /** 选择器查询（LOOKUP 查询方案） */
  lookup(params: OnlineBizLookupParams): Promise<OnlineBizLookupResult>;
  /** 变更记录分页 */
  changes(params: OnlineBizChangeParams): Promise<OnlineBizChangesResult>;
  /** 发起表单（视图结构与模型字段） */
  startForm(params: OnlineBizStartFormParams): Promise<OnlineBizStartForm>;
  /** 运行态视图 schema */
  viewSchema(params: OnlineBizViewSchemaParams): Promise<any>;
}

/** 文件上传上下文（由宿主页面注入，经 props.__host.uploadContext 下发） */
export interface OnlineUploadContext {
  type: "FLOW" | "BIZ_DATA" | "BIZ_DATA_DRAFT" | "PAGE";
  id: string;
  modelId?: string;
  /** 只读上下文：可预览/下载，禁止上传与删除 */
  readonly?: boolean;
}

/** 文件上传选项 */
export interface OnlineFileUploadOptions {
  /** 上传上下文（由调用方传入，通常取 props.__host.uploadContext） */
  context?: OnlineUploadContext | null;
  /** 上传进度回调（0-100） */
  onProgress?: (percent: number) => void;
  /** 上传地址（缺省 /common/upload） */
  action?: string;
}

/** 文件信息条目（/common/fileName 返回） */
export interface OnlineFileInfo {
  /** 文件 ID */
  id: string;
  /** 文件名（查询失败时为 ID） */
  fileName: string;
  /** 文件大小（字节，部分服务端返回字符串） */
  size?: number | string;
  /** 上传时间 */
  createTime?: string;
}

/** 文件信息查询选项 */
export interface OnlineFileInfoOptions {
  /** 上传上下文（缺省取 props.__host.uploadContext） */
  context?: OnlineUploadContext | null;
  /** 查询地址（缺省 /common/fileName，与内置上传组件的 fileNameAction 同口径） */
  action?: string;
}

/** 表单级文件登记表（宿主经 props.__host.fileRegistry 下发，仅供 sdk.file 使用） */
export interface OnlineFileRegistry {
  register(ids: Iterable<string>): void;
  registerSessionUpload(id: string): void;
  unregisterSessionUpload(id: string): void;
  isSessionUpload(id: string): boolean;
}

/** 文件能力（上传/删除/预览地址/文件名反查/附件登记） */
export interface OnlineComponentFile {
  /** 上传文件，返回文件 ID（写入表单字段的附件ID） */
  upload(file: File | Blob, options?: OnlineFileUploadOptions): Promise<string>;
  /** 删除文件（仅本会话新上传未随表单保存的文件可直接删除） */
  remove(fileId: string, options?: { context?: OnlineUploadContext | null }): Promise<void>;
  /** 附件预览/下载地址（自动追加文件上下文与分享标识） */
  url(rawUrl: string, context?: OnlineUploadContext | null): string;
  /** 按 ID 反查文件名与大小；无上下文时不发请求，直接以 ID 兜底 */
  info(ids: string[], options?: OnlineFileInfoOptions): Promise<OnlineFileInfo[]>;
  /** 登记表单当前引用的附件（保存时据此清理已移除的附件） */
  register(ids: Iterable<string>, registry?: OnlineFileRegistry | null): void;
  /** 登记本会话新上传的附件：移除时立即清理，不必等保存 */
  registerSessionUpload(id: string, registry?: OnlineFileRegistry | null): void;
  /** 把已删除的会话上传移出登记表 */
  unregisterSessionUpload(id: string, registry?: OnlineFileRegistry | null): void;
  /** 是否为本次会话新上传、尚未随表单保存过的附件 */
  isSessionUpload(id: string, registry?: OnlineFileRegistry | null): boolean;
}

/** 业务数据能力实现：接口返回的 data 直接透出，异常由调用方 try/catch */
const onlineBiz: OnlineComponentBiz = {
  query: params => bizDataApi().page({ pageNum: 1, pageSize: 20, ...params }).then(r => r.data as OnlineBizPageResult),
  detail: params => bizDataApi().get(params).then(r => r.data ?? {}),
  save: params => bizDataApi().save(params).then(r => r.data as OnlineBizSaveResult),
  edit: params => bizDataApi().editSubmit(params).then(r => r.data as OnlineBizSaveResult),
  remove: params => bizDataApi().deleteSubmit(params).then(r => r.data as OnlineBizSaveResult),
  saveDraft: params => bizDataApi().saveDraft(params).then(r => r.data as OnlineBizSaveDraftResult),
  options: params => bizDataApi().searchOptions(params).then(r => r.data ?? []),
  lookup: params =>
    bizDataApi()
      .lookup({ keyword: "", pageNum: 1, pageSize: 20, ...params })
      .then(r => r.data as OnlineBizLookupResult),
  changes: params =>
    bizDataApi()
      .changes({ pageNum: 1, pageSize: 20, ...params })
      .then(r => r.data as OnlineBizChangesResult),
  startForm: params => bizDataApi().getStartForm(params).then(r => r.data as OnlineBizStartForm),
  viewSchema: params => bizDataApi().getViewSchema(params).then(r => r.data)
};

/** 按上传上下文构造请求头；缺上下文返回 undefined */
function uploadHeaders(ctx: OnlineUploadContext | null | undefined): Record<string, string> | undefined {
  if (!ctx) return undefined;
  return buildFileContextHeaders(ctx)?.headers;
}

/** 文件能力实现：上传/删除复用平台文件服务与上下文鉴权 */
const onlineFile: OnlineComponentFile = {
  async upload(file, options = {}) {
    const headers = uploadHeaders(options.context);
    if (!headers) {
      throw new Error("缺少文件上传上下文：请传入 options.context 或 props.__host.uploadContext");
    }
    const formData = new FormData();
    const name = (file as File).name || "file";
    formData.append("file", file, name);
    const res = await (http as any).post(options.action || "/common/upload", formData, {
      headers,
      onUploadProgress: (e: { loaded: number; total?: number }) => {
        if (e.total && options.onProgress) {
          options.onProgress(Math.round((e.loaded / e.total) * 100));
        }
      }
    });
    return String(res?.data ?? "");
  },
  async remove(fileId, options = {}) {
    const headers = uploadHeaders(options.context);
    if (!headers) {
      throw new Error("缺少文件上传上下文：请传入 options.context 或 props.__host.uploadContext");
    }
    await (http as any).post("/file/delete", { fileId }, { headers });
  },
  url(rawUrl, context) {
    return buildFileUrl(rawUrl, context ?? null);
  },
  async info(ids, options = {}) {
    const list = (ids ?? []).map(id => String(id)).filter(Boolean);
    if (!list.length) return [];
    const headers = uploadHeaders(options.context);
    // 无上下文（设计态/分享页）时不发必然被拒的裸请求，按内置上传组件口径用 ID 兜底
    if (!headers) return list.map(id => ({ id, fileName: id }));
    const res = await (http as any).post(options.action || "/common/fileName", { ids: list }, { headers });
    const rows: any[] = Array.isArray(res?.data) ? res.data : [];
    return list.map(id => {
      const found = rows.find(row => String(row?.id) === id);
      return { id, fileName: found?.fileName || id, size: found?.size, createTime: found?.createTime };
    });
  },
  register(ids, registry) {
    registry?.register(ids);
  },
  registerSessionUpload(id, registry) {
    registry?.registerSessionUpload(id);
  },
  unregisterSessionUpload(id, registry) {
    registry?.unregisterSessionUpload(id);
  },
  isSessionUpload(id, registry) {
    return registry ? registry.isSessionUpload(id) : false;
  }
};

/** 字典项（统一为下拉选项形态，树形字典保留 parentId） */
export interface OnlineDictItem {
  /** 选项值 */
  value: any;
  /** 选项名称 */
  label: string;
  /** 是否禁用（字典项 enable=false） */
  disable?: boolean;
  /** 父项 ID（树形字典自行组树；平面字典为空） */
  parentId?: string | null;
}

/** 三级地区数据（@vant/area-data 原样形态，可直接绑定 van-area 的 area-list） */
export interface OnlineAreaList {
  province_list: Record<string, string>;
  city_list: Record<string, string>;
  county_list: Record<string, string>;
}

/** 元数据能力（数据字典、地区数据） */
export interface OnlineComponentMeta {
  /** 按字典 ID 取启用项 */
  dict(dictId: string): Promise<OnlineDictItem[]>;
  /** 按字典编码取启用项 */
  dictByCode(code: string): Promise<OnlineDictItem[]>;
  /** 三级地区数据（按需加载，首次调用才会拉取地区数据包） */
  areaList(): Promise<OnlineAreaList>;
}

/** 字典项 VO → 下拉选项（与内置列表/查询条件同口径：按 enable 过滤，name→label） */
function toDictItems(rows: any[] | null | undefined): OnlineDictItem[] {
  return (rows ?? [])
    .filter(row => row?.enable !== false)
    .map(row => ({
      value: row?.value,
      label: row?.name ?? String(row?.value ?? ""),
      disable: row?.enable === false,
      parentId: row?.parentId ?? null
    }));
}

/** 元数据能力实现：字典项走通用字典接口，与内置列表筛选/单元格展示同一数据源 */
const onlineMeta: OnlineComponentMeta = {
  dict: dictId => dyDictApi().getItemListById(dictId).then(r => toDictItems(r.data)),
  dictByCode: code => dyDictApi().getItemListByCode(code).then(r => toDictItems(r.data)),
  // 地区数据约 200KB，动态导入避免进入在线组件运行时首屏包
  areaList: () => import("@vant/area-data").then(m => (m as any).areaList as OnlineAreaList)
};

/** 流程分页查询参数（待办/已办/抄送/实例；字段与流程中心一致，空值不限） */
export interface OnlineFlowPageParams {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  /** 待办 PENDING（默认）/已办 DONE */
  state?: string | string[];
  /** 所属业务（空不限） */
  businessId?: string;
  /** 所属业务集合（管理端跨模块多选） */
  businessIds?: string[];
  workflowId?: string;
  /** 实例状态（见平台 FlowInstanceState） */
  instanceState?: string;
  /** 当前节点名称模糊匹配 */
  currentNodeNames?: string;
  /** 发起日期范围（yyyy-MM-dd 两元素） */
  startDateRange?: string[];
  /** 接收日期范围（yyyy-MM-dd 两元素） */
  receiveDateRange?: string[];
  /** 操作时间范围（yyyy-MM-dd 两元素，仅已办有意义） */
  operateDateRange?: string[];
  /** 仅返回到期且未查看的超时待办 */
  overdue?: boolean;
  [key: string]: any;
}

/** 流程操作参数（批准/退回/转办/加签/抄送/保存/作废/重提交） */
export interface OnlineFlowOperateParams {
  /** 待办任务 ID */
  taskId: string;
  /** 流程实例 ID（须与任务所属实例一致） */
  instanceId: string;
  /** 处理意见（退回/作废必填） */
  comment?: string;
  /** 表单数据（只提交相对加载基线变化的字段） */
  data?: Record<string, any>;
  /** 乐观锁基线版本号（写业务数据的操作需要） */
  version?: string;
  /** 目标人员 ID 列表（转办=单人；加签/抄送=多人） */
  assigneeIds?: string[];
  /** 由上一节点指定人员（key=节点ID，value=人员ID列表） */
  nextAssignees?: Record<string, string[]>;
  /** 已移除、待落库后清理的附件 ID */
  removedFileIds?: string[];
  /** 退回目标节点ID（取自 taskForm 返回的 rejectTargets；候选唯一可不传，多候选必传且须命中候选） */
  targetNodeId?: string;
  [key: string]: any;
}

/** 工作流运行时能力（待办/实例/表单/进度/意见与审批操作） */
export interface OnlineComponentFlow {
  /** 我的待办/已办分页 */
  taskPage(params: OnlineFlowPageParams): Promise<Record<string, any>>;
  /** 抄送事宜分页（恒为当前用户未查看的抄送） */
  ccPage(params: OnlineFlowPageParams): Promise<Record<string, any>>;
  /** 任务处理表单（表单 + 权限 + 进度 + 意见一次返回） */
  taskForm(params: { taskId: string; device?: "pc" | "mobile" }): Promise<Record<string, any>>;
  /** 实例详情表单（只读） */
  instanceDetail(params: {
    instanceId: string;
    device?: "pc" | "mobile";
    detailViewCode?: string;
    detailViewVersion?: string;
  }): Promise<Record<string, any>>;
  /** 我发起的流程实例分页 */
  instancePage(params: OnlineFlowPageParams): Promise<Record<string, any>>;
  /** 业务数据关联的最新流程实例摘要（含当前用户待办任务ID） */
  instanceByData(params: { modelId: string; dataId: string }): Promise<Record<string, any>>;
  /** 业务数据的全部流程实例列表（id 倒序） */
  instanceListByData(params: { modelId: string; dataId: string }): Promise<Array<Record<string, any>>>;
  /** 流程进度（生效定义 + 节点状态，供流程图只读渲染） */
  progress(params: { instanceId: string }): Promise<Record<string, any>>;
  /** 处理意见/操作记录分页 */
  recordPage(params: { instanceId: string; pageNum?: number; pageSize?: number }): Promise<Record<string, any>>;
  /** 业务下的工作流下拉选项 */
  workflowOptions(params: { businessId: string }): Promise<Array<{ label: string; value: string; [key: string]: any }>>;
  /** 标记待办已查看（幂等） */
  markTaskRead(params: { taskId: string }): Promise<void>;
  /** 标记抄送已查看（幂等） */
  markCcRead(params: { ccId: string }): Promise<void>;
  /** 批准（保存表单并推进流程）；返回 true=实例仍有我的办理中任务 */
  approve(params: OnlineFlowOperateParams): Promise<boolean>;
  /** 退回（按节点策略） */
  reject(params: OnlineFlowOperateParams): Promise<boolean>;
  /** 转办（单人，原任务取消） */
  transfer(params: OnlineFlowOperateParams): Promise<void>;
  /** 加签（仅会签，多人） */
  addSign(params: OnlineFlowOperateParams): Promise<void>;
  /** 抄送（多人） */
  cc(params: OnlineFlowOperateParams): Promise<void>;
  /** 保存（仅保存表单，不推进流程；返回写入后的版本号） */
  save(params: OnlineFlowOperateParams): Promise<string>;
  /** 作废（实例终止，全部任务取消） */
  void(params: OnlineFlowOperateParams): Promise<void>;
  /** 重提交（发起人被退回后重新提交） */
  submit(params: OnlineFlowOperateParams): Promise<void>;
  /** 删除开始节点任务对应的流程实例（DRAFT/REJECTED 按开始节点策略） */
  cancelDraft(params: { taskId: string; instanceId: string }): Promise<void>;
  /** 「由上一节点指定人员」探测（只读） */
  probePrevAssignees(params: Record<string, any>): Promise<Array<Record<string, any>>>;
  /** 触发等待事件（恢复 WAITING_EVENT 令牌） */
  triggerEvent(params: { eventName: string; instanceId?: string }): Promise<void>;
}

/** AI 对话流式回调（meta/references/delta/reasoning/done/error 帧） */
export interface OnlineAiChatCallbacks {
  /** meta 帧：会话 ID（新会话时由后端创建并下发） */
  onMeta?: (sessionId: string) => void;
  /** references 帧：检索命中的知识引用 */
  onReferences?: (references: any[]) => void;
  /** delta 帧：回答增量文本 */
  onDelta?: (text: string) => void;
  /** reasoning 帧：思考过程增量文本 */
  onReasoning?: (text: string) => void;
  /** done 帧：生成结束 */
  onDone?: (finishReason?: string, usage?: Record<string, any>, elapsedMs?: number) => void;
  /** 流关闭（正常结束或异常断开） */
  onClose?: () => void;
  /** 失败（权限/参数/网络/上游错误） */
  onError?: (message: string) => void;
}

/** AI 对话流式参数 */
export interface OnlineAiChatStreamParams {
  /** 动态页面 ID（后端权限校验用；由调用方传入，通常取 props.__host.pageId） */
  pageId?: string;
  /** AI 应用 ID */
  appId: string;
  /** 会话 ID（为空时后端新建会话，经 onMeta 回传） */
  sessionId?: string | null;
  /** 用户提问内容 */
  content: string;
}

/** 流式对话句柄 */
export interface OnlineAiChatHandle {
  /** 流结束（正常/异常/中断均会 resolve） */
  done: Promise<void>;
  /** 主动中断（后端落库为 INTERRUPTED） */
  stop: () => void;
}

/** AI 会话摘要 */
export interface OnlineAiSession {
  /** 会话 ID */
  id: string;
  /** 所属应用 ID */
  appId: string;
  /** 发起对话的动态页面 ID */
  pageId: string;
  /** 会话标题（首问前若干字符） */
  title?: string;
  /** 最后对话时间 */
  lastTime?: string;
  /** 创建时间 */
  createTime?: string;
}

/** AI 会话分页参数 */
export interface OnlineAiSessionParams {
  pageNum?: number;
  pageSize?: number;
  /** 动态页面 ID（缺省不过滤；建议传 props.__host.pageId） */
  pageId?: string;
  /** AI 应用 ID（缺省不过滤） */
  appId?: string;
}

/** AI 会话分页结果 */
export interface OnlineAiSessionPageResult {
  list: OnlineAiSession[];
  total: number;
}

/** AI 知识引用（检索命中的知识块） */
export interface OnlineAiReference {
  chunkId: string;
  docId: string;
  docName?: string;
  seq?: number;
  snippet?: string;
  /** 相似度（0~1） */
  score?: number;
  /** 命中的配图 */
  images?: Array<Record<string, any>>;
}

/** AI 会话消息 */
export interface OnlineAiMessage {
  id: string;
  sessionId: string;
  seq: number;
  role: "USER" | "ASSISTANT";
  content?: string;
  references?: OnlineAiReference[];
  reasoning?: string;
  modelName?: string;
  status: "OK" | "INTERRUPTED" | "ERROR";
  createTime?: string;
}

/** AI 对话能力（动态页面内的 AI 应用会话） */
export interface OnlineComponentAi {
  /** 发送提问并流式接收回答 */
  chatStream(params: OnlineAiChatStreamParams, callbacks: OnlineAiChatCallbacks): OnlineAiChatHandle;
  /** 当前用户的会话分页 */
  sessions(params?: OnlineAiSessionParams): Promise<OnlineAiSessionPageResult>;
  /** 会话消息（最近 500 条，按 seq 升序） */
  messages(sessionId: string): Promise<OnlineAiMessage[]>;
  /** 删除会话（级联删除消息，不可恢复） */
  deleteSession(sessionId: string): Promise<void>;
}

/** 分页结果统一形态（流程分页接口返回 PageResult） */
function toPageResult<T>(res: ResultData<T>): Record<string, any> {
  return (res?.data ?? {}) as Record<string, any>;
}

/** 流程能力实现：鉴权与拦截器同流程中心页面 */
const onlineFlow: OnlineComponentFlow = {
  taskPage: params => flowApi().taskPage(params as any).then(r => toPageResult(r)),
  ccPage: params => flowApi().ccPage(params as any).then(r => toPageResult(r)),
  taskForm: params => flowApi().taskForm(params).then(r => (r.data ?? {}) as Record<string, any>),
  instanceDetail: params => flowApi().instanceDetail(params).then(r => (r.data ?? {}) as Record<string, any>),
  instancePage: params => flowApi().instancePage(params as any).then(r => toPageResult(r)),
  instanceByData: params => flowApi().instanceByData(params).then(r => (r.data ?? {}) as Record<string, any>),
  instanceListByData: params => flowApi().instanceListByData(params).then(r => (r.data ?? []) as Array<Record<string, any>>),
  progress: params => flowApi().progress(params).then(r => (r.data ?? {}) as Record<string, any>),
  recordPage: params => flowApi().recordPage(params as any).then(r => toPageResult(r)),
  workflowOptions: params =>
    flowApi()
      .workflowOptions(params)
      .then(r => (r.data ?? []).map(item => ({ label: item.name, value: item.id }))),
  markTaskRead: params => flowApi().markTaskRead(params).then(() => undefined),
  markCcRead: params => flowApi().markCcRead(params).then(() => undefined),
  approve: params => flowApi().approve(params as any).then(r => !!r.data),
  reject: params => flowApi().reject(params as any).then(r => !!r.data),
  transfer: params => flowApi().transfer(params as any).then(() => undefined),
  addSign: params => flowApi().addSign(params as any).then(() => undefined),
  cc: params => flowApi().cc(params as any).then(() => undefined),
  save: params => flowApi().save(params as any).then(r => String(r.data ?? "")),
  void: params => flowApi().void(params as any).then(() => undefined),
  submit: params => flowApi().submit(params as any).then(() => undefined),
  cancelDraft: params => flowApi().cancelDraft(params).then(() => undefined),
  probePrevAssignees: params => flowApi().probePrevAssignees(params as any).then(r => (r.data ?? []) as Array<Record<string, any>>),
  triggerEvent: params => flowApi().triggerEvent(params).then(() => undefined)
};

/** AI 对话能力实现：复用内置 AI 助手的流式通道（每次调用独立会话流，互不干扰） */
const onlineAi: OnlineComponentAi = {
  chatStream(params, callbacks) {
    const pageId = params.pageId || "";
    if (!pageId) {
      callbacks.onError?.("缺少动态页面 ID：请在依赖页面上下文中使用，或传入 params.pageId");
      return { done: Promise.resolve(), stop: () => undefined };
    }
    const stream = useAiChatStream();
    const done = stream.send(
      { pageId, appId: params.appId, sessionId: params.sessionId ?? null, content: params.content },
      callbacks
    );
    return { done, stop: () => stream.stop() };
  },
  sessions(params = {}) {
    return aiChatApi()
      .getSessions({ pageNum: 1, pageSize: 20, ...params })
      .then(r => {
        const data = (r.data ?? {}) as Record<string, any>;
        return { list: (data.list ?? []) as OnlineAiSession[], total: Number(data.total ?? 0) };
      });
  },
  messages(sessionId) {
    return aiChatApi()
      .getMessages(sessionId)
      .then(r => (r.data ?? []) as OnlineAiMessage[]);
  },
  deleteSession(sessionId) {
    return aiChatApi()
      .deleteSession(sessionId)
      .then(() => undefined);
  }
};

/** 注入到在线组件的平台 SDK 对象 */
export const onlineComponentSdk = {
  /** 平台 HTTP 封装（与业务页面同一套拦截器与错误处理） */
  http: http as unknown as OnlineComponentHttp,
  /** 明细容器行列权限工具（消费 props.__rowPerm / props.__columnPerms） */
  perm: onlinePerm,
  /** 消息提示与确认框（在线组件无法 import ElMessage/Vant，统一从这里取） */
  ui: Message as unknown as OnlineComponentUi,
  /** 业务数据读写（分页/详情/新增/编辑/删除/选择器/发起表单） */
  biz: onlineBiz,
  /** 文件上传/删除/预览地址/文件名反查（需上传上下文，取自 props.__host.uploadContext） */
  file: onlineFile,
  /** 数据字典（按 ID/编码取启用项，与内置列表筛选同源） */
  meta: onlineMeta,
  /** 工作流（待办/已办/实例/表单/进度/审批操作） */
  flow: onlineFlow,
  /** AI 对话（动态页面内的 AI 应用流式问答） */
  ai: onlineAi
};

export type OnlineComponentSdk = typeof onlineComponentSdk;
