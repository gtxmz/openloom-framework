/**
 * 工作流编辑器类型定义
 * 类 WarmFlow 轻量工作流 JSON Schema
 */

import type { ConditionFieldOption, FieldPermConfig } from "../ConditionGroupEditor/types";

/** 节点类型枚举 */
export type NodeType =
  | "start"
  | "end"
  | "void"
  | "manual"
  | "condition"
  | "parallel"
  | "merge"
  | "cc"
  | "subprocess"
  | "task"
  | "waitEvent"
  | "annotation";

/** 节点状态（在途流程展示用） */
export type NodeStatusType = "completed" | "active" | "pending" | "skipped";

/** 审批人来源类型（level=逐级审批，model=模型字段，custom=自定义，prev=由上一节点指定人员） */
export type AssigneeType = "level" | "model" | "custom" | "prev";

/** 未匹配到人员时的操作（skip=跳过放行，error=报错阻断本次操作；缺省按 error） */
export type EmptyAssigneeAction = "skip" | "error";

/** 自定义审批人配置（assigneeType 为 custom 时使用，按类型分组存储业务键：组织类存编码、人员存账号） */
export interface CustomAssigneeConfig {
  /** 角色编码列表 */
  roleCodes: string[];
  /** 岗位编码列表 */
  postCodes: string[];
  /** 部门编码列表 */
  deptCodes: string[];
  /** 人员账号列表 */
  accounts: string[];
}

/** 「由上一节点指定人员」的人员范围（同时配置多个维度时取交集，维度内多选任一命中；全空=不限制） */
export interface PrevAssigneeScope {
  /** 角色编码列表 */
  roleCodes: string[];
  /** 岗位编码列表（含下级岗位） */
  postCodes: string[];
  /** 部门编码列表（含下级部门） */
  deptCodes: string[];
}

/** 审批方式（or=或签，and=会签） */
export type ApprovalMode = "or" | "and";

/** 人工节点操作权限类型 */
export type ManualPermission = "reject" | "transfer" | "cc" | "save" | "addSign" | "void";

/** 完成条件类型（count=指定人数，percent=指定比例） */
export type CompletionType = "count" | "percent";

/** 完成条件配置（或签/会签时使用） */
export interface CompletionCondition {
  /** 条件类型：指定人数或指定比例 */
  type: CompletionType;
  /** 人数（type为count时）或百分比数值（type为percent时，如 50 表示 50%） */
  value: number;
}

/** 驳回策略 */
export type RejectStrategy = "prev" | "initiator" | "specified";

/** 超时处理动作 */
export type TimeoutAction = "auto_pass" | "auto_reject" | "notify";

/** 汇聚策略 */
export type MergeStrategy = "all" | "any" | "count";

/** 聚合入边过滤条件：决定哪些入边参与聚合判定 */
export type MergeEdgeFilter = "all" | "activated";

/** 通知方式 */
export type NotifyMethod = "site" | "email" | "sms";

/** 节点操作人动作（与后端流程引擎动作全集对齐） */
export type OperatorAction =
  | "start"
  | "submit"
  | "submit_first"
  | "approve"
  | "reject"
  | "transfer"
  | "addSign"
  | "cc"
  | "save"
  | "void"
  | "auto_pass"
  | "auto_reject"
  | "skip"
  | "fail"
  /** 逐级审批：未达目标等级，自动转交其上级 */
  | "level_ascend"
  /** 逐级审批结束：到顶/成环/超过最大轮次时节点正常结束 */
  | "level_chain_end";

// ==================== 节点 Properties 定义 ====================

/**
 * 开始节点删除策略：always=任何情况可删 / draftOnly=退回后不可删（默认）/ never=任何情况都不可删。
 * 修改发布（不升版本）后对在途实例实时生效
 */
export type FlowDeletePolicy = "always" | "draftOnly" | "never";

