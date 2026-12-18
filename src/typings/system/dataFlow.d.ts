/** 数据处理流运行实例状态 */
declare type DataFlowRunStatus = "RUNNING" | "SUCCESS" | "FAILED" | "CANCELED";

/** 数据处理流触发类型（MANUAL=手动/试运行；API=动态接口入口；CRON=定时任务） */
declare type DataFlowTriggerType = "MANUAL" | "API" | "CRON";

/** 数据处理流宿主类型（API=动态接口；TASK=定时任务） */
declare type DataFlowOwnerType = "API" | "TASK";

/** 数据处理流节点级运行状态 */
declare type DataFlowNodeRunStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED" | "SKIPPED";

/** 数据处理流运行记录（列表行/详情，对应后端 SysDataFlowRunDTO） */
declare interface DataFlowRun {
  id: string;
  /** 宿主类型（API/TASK） */
  ownerType: DataFlowOwnerType;
  /** 宿主记录ID（动态接口ID / 定时任务ID） */
  ownerId: string;
  /** 宿主名称（服务端回填；宿主已删时为空） */
  ownerName?: string;
  /** 宿主执行时的版本号（接口发布版本；任务为空） */
  ownerVersion?: number;
  triggerType?: DataFlowTriggerType;
  status: DataFlowRunStatus;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  operatorName?: string;
  triggerIp?: string;
  rowsRead?: number;
  rowsWritten?: number;
  errorMessage?: string;
  failNodeId?: string;
  /** 当前执行节点ID（运行中实时更新） */
  currentNodeId?: string;
  /** 当前执行节点显示名（运行中实时更新） */
  currentNodeName?: string;
  /** 最近活动时间（运行中心跳，用于失联判定） */
  heartbeatAt?: string;
  /** 运行定义图快照（JSON；列表接口置空） */
  graphSnapshot?: string;
  /** 上下文变量快照（JSON；列表接口置空） */
  varsSnapshot?: string;
  /** 实际走通连线ID（JSON 数组；列表接口置空） */
  activeEdgeIds?: string;
  /** 触发入参快照（JSON） */
  inputParams?: string;
  /** 输出摘要（JSON；无输出节点时为空） */
  outputSummary?: string;
  /** 大正文转存ID */
  payloadId?: string;
}

/** 运行日志行（对应后端 SysDataFlowRunLogDTO） */
declare interface DataFlowRunLog {
  id: string;
  runId: string;
  /** 节点ID（系统级日志为空） */
  nodeId?: string;
  /** 节点名称快照 */
  nodeName?: string;
  level: "INFO" | "WARN" | "ERROR";
  message: string;
  /** 日志发生时间 */
  createdAt: string;
}

/** 节点级运行记录（对应后端 SysDataFlowRunNodeDTO） */
declare interface DataFlowRunNode {
  id?: string;
  runId?: string;
  /** 图内节点ID */
  nodeId: string;
  /** 节点类型（builtin:* / biz:*） */
  nodeType: string;
  nodeName?: string;
  /** 执行序号（拓扑序） */
  seq?: number;
  status: DataFlowNodeRunStatus;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  rowsIn?: number;
  rowsOut?: number;
  attempt?: number;
  errorMessage?: string;
  /** 样例数据转存ID（无样例为空） */
  samplePayloadId?: string;
}

/** 试运行请求（定义直接执行，不落运行实例，写节点自动转 dry-run） */
declare interface DataFlowTestRunParams {
  /** 宿主记录ID（可空，仅用于样例文件归属） */
  id?: string;
  /** 待试运行的定义（JSON 图结构） */
  definition: string;
  /** 场景（API=动态接口，节点库含「接口输出」；TASK=定时任务） */
  scene: DataFlowOwnerType;
  /** 试运行入参（进入变量通道） */
  inputVars?: Record<string, any>;
}

/** 试运行结果 */
declare interface DataFlowTestResult {
  status: DataFlowRunStatus;
  errorMessage?: string;
  failNodeId?: string;
  durationMs?: number;
  rowsRead?: number;
  rowsWritten?: number;
  nodes: DataFlowRunNode[];
  /** 叶子节点样例数据（节点ID → 样例 JSON 文本；超阈值样例仅落盘，不内联） */
  samples?: Record<string, string>;
  logs?: string[];
  vars?: Record<string, any>;
  /** 每节点输出列结构（节点ID → 首输出端口列；无输出的节点不出现） */
  nodeColumns?: Record<string, DataFlowPreviewColumn[]>;
  /** 变量通道快照的运行时类型（变量名 → Java 简单类名；null 值不出现） */
  varTypes?: Record<string, string>;
}

/** 定义校验阻断问题（后端 ValidationReport.Issue；level 恒为 ERROR） */
declare interface DataFlowValidateIssue {
  /** 问题级别（阻断项恒为 ERROR） */
  level: string;
  /** 关联节点ID（图级问题为空；内部流程问题归并到最外层容器节点） */
  nodeId?: string | null;
  /** 关联属性名（节点属性问题给出；结构/场景类为空） */
  field?: string | null;
  /** 问题分类：PARSE/STRUCTURE/PROPERTY/VAR/EDGE_CONDITION/SUBFLOW/SCENE */
  code: string;
  /** 问题说明 */
  message: string;
}

