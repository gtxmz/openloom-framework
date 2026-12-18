/* ==================== 轻量工作流运行时类型定义 ==================== */
/* 后端 longAsString=true：所有 Long 主键/外键序列化为字符串 */

/* 子流程实例展示行（父实例表单页的子流程区块） */
declare interface FlowChildInstance {
  instanceId: string;
  title?: string;
  /** 子实例当前节点名称（逗号分隔；为空表示尚未到达节点） */
  nodeName?: string;
  state?: FlowInstanceState;
}

/* 实例状态（见后端 FlowConst.STATE_*） */
declare type FlowInstanceState = "DRAFT" | "RUNNING" | "APPROVED" | "REJECTED" | "VOIDED" | "FAILED" | "FORCE_FINISHED";

/* 任务状态 */
declare type FlowTaskState = "PENDING" | "DONE" | "CANCELLED";

/* 节点操作人信息（对齐 WorkflowEditor NodeOperator） */
declare interface FlowNodeOperator {
  userId: string;
  userName: string;
  /** 操作动作（见后端 FlowConst.ACTION_*；进行中节点的操作人可为空表示待办人） */
  action?: string;
  comment?: string;
  operateTime?: string;
}

/* 节点状态（对齐 WorkflowEditor NodeStatus；未到达节点不返回，前端自动置灰） */
declare interface FlowNodeStatus {
  nodeId: string;
  /** completed已完成 / active进行中 / skipped已跳过 */
  status: "completed" | "active" | "skipped" | "pending";
  operators?: FlowNodeOperator[];
  startTime?: string;
  endTime?: string;
}

/* 流程实例状态（对齐 WorkflowEditor FlowInstanceStatus，供流程图高亮） */
declare interface FlowInstanceStatus {
  definitionId: string;
  instanceId: string;
  /** 实例状态（RUNNING/REJECTED 为在途；终态时前端不再对未经过节点提示"待处理"，缺省不做抑制） */
  state?: FlowInstanceState;
  nodeStatuses: FlowNodeStatus[];
  /** 已激活的连线 ID 列表（实际走过的边；缺省时前端退回「两端节点都到达」推断） */
  activatedEdgeIds?: string[];
}

/* 流程进度（生效定义 + 节点状态） */
declare interface FlowProgress {
  /** 实例引用版本的流程定义 JSON（实时读取，含 nodes/edges，可直接传给 WorkflowEditor） */
  definition: Record<string, any>;
  status: FlowInstanceStatus;
}

/* 处理意见/操作记录分页入参 */
declare interface ReqFlowRecordPageParams extends ReqPage {
  instanceId: string;
}

/* 流程操作/意见记录（分页接口 id 倒序=最新在前） */
declare interface FlowRecord {
  id: string;
  /** 节点ID（系统动作为空） */
  nodeId?: string;
  nodeName?: string;
  /** 流程去向节点名（该操作后流程到达的节点：强制跳转取extra目标，其余取后一条记录所在节点，最新记录按实例状态推导，终态为空） */
  nextNodeName?: string;
  /** 来源节点名清单（仅强制跳转记录有值，可能逗号分隔多节点） */
  fromNodeNames?: string;
  /** 操作人ID（系统动作为空） */
  operatorId?: string;
  /** 操作人姓名（系统动作为"系统"） */
  operatorName?: string;
  /** 操作人岗位名称（主岗位，无则空） */
  operatorPost?: string;
  /** 操作人部门名称（主岗位首个部门，无则空） */
  operatorDept?: string;
  /** 接收人用户ID列表（与 targetNames 一一对应，供人员卡片查询） */
  targetIds?: string[];
  /** 接收人姓名列表（转办/加签/抄送解析自extra，其余动作为后一条记录操作人） */
  targetNames?: string[];
  /** 操作动作（见后端 FlowConst.ACTION_*） */
  action?: string;
  /** 操作动作中文标签 */
  actionLabel?: string;
  comment?: string;
  createTime?: string;
  /** 待办停留时长毫秒（本记录与时间上更早一条记录的时差，最早一条为 null；展示侧仅对任务完成类动作展示) */
  durationMillis?: number;
}

/* 数据变更明细条目（主表字段/子表明细） */
declare interface FlowDataChangeItem {
  /** field=主表字段 / sub=子表明细（整体一条） */
  kind: "field" | "sub";
  /** 字段key / 子表物理表名 */
  fieldKey?: string;
  fieldName?: string;
  oldValue?: any;
  newValue?: any;
}