/** 开始节点属性 */
export interface StartProperties {
  /** 发起人范围（角色/部门ID列表，空表示所有人） */
  initiatorScope?: string[];
  /** 发起表单字段 */
  formFields?: string[];
  /**
   * 发起人字段权限：基础模式（缺省全部只读）+ 字段级规则（可带生效条件）。
   * 为空表示未启用，保持历史「发起人全部字段可编辑」行为（存量流程零迁移）。
   */
  fieldPerm?: FieldPermConfig;
  /** PC端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容；必填，承载新增/流程编辑表单界面） */
  pcView?: ViewRef;
  /** 移动端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容；可选，为空时移动端回落PC视图） */
  mobileView?: ViewRef;
  /**
   * 删除策略（缺省按 draftOnly）：控制发起人对草稿与退回待办的自助删除入口；
   * 读取时按实时版本行，修改发布不升版本即对在途实例生效
   */
  deletePolicy?: FlowDeletePolicy;
  /**
   * 删除流程时是否同步删除已入库的业务数据（缺省/true=同步删除；false=保留业务行，
   * 由流程取消事件通知业务侧自行标记终止态）
   */
  deleteDataOnCancel?: boolean;
}

/** 作废节点属性（表示流程非正常终止，只能连入不能连出） */
export interface VoidProperties {
  /** 作废原因说明 */
  reason?: string;
}

/** 人工节点属性 */
export interface ManualProperties {
  /** 审批人来源类型 */
  assigneeType: AssigneeType;
  /** 审批人ID列表（历史字段，自定义审批人请使用 customAssignees） */
  assignees: string[];
  /** 自定义审批人配置（assigneeType 为 custom 时使用） */
  customAssignees?: CustomAssigneeConfig;
  /** 模型字段审批人：选中的数据模型字段ID（assigneeType 为 model 时使用，仅可选 ID/数组类型字段） */
  modelFieldId?: string;
  /**
   * 允许指定多人（仅 assigneeType 为 prev 时生效；缺省 false=提交弹窗单选，
   * 开启后弹窗可多选，到位后按节点审批方式（或签/会签）判定完成）
   */
  allowMultiple?: boolean;
  /**
   * 指定人员范围（仅 assigneeType 为 prev 时生效；全空/未配置=不限制。
   * 同时配置角色/岗位/部门时须同时满足（取交集），维度内多选任一命中，岗位/部门含下级）
   */
  prevAssigneeScope?: PrevAssigneeScope;
  /**
   * 是否向选人用户展示人员范围明细（仅 assigneeType 为 prev 且配置了范围时生效；缺省 false）。
   * true=列出具体角色/岗位/部门名称；false=仅提示存在人员范围、不列明细；未配置范围时不展示提示。
   * 只控制说明文字，角色/岗位/部门过滤与服务端强制校验照旧生效
   */
  prevScopeTip?: boolean;
  /**
   * 逐级审批（仅 assigneeType 为 level 时生效；缺省 false=仅直属上级审批一次）。
   * 开启后：未达目标等级的审批人审批后自动转交其上级；达标者本人审批完成后节点结束；
   * 无上级（已到顶）时当级审批后结束。逐级审批固定为或签、逐轮单人推进，完成条件不生效
   */
  levelAscend?: boolean;
  /** 逐级审批目标等级（缺省 1；审批等级数值越大级别越高，0=未维护） */
  levelAscendThreshold?: number;
  /** 未匹配到人员时的操作（缺省按报错：阻断本次操作并提示） */
  emptyAssigneeAction?: EmptyAssigneeAction;
  /** 审批方式：或签/会签 */
  approvalMode: ApprovalMode;
  /** 完成条件（或签默认1人完成，会签默认全部完成） */
  completionCondition?: CompletionCondition;
  /**
   * 驳回策略（多选）：prev=上一节点 / initiator=发起人 / specified=指定节点（目标由本节点连出的驳回线决定）。
   * 可同时勾选多项，运行时候选目标合并去重，由审批人在退回弹窗中选择
   */
  rejectStrategies?: RejectStrategy[];
  /** 操作权限列表（reject=退回/transfer=转办/cc=抄送/save=保存/addSign=加签/void=作废） */
  permissions?: ManualPermission[];
  /** 是否允许退回（历史字段，请使用 permissions 中的 reject 代替） */
  allowReject?: boolean;
  /** 可编辑表单字段（历史字段，无配置入口；节点启用 fieldPerm 后由字段权限决定可写范围） */
  formFields?: string[];
  /**
   * 表单字段权限：基础模式（缺省全部只读）+ 字段级规则（可带生效条件）。
   * 为空表示节点未启用字段权限，保持历史「全部字段可编辑」行为（存量流程零迁移）。
   */
  fieldPerm?: FieldPermConfig;
  /** PC端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容） */
  pcView?: ViewRef;
  /** 移动端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容） */
  mobileView?: ViewRef;
  /** 超时配置 */
  timeout?: {
    hours: number;
    action: TimeoutAction;
  };
}