/** 定义校验结果（结构化返回：valid=false 时 issues 给出逐条问题，不再抛业务异常） */
declare interface DataFlowValidateResult {
  valid: boolean;
  /** 写入串行提示（同目标写节点只能排队执行；为空或不返回表示无提示） */
  warnings?: string[];
  /** 阻断问题清单（valid=false 时非空） */
  issues?: DataFlowValidateIssue[];
}

/** 数据库命名空间（目录 + 模式组合，选表控件第一级） */
declare interface DataFlowNamespace {
  /** 目录名（库名，可空） */
  catalog?: string | null;
  /** 模式名（可空） */
  schema?: string | null;
  /** 显示文本 */
  label: string;
}

/** 表/视图元数据（与动态接口共用后端 DyApiTableMeta） */
declare interface DataFlowTableMeta {
  /** 表名/视图名（数据库原始大小写） */
  name: string;
  /** 表注释（无注释为空串） */
  comment?: string;
  /** 表类型（TABLE=物理表；VIEW=视图） */
  tableType?: string;
}

/** 表列元数据（与动态接口共用后端 PhysicalTableColumn） */
declare interface DataFlowColumnMeta {
  /** 列名（数据库原始大小写） */
  name: string;
  /** 类型名 */
  typeName: string;
  /** 长度或精度 */
  size?: number | null;
  /** 标度 */
  scale?: number | null;
  /** 是否可空 */
  nullable?: boolean;
  /** 列注释 */
  remarks?: string | null;
  /** 列序（从 1 开始） */
  ordinal?: number;
  /** 是否主键列 */
  primaryKey?: boolean;
}

/** 更新目标表请求（只 CREATE TABLE / ADD COLUMN，不修改既有列） */
declare interface DataFlowSyncColumnsParams {
  /** 数据源名称（空=默认数据源） */
  dsName?: string;
  /** 目录名（当前仅支持连接默认模式，须留空） */
  catalog?: string;
  /** 模式名（当前仅支持连接默认模式，须留空） */
  schema?: string;
  /** 目标表名 */
  table: string;
  /** 表不存在时是否建表 */
  createIfAbsent?: boolean;
  /** 目标列定义 */
  columns: DataFlowSyncColumnDef[];
}

/** 更新目标表的列定义 */
declare interface DataFlowSyncColumnDef {
  /** 列名 */
  name: string;
  /** 平台语义类型（DynamicColumnKind 名称，空或 AUTO 兜底字符串） */
  kind?: string;
  /** 长度或精度 */
  length?: number;
  /** 小数位 */
  scale?: number;
  /** 是否非空（补列时后端忽略并警告） */
  notNull?: boolean;
  /** 是否主键（仅建表时生效） */
  primaryKey?: boolean;
  /** 列注释 */
  comment?: string;
}

/** 更新目标表结果 */
declare interface DataFlowSyncColumnsResult {
  /** 新增列（列名 + 物理类型） */
  added: Array<{ column: string; type: string }>;
  /** 已存在的列名 */
  skipped: string[];
  /** 不阻断的警告（类型差异、非空未修改、主键不支持等） */
  warnings: string[];
}

/** 节点预览请求（按单节点当前配置取少量数据） */
declare interface DataFlowPreviewParams {
  /** 节点类型（builtin:* / biz:*） */
  nodeType: string;
  /** 节点配置（与画布中该节点 properties 同构） */
  properties: Record<string, any>;
  /** 预览行数（缺省 50，最大 200） */
  limit?: number;
  /** 查询超时秒数（缺省 15，最大 60） */
  timeoutSeconds?: number;
  /** 预览入参（用于 {{ }} 表达式求值，缺变量按 NULL 绑定） */
  inputVars?: Record<string, any>;
}

/** 节点预览列结构 */
declare interface DataFlowPreviewColumn {
  name: string;
  /** 平台语义列类型 */
  kind?: string;
  /** 原始物理类型名 */
  physicalType?: string;
}

/** 节点预览结果 */
declare interface DataFlowPreviewResult {
  columns: DataFlowPreviewColumn[];
  /** 样例行（列名 → 值，保持列序） */
  rows: Array<Record<string, any>>;
  durationMs: number;
  /** 模板中缺失的变量表达式（按 NULL 绑定） */
  missingVars?: string[];
  /** 节点执行失败信息（成功时为空） */
  errorMessage?: string;
  /** 原始响应体（API 读取节点预览回传，超出上限已截断） */
  rawBody?: string;
  /** JSONPath 提取结果 JSON 文本（API 读取节点预览回传，超出上限已截断） */
  extractedJson?: string;
}

/** 手动运行结果（对应后端 SysDataFlowRunResultDTO） */
declare interface DataFlowRunResult {
  runId: string;
  status: DataFlowRunStatus;
  errorMessage?: string;
  failNodeId?: string;
  durationMs?: number;
  rowsRead?: number;
  rowsWritten?: number;
  /** 输出模式：DATA=数据行；VARS=上下文变量子集 */
  outputMode?: "DATA" | "VARS";
  /** VARS 模式下输出的变量名清单 */
  outputVars?: string[];
  /** DATA 模式：输出数据行；VARS 模式：变量键值对象 */
  output?: any;
  vars?: Record<string, any>;
}