/* 数据变更记录（流程内修改审计，时间倒序） */
declare interface FlowDataChange {
  id: string;
  /** 变更人ID（脚本节点无登录态为空，前端显示"系统"） */
  operatorId?: string;
  operatorName?: string;
  ip?: string;
  createTime?: string;
  /** 产生该变更的流程实例ID（直改等无实例来源为空） */
  instanceId?: string;
  /** 流程实例标题（无实例来源为空） */
  instanceTitle?: string;
  items: FlowDataChangeItem[];
}

/* 流程实例列表项（业务数据「历次流程」切换条；id 倒序） */
declare interface FlowInstanceListItem {
  /** 实例ID */
  id: string;
  /** 流程标题 */
  title?: string;
  /** 工作流ID */
  workflowId?: string;
  /** 实例状态（见 FlowInstanceState） */
  state?: FlowInstanceState;
  /** 发起时间 */
  startTime?: string;
}

/* 流程表单页数据（实例表单页：审批态/查看态由服务端判定） */
declare interface FlowFormData {
  /** 页面身份：task=审批（当前登录人在本实例还有待办）/ detail=查看 / create=发起；实例入口由服务端判定，不接受 URL 指定 */
  mode: "task" | "detail" | "create";
  /** 流程实例ID（无实例时为空） */
  instanceId?: string;
  title?: string;
  /** 业务数据模型ID（切换详情路由用） */
  modelId?: string;
  /** 模型存储类型：LOCAL=平台库（缺省）/ EXTERNAL=外部只读模型（表单只读、不提供保存/提交） */
  storageType?: BizStorageType;
  /** 业务数据行ID（切换详情路由用） */
  dataId?: string;
  /** 业务ID（由实例上下文回填：URL 只带实例ID直开实例时，前端据此补齐业务参数） */
  businessId?: string;
  /** 工作流ID（实例来源流程；打印模板节点绑定按 workflowId:nodeId 匹配） */
  workflowId?: string;
  /** 父流程实例ID（子流程实例才有值；子实例页父流程链接用） */
  parentInstanceId?: string;
  /** 父流程标题（子流程实例才有值） */
  parentTitle?: string;
  /** 子流程实例列表（本实例为父流程时的子流程区块；无子实例时为空列表） */
  children?: FlowChildInstance[];
  state?: FlowInstanceState;
  /** 当前任务所属节点ID（审批态） */
  nodeId?: string;
  nodeName?: string;
  /** 当前节点操作权限（见前端 ManualPermission：reject/transfer/cc/save/addSign/void；批准恒允许） */
  permissions?: string[];
  /**
   * 当前节点的退回候选目标（仅允许退回时下发，由后端按节点驳回策略计算）。
   * 候选唯一可直接退回；多于一个时须由审批人在退回弹窗中选择并通过 targetNodeId 提交
   */
  rejectTargets?: FlowRejectTarget[];
  /** 当前节点可编辑表单字段（列名白名单，空=不可编辑）：服务端按数据库当前值算出的首屏结果，动态条件变化后由前端按 fieldPerm 重新归约 */
  editableFields?: string[];
  /**
   * 当前节点的字段权限配置（基础模式 + 字段规则）。
   * 为空表示节点未启用字段权限，沿用 editableFields 白名单（存量流程零迁移）。
   */
  fieldPerm?: import("@/components/ConditionGroupEditor/types").FieldPermConfig;
  /** 当前登录用户命中的角色编码（字段权限规则中角色条件的求值依据；空表示无角色） */
  fieldPermRoleCodes?: string[];
  /** 角色编码→名称映射（仅供字段权限说明展示） */
  fieldPermRoleNames?: Record<string, string>;
  /** 表单视图 schema（未配置视图时为空，前端回退字段自动渲染） */
  schema?: import("@/components/designer/types").PageSchema;
  /** 主表模型字段（无视图回退自动表单时提供字段类型；含内置字段） */
  fields?: BizDataModelField[];
  /** 子表模型key列表（子表物理表名；动态行等子表组件的数据按此key随主表数据提交） */
  subModelKeys?: string[];
  /** 业务数据行（key=列名） */
  data?: Record<string, any>;
  /**
   * data 的乐观锁基线版本号：提交时原样带回 FlowOperateParams.version，期间被他人推进过则写入失败。
   * 单独开字段而不是从 data.version 取——data 要过 pickMainModelData 只保留模型字段，内置列会被挑掉。
   */
  version?: number;
  /** 任务已被处理降级标记：true 时仅填充 instanceId/title/modelId/dataId，前端转只读详情 */
  taskProcessed?: boolean;
  /**
   * 业务模型已被删除降级标记：true 时仅填充实例与任务基础字段，表单/流程上下文不可用，
   * 前端展示可读提示并停在当前页（不回退详情——详情接口同样依赖模型元数据，会二次报错）
   */
  modelMissing?: boolean;
  /**
   * 编辑流程在途标记：true=该数据的修改审批中（正式数据仍是旧值）。
   * task 模式本页 data 为待生效的暂存值（页顶提示"审批通过后生效"）；
   * detail 模式 data 恒为正式值，仅据此显示"修改审批中"提示条
   */
  pendingEdit?: boolean;
  /**
   * 未生效数据标记：true=该实例尚无业务主表行（草稿/审批通过后才入库的在途实例），
   * data 取自未生效数据；此时不提供业务编辑类入口
   */
  dataUnapplied?: boolean;
  /** 删除连带标记：true=删除该流程时业务数据一并删除（新增已入库渠道的确认文案据此区分） */
  deleteDataOnCancel?: boolean;
  /**
   * 删除流程审批标记：true=本实例为删除业务数据的审批流程。
   * task 模式只展示删除审批提示与批准/退回，不渲染可编辑表单（data/schema/permissions 为空）；
   * detail 模式同样不展示业务数据
   */
  deleteFlow?: boolean;
  /** 删除原因（发起人填写，删除审批页展示） */
  deleteReason?: string;
  /** 流程进度（生效定义+节点状态） */
  progress?: FlowProgress;
  /** 当前办理的任务ID（同实例多条待办时取最新一条；无待办为空） */
  myTaskId?: string;
  /** 当前登录人在本实例的全部待办（同实例并行会签/加签/退回可多条）：多条时页面内切换办理，URL 不变 */
  myPendingTasks?: FlowPendingTask[];
}

