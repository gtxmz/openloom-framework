/* ==================== 通用业务数据运行时类型定义 ==================== */

/* 筛选算子（与后端 BizDataFilterOp 枚举一致） */
declare type BizDataFilterOp =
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

/* 筛选条件（field 必须为模型字段名，后端做白名单校验） */
declare interface BizDataFilter {
  field: string;
  op?: BizDataFilterOp;
  value?: any;
  /** between 算子的第二个值 */
  value2?: any;
}

/* 排序（dir 只能 asc/desc） */
declare interface BizDataOrder {
  field: string;
  dir?: "asc" | "desc";
}

/* 业务数据分页查询参数 */
declare interface ReqBizDataPageParams {
  modelId: string;
  pageNum: number;
  pageSize: number;
  filters?: BizDataFilter[];
  /** 平台注入条件（关联列表按主表记录注入）：模型方式按同字段覆盖合并，脚本/钩子方式由后端二次校验后丢弃不匹配行 */
  injectedFilters?: BizDataFilter[];
  orders?: BizDataOrder[];
  /** 查询方案ID（可空；为空走模型默认查询，请求体与未接入方案时完全一致） */
  planId?: string;
  /** 查询方案参数值（键为方案参数名；为空时后端按方案默认值处理） */
  params?: Record<string, any>;
}

/* 业务数据分页结果（后端 EasyPageResult） */
declare interface BizDataPageResult {
  data: Record<string, any>[];
  total: number;
  /** 总数语义（仅查询方案取数时返回；缺省视为精确） */
  totalMode?: BizQueryTotalMode;
  /** 方案执行告警（如超限截断、内存分页等提示），仅脚本方案返回 */
  warnings?: string[];
  /** 方案能力声明（filter/sort/exactTotal/export/keyword）；缺省表示未声明、前端不限能力 */
  capabilities?: BizQueryCapability[];
}

/* 业务数据选择器查询参数（LOOKUP 查询方案：分页远程搜索 / 一次全量 / 按父节点逐级取一层） */
declare interface ReqBizDataLookupParams {
  /** 数据模型ID（方案已绑定模型，前端未快照到模型时可省略） */
  modelId?: string;
  /** 查询方案ID（必须为 LOOKUP 场景方案） */
  planId: string;
  /** 搜索关键字（分页加载下空串返回空集合；全量与逐级加载可空） */
  keyword: string;
  /** 父节点取值（逐级加载：空表示取根层；分页与全量加载忽略） */
  parentValue?: string;
  pageNum: number;
  pageSize: number;
}

/* 业务数据选择器查询结果（附带方案声明的选项形状元数据，运行端以此决定渲染与交互） */
declare interface BizDataLookupResult {
  data: BizDataLookupItem[];
  total: number;
  /** 总数语义（缺省视为精确） */
  totalMode?: BizQueryTotalMode;
  /** 方案执行告警 */
  warnings?: string[];
  /** 方案能力声明 */
  capabilities?: BizQueryCapability[];
  /** 选项数据格式：FLAT平面 / TREE层级（缺省按 FLAT） */
  optionFormat?: BizQueryOptionFormat;
  /** 选项加载方式：PAGED分页 / FULL全量 / LAZY逐级（缺省按 PAGED） */
  loadMode?: BizQueryOptionLoadMode;
  /** 方案是否声明关键字搜索能力 */
  keywordEnabled?: boolean;
}

/* 选择器选项行（label/value 为标准化取值；层级选项另带 parentValue/hasChildren/children） */
declare interface BizDataLookupItem {
  label: string;
  value: any;
  /** 父级取值（层级选项） */
  parentValue?: string;
  /** 是否还有子节点（逐级加载：缺省视为未知，false 表示叶子） */
  hasChildren?: boolean;
  /** 子节点（全量层级由后端建树返回） */
  children?: BizDataLookupItem[];
  [key: string]: any;
}

/* ==================== 字段计算（配置、试算与单条重算） ==================== */

/** 计算方式（与后端 BizCalcService 支持的四种执行器一致） */
declare type BizCalcType = "FORMULA" | "LOOKUP" | "EXTERNAL" | "SCRIPT";

/** 计算存储：MATERIALIZED=落库物化（可筛选/排序/导出）/ READ_TIME=读时计算（仅展示） */
declare type BizCalcStorage = "MATERIALIZED" | "READ_TIME";

/** 计算失败策略：BLOCK=阻断并回滚 / KEEP=保留旧值并标记失败 */
declare type BizCalcFailPolicy = "BLOCK" | "KEEP";

/**
 * 字段计算配置（与后端 BizCalcConfig 一致）：按 calcType 只读取各自分支的配置项，
 * deps/onFail/recalcable/trial* 为四种方式公共配置。
 */
