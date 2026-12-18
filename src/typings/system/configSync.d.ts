/** 可同步对象类型（与后端 SyncObjectKind 枚举名一致） */
declare type ConfigSyncKind =
  | "DICT"
  | "DICT_ITEM"
  | "BIZ_MODULE"
  | "BUSINESS"
  | "DATA_MODEL"
  | "DATA_MODEL_FIELD"
  | "BIZ_SCRIPT"
  | "QUERY_SCRIPT"
  | "QUERY_PLAN"
  | "ONLINE_COMP"
  | "BIZ_VIEW"
  | "BIZ_WORKFLOW"
  | "DYNAMIC_PAGE"
  | "DY_API";

/** 对象引用（入口对象与依赖对象统一用 kind + id 表达） */
declare interface ConfigSyncItemRef {
  kind: ConfigSyncKind;
  id: string;
}

/** 目标环境（测试区维护的正式区地址） */
declare interface ConfigSyncSource {
  id?: string;
  /** 环境名称 */
  name: string;
  /** 环境地址（公网强制 HTTPS；内网需勾选内网直连） */
  url: string;
  /** 是否内网直连（允许 HTTP，界面标注连接未加密） */
  innerNet?: boolean;
  /** 是否启用 */
  enable?: boolean;
  /** 备注 */
  remark?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 候选对象：勾选入口后由后端带出依赖闭包 */
declare interface ConfigSyncCandidate {
  kind: ConfigSyncKind;
  /** 对象类型中文名（后端返回，避免前后端枚举映射漂移） */
  kindLabel: string;
  id: string;
  name: string;
  /** 业务键（同 ID 不同业务键视为撞号） */
  businessKey: string;
  /** 是否用户勾选的入口对象（false=依赖带出，不可单独取消） */
  entry: boolean;
  /** 当前生效版本号 */
  version?: number;
}

/** 候选清单 */
declare interface ConfigSyncCandidatesResult {
  items: ConfigSyncCandidate[];
  warnings: string[];
}

/** 候选对象与正式区的差异状态 */
declare type ConfigSyncDiffStatus = "NEW" | "CONFLICT" | "CHANGED" | "SAME";

/** 差异候选对象：候选字段 + 与正式区现状的比对结论 */
declare interface ConfigSyncCandidateDiff extends ConfigSyncCandidate {
  diffStatus: ConfigSyncDiffStatus;
  /** 差异状态中文名（后端返回） */
  diffStatusLabel: string;
}

/** 正式区多出、镜像同步时将被删除的对象 */
declare interface ConfigSyncExtraObject {
  kind: ConfigSyncKind;
  kindLabel: string;
  id: string;
  businessKey: string;
}

/** 候选清单差异比对结果 */
declare interface ConfigSyncCandidateDiffResult {
  items: ConfigSyncCandidateDiff[];
  warnings: string[];
  extraItems: ConfigSyncExtraObject[];
}

/** 候选清单差异比对请求（携带正式区超管凭据） */
declare interface ConfigSyncCandidateDiffQuery {
  sourceId: string;
  account: string;
  password: string;
  totpCode: string;
}

/** 预检单行状态（DELETE=正式区存在而测试区已删除，同步时会被删除） */
declare type ConfigSyncPreviewStatus =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "SAME"
  | "CONFLICT"
  | "MISSING_DEPENDENCY"
  | "MISSING_DICT";

/** 预检单行 */
declare interface ConfigSyncPreviewItem {
  kind: ConfigSyncKind;
  kindLabel: string;
  tableScope: string;
  id: string;
  businessKey: string;
  name: string;
  status: ConfigSyncPreviewStatus;
  /** 状态中文名（后端返回） */
  statusLabel: string;
  message?: string;
}

/** 预检结果 */
declare interface ConfigSyncPreviewResult {
  /** 是否全部通过（存在阻断行时为 false） */
  ok: boolean;
  items: ConfigSyncPreviewItem[];
  errors: string[];
  warnings: string[];
}

/** 同步执行结果 */
declare interface ConfigSyncApplyResult {
  success: boolean;
  message: string;
  items: ConfigSyncPreviewItem[];
  warnings: string[];
}

/** 当前部署的同步角色状态 */
declare interface ConfigSyncStatus {
  /** true=正式区（业务配置只读，仅接受同步） */
  frozen: boolean;
  /** 初始化清零的输入型确认文案 */
  confirmText: string;
}

/** 离线包导出结果 */
declare interface ConfigSyncExportResult {
  fileId: string;
  fileName: string;
  objectCount: number;
  message: string;
}

/** 初始化清零的逐表结果 */
declare interface ConfigSyncBootstrapItem {
  kind: string;
  label: string;
  table: string;
  /** 是否版本表 */
  version: boolean;
  rows: number;
}

/** 初始化清零结果 */
declare interface ConfigSyncBootstrapResult {
  success: boolean;
  message: string;
  items: ConfigSyncBootstrapItem[];
  totalRows: number;
}

/** 在线同步请求（携带正式区超管凭据，仅在单次请求内存中使用） */
declare interface ConfigSyncRemoteRequest {
  sourceId: string;
  account: string;
  password: string;
  totpCode: string;
  entries: ConfigSyncItemRef[];
}

/** 同步记录动作类型（与后端 SyncLogAction 枚举名一致） */
declare type ConfigSyncLogAction = "EXPORT" | "EXECUTE" | "RECEIVE" | "IMPORT" | "RESET";

/** 同步记录列表行（不含明细长文本） */
declare interface ConfigSyncLog {
  id: string;
  action: ConfigSyncLogAction;
  /** 动作中文名（后端返回，避免前后端枚举映射漂移） */
  actionLabel: string;
  /** 发起人（接收端为包内记录的测试区发起人） */
  operatorName?: string;
  /** 本环境执行时的认证账号 */
  targetAccount?: string;
  /** 来源环境 */
  sourceName?: string;
  /** 目标环境 */
  targetName?: string;
  /** 目标环境地址 */
  targetUrl?: string;
  /** 同步包生成时间 */
  syncTime?: string;
  /** 执行开始时间 */
  startTime?: string;
  /** 执行结束时间 */
  endTime?: string;
  /** 耗时（毫秒） */
  costMs?: number;
  success: boolean;
  /** 结果摘要或失败原因 */
  message?: string;
  /** 对象行数 */
  objectCount?: number;
  createdCount?: number;
  updatedCount?: number;
  deletedCount?: number;
  failedCount?: number;
  /** 记录时间 */
  createTime?: string;
}

/** 同步记录详情（明细与提示项为 JSON 字符串，前端按动作分支解析） */
declare interface ConfigSyncLogDetail extends ConfigSyncLog {
  /** 明细 JSON */
  detail?: string;
  /** 提示项 JSON */
  warnings?: string;
}

/** 同步记录分页请求 */
declare interface ReqConfigSyncLogParams extends ReqPage {
  action?: ConfigSyncLogAction;
  success?: boolean;
  /** 关键字（匹配发起人、认证账号、来源环境、目标环境） */
  keyword?: string;
  /** 记录时间范围（yyyy-MM-dd 两元素数组） */
  dateRange?: string[];
}

/** 导出同步包的对象构成 */
declare interface ConfigSyncExportObject {
  kind: string;
  label: string;
  count: number;
}

/** 同步记录明细 JSON（结构随动作变化：同步类含 items，导出含 objects，清零含 items + totalRows） */
declare interface ConfigSyncLogDetailPayload {
  fileName?: string;
  /** 明细是否因超长被截断 */
  truncated?: boolean;
  items?: ConfigSyncPreviewItem[];
  objects?: ConfigSyncExportObject[];
  totalRows?: number;
  objectCount?: number;
}
