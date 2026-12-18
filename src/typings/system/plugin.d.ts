/** 插件主状态 */
declare type PluginStatus = "INSTALLED" | "ENABLED" | "DISABLED" | "UPGRADING" | "FAILED" | "UNINSTALLED";

/** 插件版本行状态 */
declare type PluginVersionStatus = "INSTALLED" | "ACTIVE" | "SUPERSEDED" | "FAILED" | "REMOVED";

/** 插件列表行 */
declare interface PluginRow {
  id?: string;
  /** 插件ID（业务主键，来自 plugin-info.properties） */
  pluginId: string;
  name: string;
  description?: string;
  author?: string;
  /** 当前激活版本 */
  activeVersion?: string;
  status: PluginStatus;
  /** 期望态：是否应在本节点运行 */
  enabled: boolean;
  lastError?: string;
  installedTime?: string;
  enabledTime?: string;
  updateTime?: string;
  /** 本节点运行时是否已加载（集群下区分期望态与实际态） */
  loaded?: boolean;
}

/** 插件列表查询参数（ProTable 自动附加 pageNum/pageSize） */
declare interface ReqPluginListParams {
  pageNum: number;
  pageSize: number;
  name?: string;
  pluginId?: string;
  status?: PluginStatus;
  enabled?: boolean;
}

/** 插件版本行 */
declare interface PluginVersionRow {
  id?: string;
  pluginId: string;
  version: string;
  jarName?: string;
  sha256?: string;
  size?: number;
  status: PluginVersionStatus;
  pluginClasses?: string;
  installTime?: string;
  activeTime?: string;
  removeTime?: string;
  lastError?: string;
}

/** 插件上传预览（只解析元信息，不落盘不落库） */
declare interface PluginPreview {
  pluginId: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  sha256?: string;
  size?: number;
  /** 当前激活版本（未安装过则为空） */
  currentVersion?: string;
  /** 是否允许安装：版本高于当前激活版本（未安装过则为 true） */
  canUpgrade: boolean;
  /** 不可安装原因 */
  reason?: string;
}

/** 插件节点实况状态 */
declare type PluginNodeState =
  | "PENDING"
  | "DOWNLOADED"
  | "LOADED"
  | "ACTIVE"
  | "DRAINING"
  | "FAILED"
  | "MISSING"
  | "UNLOADED";

/** 插件在单个节点上的实况行 */
declare interface PluginNodeRow {
  nodeId: string;
  /** 该节点当前版本 */
  version?: string;
  state: PluginNodeState;
  lastError?: string;
  /** 心跳时间 */
  heartbeatTime?: string;
  /** 节点是否在线 */
  online?: boolean;
}

/** 插件升级准备状态（先铺后切的阶段查询） */
declare interface PluginPrepareStatus {
  pluginId: string;
  /** 当前全局激活版本 */
  activeVersion?: string;
  /** 待切换的期望版本（无升级进行中为空） */
  expectedVersion?: string;
  /** 是否处于升级准备阶段 */
  preparing: boolean;
  /** 全部在线节点是否已铺好目标版本 */
  prepared: boolean;
  /** 各节点实况 */
  nodes: PluginNodeRow[];
}