declare interface BizCalcConfig {
  /** 公式表达式（FORMULA）：变量为字段键，另提供 $user/$userName/$now */
  expression?: string;
  /** 关联取值（LOOKUP）：引用数据模型ID */
  refModelId?: string;
  /** 关联取值（LOOKUP）：本模型匹配字段键 */
  matchField?: string;
  /** 关联取值（LOOKUP）：引用模型匹配字段键 */
  refMatchField?: string;
  /** 关联取值（LOOKUP）：从引用模型行读取的字段键 */
  valueField?: string;
  /** 外部取值（EXTERNAL）：接口配置ID */
  apiId?: string;
  /** 外部取值（EXTERNAL）：请求体字段映射（请求键 → 本模型字段键） */
  requestFields?: Record<string, string>;
  /** 外部取值（EXTERNAL）：响应 JSON 取值路径（点分，如 data.amount） */
  outputPath?: string;
  /** 脚本取值（SCRIPT）：查询脚本ID（类型必须为「计算」） */
  scriptId?: string;
  /** 脚本取值（SCRIPT）：脚本返回 Map 中作为本字段值的键（空=唯一键或字段键） */
  outputField?: string;
  /** 显式依赖字段键（公式变量自动识别之外补充的依赖） */
  deps?: string[];
  /** 计算失败策略（空按 BLOCK） */
  onFail?: BizCalcFailPolicy;
  /** 是否允许单条重算（false 时不对该字段开放重算入口） */
  recalcable?: boolean;
  /** 规则版本 */
  calcVer?: number;
  /** 结果小数位（空按字段小数位） */
  precision?: number;
  /** 舍入方式（BigDecimal RoundingMode 名称，空按 HALF_UP） */
  rounding?: string;
  /** 空值处理：ZERO=置零 / NULL=保持空（空按 NULL） */
  emptyPolicy?: "ZERO" | "NULL";
  /** 是否开启实时试算 */
  trialEnabled?: boolean;
  /** 试算防抖毫秒（默认 500） */
  trialDebounce?: number;
  /** 试算超时毫秒（默认 3000） */
  trialTimeout?: number;
}

/** 字段计算试算请求（只读、不落库） */
declare interface ReqBizCalcPreviewParams {
  /** 数据模型ID */
  modelId: string;
  /** 业务数据行ID（编辑态传，新增态为空） */
  recordId?: string;
  /** 表单当前值（key=字段键） */
  data?: Record<string, any>;
  /** 目标字段（空=全部启用计算且开启试算的字段） */
  fields?: string[];
}

/** 单条重算请求（只重算允许重算的物化字段并写库留痕） */
declare interface ReqBizCalcRecalcParams {
  /** 数据模型ID */
  modelId: string;
  /** 业务数据行ID */
  recordId: string;
  /** 目标计算字段键（空=该行全部允许重算的字段） */
  fields?: string[];
}

/** 单个计算字段的结果 */
declare interface BizCalcValue {
  /** 字段键 */
  fieldKey: string;
  /** 字段名称 */
  name?: string;
  /** 计算状态 */
  status: "SUCCESS" | "FAILED";
  /** 计算结果（按字段类型归一化后的值） */
  value?: any;
  /** 数据来源摘要 */
  source?: string;
  /** 失败原因 */
  message?: string;
  /** 耗时（毫秒） */
  costMs?: number;
}

/** 计算结果集（试算与单条重算共用） */
declare interface BizCalcRunResult {
  /** 字段结果明细（按依赖顺序） */
  items: BizCalcValue[];
  /** 试算令牌（仅试算返回；提交时随请求头 X-Calc-Trial 带上） */
  trialToken?: string;
  /** 总耗时（毫秒） */
  costMs?: number;
}

/** 试算值与提交值不一致的单字段差异 */
declare interface BizCalcDiffItem {
  fieldKey: string;
  /** 试算时的值 */
  trialValue?: any;
  /** 本次重算得到的最终值 */
  value?: any;
}

/** 差异确认载荷（后端 611 的 msg 字段承载此 JSON） */
declare interface BizCalcDiffPayload {
  message?: string;
  items: BizCalcDiffItem[];
}


/* 业务数据变更记录分页查询参数 */
declare interface ReqBizDataChangePageParams {
  modelId: string;
  dataId: string;
  pageNum: number;
  pageSize: number;
}

/* 业务数据变更记录分页结果（后端 EasyPageResult；行结构见 FlowDataChange） */
declare interface BizDataChangePageResult {
  data: FlowDataChange[];
  total: number;
}