/** 条件分支项（条件路由节点内部使用，每项关联一条出边） */
export interface ConditionBranch {
  /** 条件唯一 ID */
  id: string;
  /** 条件标签（展示用，如“金额>5万”） */
  label: string;
  /** 条件表达式（引擎执行用） */
  expression: string;
  /** 关联的出边 ID，满足条件时走该边 */
  edgeId: string;
}

/** 条件路由节点属性 */
export interface ConditionProperties {
  /** 条件分支列表（按优先级顺序评估，先匹配先生效） */
  conditions: ConditionBranch[];
  /** 默认分支边 ID（所有条件都不满足时走该边，可不设置） */
  defaultEdgeId?: string;
}

/** 并行路由节点属性 */
export interface ParallelProperties {
  /** 并行分支描述 */
  description?: string;
}

/** 聚合路由节点属性 */
export interface MergeProperties {
  /** 汇聚策略：all=全部完成、any=任意一条完成、count=指定条数完成 */
  strategy: MergeStrategy;
  /** 需完成的分支数（strategy为count时使用） */
  count?: number;
  /**
   * 入边过滤条件：
   * - all（默认）：统计全部入边，引擎等待所有入边对应的分支完成
   * - activated：仅统计已激活的入边（条件路由未选择的分支对应的入边不参与计数），
   *   引擎只等待实际被激活的分支完成即可放行
   */
  edgeFilter?: MergeEdgeFilter;
}

/** 抄送节点属性 */
export interface CcProperties {
  /** 抄送人配置（角色/岗位/部门/人员四类并集展开为实际接收人，复用人工节点自定义审批人结构） */
  customRecipients?: CustomAssigneeConfig;
  /** 抄送人ID列表（历史字段，已废弃不再读写） */
  recipients?: string[];
  /** 通知方式 */
  notifyMethod: NotifyMethod[];
  /** PC端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容） */
  pcView?: ViewRef;
  /** 移动端视图（编码+版本号；旧数据为视图ID字符串，读取时需兼容） */
  mobileView?: ViewRef;
}

/** 子流程执行方式：sync=父流程等待子流程完成后继续（缺省）；async=触发后父流程立即继续 */
export type SubprocessMode = "sync" | "async";

/** 子流程发起人类型：父流程发起人（缺省）/ 父流程当前节点执行人 / 固定人员 */
export type SubprocessInitiatorType = "parentInitiator" | "prevOperator" | "fixed";

/** 子流程节点属性 */
export interface SubprocessProperties {
  /** 引用的流程定义ID */
  definitionId: string;
  /** 执行方式（缺省按同步） */
  mode?: SubprocessMode;
  /** 发起人类型（缺省按父流程发起人） */
  initiatorType?: SubprocessInitiatorType;
  /** 固定发起人账号（initiatorType=fixed 时必填） */
  initiatorAccount?: string;
  /** 输入参数映射：key=子流程目标字段、value=父流程来源字段（两侧均为寻址键，子表列形如 code$fieldKey） */
  inputMapping?: Record<string, string>;
  /** 输出参数映射：key=父流程目标字段、value=子流程来源字段（两侧均为寻址键，子表列形如 code$fieldKey） */
  outputMapping?: Record<string, string>;
}

/** 任务节点属性 */
export interface TaskProperties {
  /** 选中的业务脚本ID列表（触发事件=任务节点且启用的脚本，可多选，按选择顺序执行） */
  scriptIds: string[];
}

/** 等待事件节点属性 */
export interface WaitEventProperties {
  /** 等待的事件名称（不可为空） */
  eventName: string;
}

/** 视图类型（base_* 为基础视图，其余为普通视图；all/base_all 为双平台通用） */
export type ViewOptionType = "pc" | "mobile" | "all" | "base_pc" | "base_mobile" | "base_all";