/* 退回候选目标（由后端按节点驳回策略计算下发） */
declare interface FlowRejectTarget {
  /** 目标节点ID（提交退回时作为 targetNodeId 回传） */
  nodeId: string;
  /** 目标节点名称（弹窗选项展示） */
  nodeName: string;
  /** 命中来源：prev=上一节点 / initiator=发起人 / specified=指定节点（驳回线目标） */
  kind: string;
}

/* 我在流程实例中的待办任务摘要 */
declare interface FlowPendingTask {
  id: string;
  /** 任务所属节点ID */
  nodeId?: string;
  /** 任务所属节点名称 */
  nodeName?: string;
}

/* 业务数据关联的最新流程实例摘要 */
declare interface FlowInstanceSummary {
  instanceId?: string;
  state?: FlowInstanceState;
  title?: string;
  /** 当前节点名称（逗号分隔） */
  currentNodeNames?: string;
  workflowId?: string;
  /** 当前登录人在该实例中的待办任务ID（无待办为空） */
  myPendingTaskId?: string;
  /** 编辑流程在途标记：true=修改审批中（详情页显示正式旧值+提示条"通过后生效"） */
  pendingEdit?: boolean;
}

/* 我的待办/已办任务分页查询参数 */
declare interface ReqFlowTaskPageParams extends ReqPage {
  /** PENDING待办（默认）/DONE已办 */
  state?: string;
  keyword?: string;
  /** 超时流程筛选：true 时仅返回到期且未查看的超时待办（与超时扫描口径同源） */
  overdue?: boolean;
  /** 所属业务（详情页筛选，空不限） */
  businessId?: string;
  /** 工作流（详情页筛选，空不限） */
  workflowId?: string;
  /** 实例状态（详情页状态筛选，见 FlowInstanceState） */
  instanceState?: string;
  /** 当前节点名称模糊匹配（详情页当前节点筛选，空不限） */
  currentNodeNames?: string;
  /** 创建日期范围（流程发起时间，yyyy-MM-dd 两元素数组，空不限） */
  startDateRange?: string[];
  /** 接收日期范围（任务到达时间，yyyy-MM-dd 两元素数组，空不限） */
  receiveDateRange?: string[];
  /** 操作时间范围（任务办结时间，yyyy-MM-dd 两元素数组，空不限；仅已办有意义） */
  operateDateRange?: string[];
}

