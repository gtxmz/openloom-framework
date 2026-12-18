declare interface OpLogProps {
  id: string;
  traceId: string;
  url: string;
  method: string;
  action?: string;
  ip: string;
  queryString?: string;
  body?: string;
  requestHeader?: any;
  responseHeader?: any;
  result?: string;
  resultCode?: number;
  stackTrace?: string;
  httpStatus: number;
  time: string;
  cost: number;
  browser: string;
  businessType: string;
  module: string;
  browserId: string;
  compId?: string;
  success: boolean;
  user?: string;
  /** 请求体字节数（UTF-8），未记录时为 null */
  bodySize?: number;
  /** 响应体字节数（UTF-8），未记录时为 null */
  resultSize?: number;
  /** 请求体是否已转存为独立正文文件 */
  bodyInPayload?: boolean;
  /** 响应体是否已转存为独立正文文件 */
  resultInPayload?: boolean;
}

declare interface ReqLogProps {
  id: string;
  apiConfig?: ApiConfigLog;
  scriptResult?: string;
  code: string;
  name: string;
  url: string;
  method: string;
  requestHeader?: Header;
  body?: string;
  result?: string;
  responseHeader?: Header;
  httpStatus?: number;
  success: boolean;
  time: string;
  cost: number;
  retryCount: number;
  finish: boolean;
  user?: string;
  retryable: boolean;
  /** 对应的请求日志id（重试记录专用，正文文件按该id存储） */
  logId?: string;
  /** 请求体字节数（UTF-8），未记录时为 null */
  bodySize?: number;
  /** 响应体字节数（UTF-8），未记录时为 null */
  resultSize?: number;
  /** 请求体是否已转存为独立正文文件 */
  bodyInPayload?: boolean;
  /** 响应体是否已转存为独立正文文件 */
  resultInPayload?: boolean;
}

declare interface Header {
  [key: string]: string[];
}

declare interface ApiConfigLog {
  id: string;
  code: string;
  name: string;
  remarks?: string;
  url: string;
  method: string;
  headerMap?: Header;
  jsonPath?: string;
  expectedValue?: string;
  interval?: number;
  maxRetry?: number;
  client?: ApiClient;
}

declare interface ErrorLogProps {
  id: string;
  stackTrace?: string;
  createTime: string;
  traceId: string;
  userId?: string;
  user?: {
    account: string;
    name: string;
  };
}

declare interface AccessLogProps {
  id: string;
  url?: string;
  method?: string;
  action?: string;
  ip?: string;
  queryString?: string;
  body?: string;
  requestHeader?: any;
  responseHeader?: any;
  result?: string;
  resultCode?: number;
  httpStatus?: number;
  stackTrace?: string;
  time?: string;
  cost?: number;
  browser?: string;
  browserId?: string;
  success?: boolean;
  traceId: string;
  user?: string;
  /** 请求体字节数（UTF-8），未记录时为 null */
  bodySize?: number;
  /** 响应体字节数（UTF-8），未记录时为 null */
  resultSize?: number;
  /** 请求体是否已转存为独立正文文件 */
  bodyInPayload?: boolean;
  /** 响应体是否已转存为独立正文文件 */
  resultInPayload?: boolean;
}

/** 日志正文文件的占用统计 */
declare interface LogPayloadStorageProps {
  /** 日志类型：access/op/req */
  type: string;
  /** 占用字节数 */
  bytes: number;
  /** 格式化后的占用 */
  size: string;
  /** 文件数 */
  files: number;
  /** 保留天数，null 或非正数表示不自动清理 */
  keepDays?: number;
  /** 最早的文件日期 */
  oldest?: string;
}

/** 日志正文文件的清理结果 */
declare interface LogPayloadCleanProps {
  /** 删除的文件数 */
  files: number;
  /** 释放的字节数 */
  bytes: number;
  /** 格式化后的释放大小 */
  size: string;
}

/** 进程日志导出能力信息 */
declare interface LogExportInfo {
  /** 是否集群模式 */
  clusterMode: boolean;
  /** 服务端当前日期（yyyy-MM-dd，Asia/Shanghai） */
  today: string;
  /** 集群模式最大日期跨度（天，含首尾） */
  maxRangeDays: number;
  /** 导出结果保留时长（小时） */
  keepHours: number;
}

/** 进程日志导出发起参数（单机模式为空） */
declare interface LogExportStartParams {
  dateFrom?: string;
  dateTo?: string;
}

/** 进程日志导出历史查询参数 */
declare interface ReqLogExportHistoryParams extends ReqPage {}

/** 进程日志导出任务 */
declare interface LogExportTask {
  taskId: string;
  userId?: string;
  userName?: string;
  account?: string;
  /** SINGLE=单机原始文件打包；CLUSTER=集群拉取合并 */
  mode: "SINGLE" | "CLUSTER";
  dateFrom?: string;
  dateTo?: string;
  status: "RUNNING" | "DONE" | "FAILED";
  stage: "PREPARING" | "MERGING" | "SAVING" | "DONE" | "FAILED";
  processedBytes: number;
  totalBytes: number;
  processedLines: number;
  nodeCount?: number;
  emptyNodeCount?: number;
  nodeIds?: string;
  fileName?: string;
  fileSize?: number;
  /** 进度百分比（0-100，单调递增） */
  percent: number;
  expired?: boolean;
  error?: string;
  createTime?: string;
  finishTime?: string;
  expireTime?: string;
}

/** 企业微信主动发送消息日志 */
declare interface WorkwxSendLogProps {
  /** 日志ID */
  id: string;
  /** 企业微信应用ID */
  appId?: string;
  /** 企业微信应用名称 */
  appName?: string;
  /** 外部接口编码 */
  apiConfigCode?: string;
  /** 消息类型 */
  msgType?: string;
  /** 接收成员 */
  touser?: string;
  /** 接收部门 */
  toparty?: string;
  /** 接收标签 */
  totag?: string;
  /** 请求体（列表不返回） */
  body?: string;
  /** 接口返回结果（列表不返回） */
  result?: string;
  /** 消息ID，用于撤回 */
  msgId?: string;
  /** 企业微信错误码 */
  errcode?: number;
  /** 企业微信错误信息 */
  errmsg?: string;
  /** 是否成功 */
  success: boolean;
  /** 请求耗时（毫秒） */
  cost?: number;
  /** 发送时间 */
  time: string;
}