/** 视图选项（父组件传入供人员节点选择） */
export interface ViewOption {
  /** 视图ID */
  id: string;
  /** 视图名称 */
  name: string;
  /** 视图编码 */
  code: string;
  /** 视图类型（all/base_all 为双平台通用视图，PC 与移动端均可选择） */
  type: ViewOptionType;
  /** 当前最新版本号（渲染时依据 编码+版本号 查询视图内容） */
  version: number;
}

/** 视图引用（节点属性中保存的视图绑定：编码+版本号；旧数据可能为纯视图ID字符串，读取时需兼容） */
export interface ViewRef {
  /** 视图编码 */
  code: string;
  /** 版本号（默认最新版本） */
  version: number;
}

/** 所有节点属性联合类型 */
export type NodeProperties =
  | StartProperties
  | VoidProperties
  | ManualProperties
  | ConditionProperties
  | ParallelProperties
  | MergeProperties
  | CcProperties
  | SubprocessProperties
  | TaskProperties
  | WaitEventProperties;

// ==================== 工作流定义 ====================

/** 工作流节点 */
export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  x: number;
  y: number;
  properties: Record<string, any>;
}

/** 工作流连线 */
export interface WorkflowEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  /** 源锚点 ID（如 "nodeId_left"），保留连线起点在节点边上的具体位置 */
  sourceAnchorId?: string;
  /** 目标锚点 ID */
  targetAnchorId?: string;
  /** 连线起点坐标（导出时由锚点派生写回，导入时不再采信） */
  startPoint?: { x: number; y: number };
  /** 连线终点坐标（导出时由锚点派生写回，导入时不再采信） */
  endPoint?: { x: number; y: number };
  /** 折线路径点：导出为画面上实际生成的路径；仅在 manualRoute 为 true 时作为锁定形状参与导入 */
  pointsList?: { x: number; y: number }[];
  /** 锁定走线：为 true 时保留中间折点形状，仅端点跟随锚点 */
  manualRoute?: boolean;
  /** 连线标签（纯展示，不参与引擎判断） */
  label?: string;
  /** 是否为驳回线（红色显示） */
  isReject?: boolean;
  /** 驳回条件表达式（当 isReject 为 true 时，用于判断是否满足驳回条件） */
  rejectCondition?: string;
}