/* 抄送事宜分页查询参数（恒为当前用户未查看的抄送） */
declare interface ReqFlowCcPageParams extends ReqPage {
  keyword?: string;
  /** 所属业务（详情页筛选，空不限） */
  businessId?: string;
  /** 工作流（详情页筛选，空不限） */
  workflowId?: string;
  /** 实例状态（见 FlowInstanceState） */
  state?: string;
  /** 当前节点名称模糊匹配（详情页当前节点筛选，空不限） */
  currentNodeNames?: string;
  /** 创建日期范围（流程发起时间，yyyy-MM-dd 两元素数组，空不限） */
  startDateRange?: string[];
  /** 接收日期范围（抄送到达时间，yyyy-MM-dd 两元素数组，空不限） */
  receiveDateRange?: string[];
}

/* 业务下的工作流下拉选项（详情页工作流名称筛选） */
declare interface FlowWorkflowOption {
  id: string;
  name: string;
}

/* 流程实例分页查询参数（我发起的 / 管理端） */
declare interface ReqFlowInstancePageParams extends ReqPage {
  /** 实例状态（多选，空不限） */
  state?: string[];
  keyword?: string;
  /** 所属业务（流程中心与详情页按单业务筛选，空不限） */
  businessId?: string;
  /** 所属业务集合（管理端流程干预跨模块多选，空不限；模块节点值由前端展开为业务 id 后提交） */
  businessIds?: string[];
  /** 工作流（详情页工作流名称筛选，空不限） */
  workflowId?: string;
  /** 业务模型是否缺失（管理端流程干预筛选用：true=模型已删除/不存在，false=模型正常，空不限） */
  modelMissing?: boolean;
  /** 当前节点名称模糊匹配（管理端流程干预/详情页当前节点筛选用，空不限） */
  currentNodeNames?: string;
  /** 发起日期范围（管理端流程干预/详情页创建日期筛选用，yyyy-MM-dd 两元素数组，空不限） */
  startDateRange?: string[];
  /** 接收日期范围（详情页接收日期筛选用，yyyy-MM-dd 两元素数组，空不限；我的请求的接收即发起时间） */
  receiveDateRange?: string[];
}

/* 流程干预入参（强制跳转/强制结束；跳转时 targetNodeId 必填且仅支持人工节点） */
declare interface FlowInterveneParams {
  instanceId: string;
  /** 目标节点ID（强制跳转必填） */
  targetNodeId?: string;
  /** 干预意见（必填留痕） */
  comment: string;
}

/* 管理端待办分页查询参数（超管按人查全租户 PENDING 待办） */
declare interface ReqFlowAdminTaskPageParams extends ReqPage {
  /** 办理人用户ID（空=全部办理人） */
  assigneeId?: string;
  /** 关键字（流程标题/节点名称模糊匹配） */
  keyword?: string;
  /** 任务类型（NORMAL普通/ADD_SIGN加签/TRANSFER转办，空不限） */
  taskKind?: string;
  /** 所属业务（空不限） */
  businessId?: string;
  /** 所属业务集合（管理端待办跨模块多选，空不限；模块节点值由前端展开为业务 id 后提交） */
  businessIds?: string[];
  /** 工作流（空不限） */
  workflowId?: string;
  /** 实例状态（多选，空=进行中+已退回，与后端默认口径一致） */
  instanceStates?: string[];
  /** 接收日期范围（任务到达时间，yyyy-MM-dd 两元素数组，空不限） */
  receiveDateRange?: string[];
  /** 创建日期范围（流程发起时间，yyyy-MM-dd 两元素数组，空不限） */
  startDateRange?: string[];
}

/* 管理员批量转办入参（跨实例，单批≤200） */
declare interface ReqFlowAdminTransferParams {
  /** 待办任务ID集合 */
  taskIds: string[];
  /** 目标办理人用户ID */
  targetUserId: string;
  /** 转办意见（留痕，可空） */
  comment?: string;
}