/* 发起流程 */
declare interface BizDataStartFlow {
  workflowId: string;
  title?: string;
  /** 由上一节点指定人员：本次推进将到达的 prev 人工节点预置处理人（key=节点ID，value=人员ID列表；一次性消费不落库） */
  nextAssignees?: Record<string, string[]>;
}

/* 新增业务数据（data key=数据库字段名，后端做模型白名单校验；数据修改走流程任务办理或管理态直改） */
declare interface BizDataSaveParams {
  modelId: string;
  /** 提交幂等键：同一表单会话内复用，重复提交（双击/重试）返回首次结果，不重复建数据与流程 */
  requestId?: string;
  data: Record<string, any>;
  /** 发起工作流（必填）：系统不允许无工作流直接新增，需要直接生效时配置无审批工作流 */
  startFlow: BizDataStartFlow;
  /** 创建模式时申请的草稿ID；保存成功后后端把草稿中的文件上下文迁移到真实数据行 */
  draftId?: string;
  /** 已从表单移除、待保存成功后清理的附件ID（不传则后端不清理） */
  removedFileIds?: string[];
}

/* 保存发起草稿（新增场景的「保存」：不写业务主表，只落未生效数据并生成 DRAFT 实例） */
declare interface BizDataSaveDraftParams {
  /** 业务ID（模型ID由服务端按业务主表反查） */
  businessId: string;
  /** 工作流ID（必须已发布） */
  workflowId: string;
  /** 表单数据（key=数据库字段名；不做必填校验） */
  data: Record<string, any>;
  /** 创建模式申请的附件草稿容器ID：首次保存的幂等键，也是附件上下文迁移来源 */
  sourceDraftId?: string;
  /** 本次保存已从表单移除的附件ID（随草稿累积，入库时统一清理） */
  removedFileIds?: string[];
}

/* 保存发起草稿结果 */
declare interface BizDraftSaveResult {
  /** 预留业务数据ID（提交入库时落库） */
  dataId?: string;
  /** DRAFT 实例ID */
  instanceId?: string;
  /** 开始节点待办任务ID（保存后跳办理态） */
  taskId?: string;
  /**
   * 未生效数据版本号（提交时作乐观锁基线）。
   * 后端 long 统一序列化为字符串（app.yml longAsString），故这里是 string
   */
  version?: string;
}

/* 删除流程提交（对已有数据发起删除流程：审批通过后删除业务数据，需业务 delete 权限位；活跃实例时后端拒绝） */
declare interface BizDataDeleteSubmitParams {
  modelId: string;
  dataId: string;
  workflowId: string;
  /** 删除申请标题（留空由后端按标题规则生成） */
  title?: string;
  /** 删除原因（审批页展示） */
  reason?: string;
  /** 由上一节点指定人员：本次推进将到达的 prev 人工节点预置处理人（key=节点ID，value=人员ID列表；一次性消费不落库） */
  nextAssignees?: Record<string, string[]>;
}

/* 流程编辑提交（对已有数据发起编辑流程：修改先入暂存、审批通过后写入正式数据，需业务 flowEdit 权限位；活跃实例时后端拒绝） */
declare interface BizDataEditSubmitParams {
  modelId: string;
  dataId: string;
  workflowId: string;
  data: Record<string, any>;
  /** 乐观锁基线版本号（读取详情行时的版本值，模型无版本列时可空；后端 long 统一序列化为字符串） */
  version?: string;
  /** 由上一节点指定人员：本次推进将到达的 prev 人工节点预置处理人（key=节点ID，value=人员ID列表；一次性消费不落库） */
  nextAssignees?: Record<string, string[]>;
  /** 已从表单移除、待审批生效后清理的附件ID（暂存到审批通过时才真正删除，驳回保留） */
  removedFileIds?: string[];
}

/* 保存结果 */
declare interface BizDataSaveResult {
  id: string;
  /** 单据号（主表且配置了单据号规则时生成） */
  billNo?: string;
  /** 工作流关联记录ID（发起了工作流时返回） */
  flowRelId?: string;
  /** 工作流实例ID（发起了工作流时返回） */
  instanceId?: string;
}

/* 业务列表列单元格组件配置（结构对齐设计器 ComponentSchema 的常用键） */
declare interface BizColumnCellSchema {
  /** 组件实例 ID（运行时按列稳定路径补齐，保存时可空） */
  id?: string;
  /** 设计器组件类型（如 elText / tag / x-custom） */
  type: string;
  /** 组件值绑定字段（留空回退所在列的字段） */
  field?: string;
  /** 组件属性 */
  props?: Record<string, any>;
  /** 隐藏（schema 级，与组件属性 hidden 区分） */
  hidden?: boolean;
}