/** 工作流定义 */
export interface WorkflowDefinition {
  id: string;
  name: string;
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// ==================== 在途流程状态 ====================

/** 节点操作人信息 */
export interface NodeOperator {
  userId: string;
  userName: string;
  action?: OperatorAction;
  comment?: string;
  operateTime?: string;
}

/** 节点状态 */
export interface NodeStatus {
  nodeId: string;
  status: NodeStatusType;
  operators?: NodeOperator[];
  startTime?: string;
  endTime?: string;
}

/** 流程实例状态 */
export interface FlowInstanceStatus {
  definitionId: string;
  instanceId: string;
  /** 实例状态（见后端 FlowConst.STATE_*；缺省时不做终态抑制，兼容旧后端） */
  state?: string;
  nodeStatuses: NodeStatus[];
  /**
   * 已激活的连线 ID 列表：后端按实例全部令牌的激活边取并集，即实际走过的边。
   * 缺省（旧后端）时前端退回「两端节点都到达」推断
   */
  activatedEdgeIds?: string[];
}

// ==================== 组件 Props ====================

/** 子流程选项（子流程所属业务下的工作流） */
export interface SubprocessOption {
  /** 流程定义 ID */
  id: string;
  /** 流程名称 */
  name: string;
  /** 是否已发布（未发布仅标注提示，允许配置、发布时给警告） */
  published?: boolean;
}

/** 子流程所属业务选项（子流程节点跨业务选择时的业务列表） */
export interface SubprocessBusinessOption {
  /** 业务ID */
  id: string;
  /** 业务名称 */
  name: string;
}

/** 按ID定位到的工作流信息（跨业务回显：配置的子流程不属于当前业务时反查其归属） */
export interface SubprocessWorkflowInfo {
  /** 工作流ID */
  id: string;
  /** 工作流名称 */
  name: string;
  /** 所属业务ID */
  businessId: string;
  /** 是否已发布 */
  published?: boolean;
}

/**
 * 子流程配置的数据加载回调（由设计器宿主注入，框架包不依赖业务 API）。
 * 未注入时子流程面板退化为仅展示已存配置（只读预览场景）。
 */
export interface SubprocessDataLoader {
  /** 当前业务ID（子流程所属业务选择的默认值） */
  currentBusinessId?: string;
  /** 加载指定业务下可选工作流列表 */
  loadWorkflows: (businessId: string) => Promise<SubprocessOption[]>;
  /** 加载指定业务的数据模型字段树（含子表节点，供映射字段选择） */
  loadDataModel: (businessId: string) => Promise<DataModel[]>;
  /** 按工作流ID反查其归属业务（跨业务回显定位用；查不到返回 null） */
  locateWorkflow?: (workflowId: string) => Promise<SubprocessWorkflowInfo | null>;
}

/** 任务节点脚本选项（父组件传入供任务节点选择，来自业务模块「脚本」页） */
export interface ScriptOption {
  /** 脚本ID */
  id: string;
  /** 脚本名称 */
  name: string;
}

/** 工作流编辑器 Props */
export interface WorkflowEditorProps {
  /** 工作流定义数据（v-model） */
  modelValue?: WorkflowDefinition | null;
  /** 是否只读模式（在途查看） */
  readonly?: boolean;
  /** 流程实例状态（在途查看时传入） */
  flowStatus?: FlowInstanceStatus | null;
  /** 是否正在保存，由父组件控制 */
  saving?: boolean;
  /** 可选任务节点业务脚本列表（供任务节点选择，触发事件=任务节点且启用） */
  scriptList?: ScriptOption[];
  /** 可选视图列表（供开始节点/人工节点选择PC端/移动端视图） */
  viewList?: ViewOption[];
  /** 数据模型字段列表（供人工节点“模型字段”审批人选择，仅 ID/数组类型可选；子流程节点映射字段的父侧来源） */
  dataModel?: DataModel[];
  /** 子流程所属业务列表（供子流程节点跨业务选择；未传时仅可使用默认业务） */
  subprocessBusinesses?: SubprocessBusinessOption[];
  /** 子流程配置数据加载回调（宿主注入：候选工作流与映射字段树） */
  subprocessLoader?: SubprocessDataLoader;
}

/** 节点配置元数据（用于拖拽面板） */
export interface NodeMeta {
  type: NodeType;
  label: string;
  icon: string;
  /** 节点库图标颜色：取画布中该节点默认态的主体色，改画布节点配色时须同步 */
  color: string;
  description: string;
  /** 默认宽高 */
  width: number;
  height: number;
}

/** 右键菜单项 */
export interface WorkflowMenuItem {
  label: string;
  icon: string;
  /** 危险操作（删除等），显示为红色 */
  danger?: boolean;
  onClick: () => void;
}

/** 工具栏按钮类型（用于 toolbarActions 控制显示） */
export type ToolbarActionType =
  "undo" | "redo" | "zoomIn" | "zoomOut" | "fitView" | "validate" | "exportJson" | "importJson" | "deleteSelected" | "save";

/** 默认显示的全部工具栏按钮（按 UI 上的顺序） */
export const ALL_TOOLBAR_ACTIONS: ToolbarActionType[] = [
  "undo",
  "redo",
  "zoomIn",
  "zoomOut",
  "fitView",
  "validate",
  "exportJson",
  "importJson",
  "deleteSelected",
  "save"
];

/** 唯一性节点类型：画布中最多只能存在一个（开始/结束） */
export const UNIQUE_NODE_TYPES: NodeType[] = ["start", "end"];

/** 字段权限角色选项（角色ID + 编码 + 名称） */
export interface WorkflowRoleOption {
  id: string;
  /** 角色编码（字段权限角色条件按编码存储与比对） */
  code: string;
  name: string;
}

/**
 * 字段权限目标字段选项：主表字段、子表整表、子表列。
 * 子表列用 `子模型code$列fieldKey` 寻址（与后端 REF_ATTR_SEPARATOR 同源），只出现在权限规则里，不进入条件求值上下文。
 */
export interface PermFieldOption extends ConditionFieldOption {
  /** 是否子表列（整表为 false/缺省） */
  column?: boolean;
  /** 字段是否必填（设计期元信息，仅用于警告） */
  required?: boolean;
  /** 是否派生字段（值由联动脚本算出） */
  derived?: boolean;
}

/** 字段权限目标字段分组：主表一组，每张子表一组（整表 + 列） */
export interface PermFieldGroup {
  label: string;
  options: PermFieldOption[];
}

export interface DataModel {
  /** 字段唯一标识（后端主键，前端绑定引用用） */
  id: string;
  /** 字段程序标识（表单数据键、代码引用），同一模型内唯一 */
  fieldKey: string;
  /** 中文显示名 */
  label: string;
  type:
    | "TEXT" //短文本
    | "LONG_TEXT" //长文本
    | "CODE" //编码|数据字典
    | "BILL_NO" //单据号
    | "INTEGER" //整数
    | "DECIMAL" //小数
    | "DATE" //日期
    | "TIME" //时间
    | "DATETIME" //日期时间
    | "BOOLEAN" //布尔值
    | "ID" //数据库某个表的主键
    | "ARRAY_MAX" //数组(max)：JSON解析的数组，不限长度（物理长文本），不可查询
    | "ARRAY_1000" //数组(1000)：JSON解析的数组，固定长度（物理STRING(1000)），可查询
    | "OBJECT"; //其他数据模型
  /** 是否必填（字段权限校验用：必填字段被置只读时给出警告） */
  required?: boolean;
  /** 数据字典 ID（type 为 CODE 时，条件值下拉按字典项渲染） */
  dictId?: string;
  /** 是否为子表（子模型）节点：字段权限按整表控制，不支持列级/行级 */
  subTable?: boolean;
  /** 子表与主表的关联关系（子表节点专用；子流程整表映射要求两端关系一致） */
  relation?: "ONE_TO_ONE" | "ONE_TO_MANY";
  /** 是否派生字段（值由系统按公式计算，配成可编辑不会生效） */
  derived?: boolean;
  /**
   * 是否引用属性（OBJECT other_module 引用模型的属性，绑定值为运行态按合成键
   * `<OBJECT字段fieldKey>$<引用字段fieldKey>` 回填的只读值，不参与提交）
   */
  refAttr?: boolean;
  children?: DataModel[];
}

/**
 * 引用属性合成键分隔符（与后端 BizDesignFieldConstants.REF_ATTR_SEPARATOR 孪生，两端须同步修改）；
 * 字段 fieldKey 白名单不含 $，合成键不会与物理列名冲突
 */
export const REF_ATTR_SEPARATOR = "$";

/**
 * 子流程映射整表寻址键的列位标记：子表整表={@link REF_ATTR_SEPARATOR} 后接 `*`
 * （即 `<子模型code>$*`），表示两表整表数据按同名列（fieldKey 相同）配对整体搬运。
 * 与后端 BizDesignFieldConstants.MAPPING_WHOLE_TABLE_MARK 孪生，两端须同步修改；
 * 字段 fieldKey 白名单不含 *，列位标记不会与物理列名冲突
 */
export const WHOLE_TABLE_MARK = "*";

/**
 * 系统维护字段的 fieldKey：值由服务端生成/管理，业务表单不采集也不必填，
 * 字段权限的目标字段下拉与必填只读警告均不含它们（对它们配规则无实际效果）。
 * 与设计器 designModel.vue 的 BASIC_FIELD_KEYS 同源，两处清单须同步维护；
 * 流程标题虚拟字段不在其中——发起模式它由发起人填写
 */
export const SYSTEM_FIELD_KEYS: ReadonlySet<string> = new Set([
  "id",
  "bill_no",
  "master_id",
  "comp_id",
  "create_time",
  "create_by",
  "create_ip",
  "update_time",
  "update_by",
  "update_ip",
  "deleted",
  "version",
  "sort_no"
]);

/** 是否系统维护字段 */
export const isSystemFieldKey = (fieldKey?: string): boolean => !!fieldKey && SYSTEM_FIELD_KEYS.has(fieldKey);