/* 管理员批量转办失败明细 */
declare interface FlowAdminTransferFail {
  taskId?: string;
  instanceId?: string;
  /** 流程标题 */
  instanceTitle?: string;
  /** 节点名称 */
  nodeName?: string;
  /** 原办理人姓名 */
  assigneeName?: string;
  /** 失败原因 */
  reason?: string;
}

/* 管理员批量转办结果（成功数 + 失败明细；部分成功由前端展示失败表） */
declare interface FlowAdminTransferResult {
  successCount: number;
  failCount: number;
  fails: FlowAdminTransferFail[];
}

/* 流程操作入参（批准/退回/转办/加签/抄送/保存/作废/重提交共用） */
declare interface FlowOperateParams {
  /** 待办任务ID（基于任务的操作必传） */
  taskId: string;
  /** 流程实例ID（必须与任务所属实例一致） */
  instanceId: string;
  /** 处理意见（退回/作废必填，其余可选） */
  comment?: string;
  /** 表单数据（批准/保存/重提交时保存）：只提交相对加载基线变化的字段，载荷 key 即用户的修改意图 */
  data?: Record<string, any>;
  /**
   * 乐观锁基线版本号（加载时由 FlowFormData.version 下发，提交时原样带回）。
   * 后端 long 统一序列化为字符串（app.yml longAsString），故这里是 string；
   * 仅写业务数据的操作需要传，退回/转办/抄送等不落数据的操作无需传。
   */
  version?: string;
  /** 目标人员ID列表（转办=单人；加签/抄送=多人） */
  assigneeIds?: string[];
  /**
   * 由上一节点指定人员：本次推进将到达的 prev 人工节点预置处理人。
   * key=节点ID（取自 probePrevAssignees 探测结果），value=人员ID列表；
   * 一次性消费不落库，allowMultiple=false 的节点服务端只取首个。
   */
  nextAssignees?: Record<string, string[]>;
  /** 已从表单移除、待保存成功/审批生效后清理的附件ID（退回、转办、抄送等不落数据的操作无需传） */
  removedFileIds?: string[];
  /**
   * 退回目标节点ID（仅退回时使用，取自 FlowFormData.rejectTargets）。
   * 候选唯一时可不传；候选多于一个时必传，且必须命中候选集合，否则本次退回被拒绝
   */
  targetNodeId?: string;
}

/* 「由上一节点指定人员」探测入参（提交/发起前模拟本次推进，收集可达的 prev 人工节点；只读不落库） */
declare interface FlowProbePrevParams {
  /** 待办任务ID（approve/submit 模式必传，与 instanceId 配对） */
  taskId?: string;
  /** 流程实例ID（taskId 模式必传） */
  instanceId?: string;
  /** 工作流ID（发起/编辑流程模式必传） */
  workflowId?: string;
  /** 业务数据模型ID（发起/编辑流程模式） */
  modelId?: string;
  /** 业务数据行ID（编辑流程模式） */
  dataId?: string;
  /** 表单数据（本次提交将落库的值；条件分支选边按此求值） */
  data?: Record<string, any>;
}

/* 「由上一节点指定人员」节点配置的人员范围（角色/岗位/部门取交集，岗位/部门含下级；缺省=不限制） */
declare interface FlowPrevAssigneeScope {
  roleIds?: string[];
  postIds?: string[];
  deptIds?: string[];
}

/* 「由上一节点指定人员」探测结果（每个节点一组，nodeId 为提交载荷 nextAssignees 的键） */
declare interface FlowPrevAssignee {
  nodeId: string;
  nodeName: string;
  /** 是否允许指定多人（false/缺省=提交弹窗单选） */
  allowMultiple?: boolean;
  /** 人员范围（探测下发；缺省=不限制，弹窗不过滤、不展示提示） */
  scope?: FlowPrevAssigneeScope;
  /** 是否展示范围明细（true=列出具体角色/岗位/部门；false/缺省=只提示存在人员范围、不列明细） */
  prevScopeTip?: boolean;
  /** 范围明细-角色名称（仅开关开启时下发，按配置顺序，已失效项跳过） */
  scopeRoleNames?: string[];
  /** 范围明细-岗位名称（仅开关开启时下发，按配置顺序，已失效项跳过） */
  scopePostNames?: string[];
  /** 范围明细-部门名称（仅开关开启时下发，按配置顺序，已失效项跳过） */
  scopeDeptNames?: string[];
}