/* 业务列表列配置（列可选内置字段或模型字段，并可自定义渲染函数或绑定设计器组件） */
declare interface BizColumnConfig {
  /** 列标题（留空回退字段名） */
  label?: string;
  /** 字段 key：内置字段（id/create_time/createByName/update_time/updateByName）或模型字段名 */
  field: string;
  /** 列宽（像素，留空自适应） */
  width?: number | string;
  /**
   * 自定义渲染函数源码，签名 (h, row, resolveComponent, renderSchema)，返回 VNode；
   * renderSchema(schema, options?) 可渲染设计器组件（默认注入当前行，options.modelValue 覆盖）。
   * 与 cell 同时配置时优先使用渲染函数
   */
  render?: string;
  /** 单元格展示组件（未配置 render 时生效；值取所在列字段） */
  cell?: BizColumnCellSchema;
}

/* 业务列表查询字段配置（配置后接管查询参数栏，替代按显示列推导） */
declare interface BizSearchFieldConfig {
  /** 字段 key：内置字段/模型字段/流程伪字段（flowState/flowCurrentNodeNames） */
  field: string;
  /** 查询项标签（留空回退字段名） */
  label?: string;
  /** 查询控件类型（留空按字段类型自动推导，与 ProTable SearchType 一致；扩展控件 user/dept/role/post/ip） */
  el?: string;
  /** 查询算子（留空按控件类型推导：输入框→like、下拉/数字→eq、区间值→between、人员类→in/fset/jset） */
  op?: BizDataFilterOp;
  /** 下拉选项（逗号分隔，label=value；流程状态/布尔字段自动提供，无需填写） */
  options?: string;
  /** 下拉选项来源：static=手写（默认）/ dict=数据字典 / distinct=库内去重值 */
  optionsMode?: "static" | "dict" | "distinct";
  /** 字段类型快照（默认生成时记录；缺省时渲染端按模型字段回查） */
  fieldType?: string;
  /** 数据字典ID快照（CODE 字段；缺省时渲染端按模型字段回查） */
  dictId?: string;
}

/* 发起表单（业务入口的新增/编辑表单来源） */
declare interface BizStartForm {
  /** 表单来源：view=工作流节点视图 / auto=按模型字段自动生成 */
  source: "view" | "auto";
  /** 视图编码（source=view） */
  code?: string;
  /** 视图版本号（source=view，空表示最新版本） */
  version?: number;
  /** 视图ID（source=view 且历史节点属性只存了视图ID字符串时返回） */
  viewId?: string;
  /** 主表模型ID（选业务后由此确定数据模型，业务列表无需单独绑定模型） */
  modelId?: string;
  /** 模型存储类型：LOCAL=平台库（缺省）/ EXTERNAL=外部只读模型（仅只读展示，不支持新增） */
  storageType?: BizStorageType;
  /** 合并后的视图结构（source=view） */
  schema?: import("@/components/designer/types").PageSchema;
  /** 主表模型字段（始终返回：auto 来源用于生成表单，view 来源供列表列/搜索渲染） */
  fields?: BizDataModelField[];
  /** 子表模型key列表（子表物理表名；动态行等子表组件的数据按此key随主表数据提交） */
  subModelKeys?: string[];
  /**
   * 引用属性字段（OBJECT other_module 引用模型的非 OBJECT 非 hidden 字段的合成键条目，
   * fieldKey 形如 处理字段$姓名字段）：仅供列表列配置展示，不参与提交白名单（合成键是运行态回填的只读值）
   */
  refAttrFields?: BizDataModelField[];
  /** 业务是否启用（false=已停用，列表据此置灰新增入口） */
  businessEnable?: boolean;
  /** 业务名称（新增页标题变量 {businessName} 的取值；业务不存在时缺省） */
  businessName?: string;
  /**
   * 发起人字段权限（来自流程开始节点配置）：基础模式 + 字段级规则（可带生效条件）。
   * 为空表示未启用，保持历史「发起人全部字段可编辑」行为。
   */
  fieldPerm?: import("@/components/ConditionGroupEditor/types").FieldPermConfig;
  /** 当前登录用户命中的角色编码（字段权限规则中角色条件的求值依据；空表示无角色） */
  fieldPermRoleCodes?: string[];
  /** 角色编码→名称映射（仅供字段权限说明展示） */
  fieldPermRoleNames?: Record<string, string>;
  /** 现有数据行（流程编辑场景携带数据ID时返回，形态同详情：物理列名→值 + 子表行 + 引用属性回填） */
  data?: Record<string, any>;
  /** 数据行乐观锁版本号（流程编辑场景随 data 返回，提交时原样带回作 CAS 基线；模型无版本列时为空） */
  dataVersion?: string;
}
