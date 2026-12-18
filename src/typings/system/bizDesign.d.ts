/** ==================== 业务设计功能类型定义 ==================== */
/** 注意：以下均为全局类型声明（declare），字段为初始定义，后续可手动调整。 */

/** 数据模型类型：主表 / 子表 */
declare type BizModelType = "main" | "sub";

/** 表类型（可多选）：基础实体 / 资源 / 版本 / 树型 */
declare type BizTableType = "BASE_ENTITY" | "RESOURCE" | "VERSION" | "TREE";

/** 数据模型数据来源：物理表（默认）/ 数据库视图（模型只读，由「生成/更新视图」按权威 SELECT 维护物理对象） */
declare type BizModelSourceType = "table" | "dbView";

/** 模型存储类型：LOCAL=平台库（本地建表，默认）/ EXTERNAL=外部只读数据源（不建表、不可写） */
declare type BizStorageType = "LOCAL" | "EXTERNAL";

/** 外部只读模型的源对象类型：TABLE=表 / VIEW=视图 */
declare type BizExtObjectType = "TABLE" | "VIEW";

/**
 * 外部只读模型的数据源配置（sys_biz_ext_source，与模型一对一）。
 * 外部模型不建表、不参与表同步，读走动态数据源连接池；写入与绑定可编辑工作流由后端拦截。
 */
declare interface BizExtSource {
  id?: string;
  /** 所属数据模型ID（唯一） */
  modelId: string;
  /** 动态数据源ID（sys_dynamic_datasource） */
  datasourceId: string;
  /** 源对象类型：表 / 视图 */
  objectType: BizExtObjectType;
  /** 源对象名（外部数据库中的表名或视图名） */
  objectName: string;
  /** 取数附加参数（JSON 文本，后端解析；前端暂不编辑） */
  paramJson?: string;
  /** 租户隔离列（选填）：填写后平台按当前租户过滤该列 */
  tenantColumn?: string;
  /** 是否只读（外部模型恒只读，后端强制） */
  readOnly?: boolean;
}

/** 视图定义方式：config=配置生成（后端由 viewConfig 生成 SELECT）/ sql=手写 SQL（托底，viewConfig 已作废不可回填） */
declare type BizViewDefineMode = "config" | "sql";

/** 视图输出列定义（同步时转换为字段行，label/description 作为新增字段行的名称与描述） */
declare interface ViewConfigColumn {
  /** 输出列名（字母开头，仅字母/数字/下划线，全部输出列必须含 id 且忽略大小写不重复） */
  name: string;
  /** 显示名（新增字段行的名称） */
  label?: string;
  /** 字段类型（与 BizDataModelField.type 同枚举） */
  type: BizDataModelField["type"];
  /** 长度/精度 */
  length?: number;
  /** 小数位（type=DECIMAL 时使用） */
  scale?: number;
  /** 描述（新增字段行的描述） */
  description?: string;
}

/** 视图列来源：column=源表列 / const=常量 / null=空（union 分支按输出列类型补 CAST(NULL AS type)） */
declare interface ViewColumnSource {
  kind: "column" | "const" | "null";
  /** kind=column：源表列名 */
  column?: string;
  /** kind=const：常量值（按输出列类型转方言字面量） */
  value?: string | number | boolean;
}

/**
 * 视图分支：一个源表 + 该分支的过滤条件与逐列映射，分支间 UNION ALL。
 * 与后端 domain/bizDesign 的 ViewConfig/ViewBranch/ViewColumnSource/ViewFilterGroup/ViewFilterItem 孪生，
 * 过滤条件结构与 ConditionGroupEditor 的 ConditionGroup/ConditionItem 逐字一致，两端不得单端改名
 */
declare interface ViewConfigBranch {
  /** 源表物理表名 */
  table: string;
  /** 分支过滤条件（作用于源表列，与 ConditionGroupEditor 的 ConditionGroup 同构） */
  filter?: import("@/components/ConditionGroupEditor/types").ConditionGroup;
  /** 输出列名 → 列来源；未覆盖的输出列视为 null（空值） */
  mapping: Record<string, ViewColumnSource>;
}

/** 数据库视图配置定义（配置态的权威描述，保存时由后端生成 SELECT 写入 viewSql） */
declare interface ViewConfig {
  columns: ViewConfigColumn[];
  branches: ViewConfigBranch[];
}

/** 物理表列清单行（视图配置的分支列映射与过滤条件的源列选择来源） */
declare interface ViewSourceColumn {
  /** 物理列名 */
  column: string;
  /** 展示名（列注释，无注释时取列名） */
  label?: string;
  /** 平台业务类型（与 BizDataModelField.type 同词汇）；类型无法映射时为空 */
  type?: BizDataModelField["type"];
  /** 长度/精度 */
  length?: number;
  /** 小数位 */
  scale?: number;
}

/** 主表 → 子表 关联关系：一对一 / 一对多 */
declare type BizModelRelation = "ONE_TO_ONE" | "ONE_TO_MANY";

/** 数据模型（一个业务可拥有多个数据模型，最多一个主表；子表需关联主表） */
declare interface BizDataModel {
  id: string;
  /** 所属业务ID */
  businessId: string;
  /** 模型名称 */
  name: string;
  /** 模型编码 */
  code: string;
  /** 模型类型：主表 / 子表 */
  modelType: BizModelType;
  /** 关联的主表模型ID（子表必填） */
  mainModelId?: string;
  /** 关联关系（主表 → 子表）：一对一 / 一对多（子表必填） */
  relation?: BizModelRelation;
  /** 表类型（多选，新建模型时根据所选项自动生成默认字段） */
  tableTypes?: BizTableType[];
  /** 索引配置（由索引配置对话框单独维护，保存后需点「同步到数据库」才落到物理表） */
  indexes?: ModelIndex[];
  /** 是否导入自系统平台表（sys_ 前缀）：表结构只读，字段配置仅可「从表结构刷新」，禁止反向同步 */
  sysTable?: boolean;
  /** 数据来源：table=物理表（缺省）/ dbView=数据库视图（模型只读） */
  sourceType?: BizModelSourceType;
  /** 存储类型：LOCAL=平台库（缺省，本地建表）/ EXTERNAL=外部只读数据源（不建表、不可写） */
  storageType?: BizStorageType;
  /** 外部只读数据源配置（storageType=EXTERNAL 时随模型返回；也可经 bizExtSourceApi().get 单独读取） */
  extSource?: BizExtSource;
  /** 视图配置定义（配置态权威描述）；为空=手写态（viewConfig 不可回填） */
  viewConfig?: ViewConfig;
  /** 权威 SELECT（配置态由后端保存时生成写入，手写态由配置者直接编辑；「生成/更新视图」按它执行） */
  viewSql?: string;
  /** 上次同步生效的 SELECT（后端维护；与 viewSql 文本比对即可判定是否需要重新同步） */
  viewSyncedSql?: string;
  /** 租户/公司隔离的业务下：comp_id 为空的行视为平台共享行，对所有租户可见 */
  sharedRowVisible?: boolean;
  /** 描述 */
  description?: string;
}

/** 数据模型总览列表行（跨业务查询的轻量投影，不含视图配置长文本字段） */
declare interface BizDataModelListItem {
  id: string;
  /** 所属业务ID */
  businessId: string;
  /** 模型名称 */
  name: string;
  /** 数据库表名 */
  code: string;
  /** 模型类型：主表 / 子表 */
  modelType: BizModelType;
  /** 数据来源：table=物理表（缺省）/ dbView=数据库视图 */
  sourceType?: BizModelSourceType;
  /** 存储类型：LOCAL=平台库（缺省）/ EXTERNAL=外部只读数据源 */
  storageType?: BizStorageType;
  /** 是否导入自系统平台表（sys_ 前缀） */
  sysTable?: boolean;
}

/** 数据模型字段 */
declare interface BizDataModelField {
  id: string;
  /** 所属模型ID */
  modelId: string;
  /** 字段名称 */
  name: string;
  /** 字段标识 */
  fieldKey: string;
  /** 字段类型（与 WorkflowEditor/types.ts DataModel.type 一致） */
  type: import("@/components/WorkflowEditor/types").DataModel["type"];
  /** 长度（TEXT=最大长度 / DECIMAL=总长度，整数部分+小数部分的位数） */
  length?: number;
  /** 小数位数（type=DECIMAL 时使用，不能超过 length） */
  scale?: number;
  /** 是否必填 */
  required: boolean;
  /** 排序号 */
  sort?: number;
  /** 默认值 */
  defaultValue?: string;
  /** 描述 */
  description?: string;
  /** 数据字典ID（字段类型为 CODE 时使用） */
  dictId?: string;
  /** 数据模型来源：main=当前业务主表 / other_module=其他模块（字段类型为 OBJECT 时使用） */
  objectSource?: "main" | "other_module";
  /** 引用的模块ID（OBJECT 类型，objectSource 为 other_module 时） */
  refModuleId?: string;
  /** 引用的业务ID（OBJECT 类型，objectSource 为 other_module 时） */
  refBusinessId?: string;
  /** 引用的数据模型ID（OBJECT 类型，objectSource 为 other_module 时存所选主表模型ID） */
  refModelId?: string;
  /** 是否系统内置字段（不可删除；除名称/必填/默认值/排序/描述/隐藏外的属性不可修改） */
  builtIn?: boolean;
  /** 是否派生字段（值由前端联动脚本算出，如金额=数量×单价）：流程字段权限的越权校验豁免此类字段 */
  derived?: boolean;
  /** 是否隐藏：仅视图设计器/工作流编辑器/自动表单等设计态配置界面不再展示，已有引用与运行态历史数据不受影响 */
  hidden?: boolean;
  /** 加密方式：NONE=不加密 / AES=仅加密读写（不支持任何搜索条件与排序）/ TOKEN=支持等值与任意长度包含搜索（不支持排序与范围查询）；切换方式不处理存量数据（需人工处理） */
  encryptType?: "NONE" | "AES" | "TOKEN";
  /** 平台加密列运行期标记（仅响应、不落库、提交时忽略）：字段命中平台实体自带加密列（如 sys_user.totp_secret）时为该列的平台读写口径，仅支持同源加密或不加密 */
  platformEncryptType?: "AES" | "TOKEN";
  /** 是否启用字段计算（启用后值由服务端写入路径算出，恒只读，人工提交值会被重算结果覆盖） */
  calcEnabled?: boolean;
  /** 计算方式：FORMULA=公式 / LOOKUP=关联取值 / EXTERNAL=外部接口 / SCRIPT=计算脚本 */
  calcType?: BizCalcType;
  /** 计算存储：MATERIALIZED=落库物化（可筛选/排序/导出）/ READ_TIME=读时计算（仅展示，不落库） */
  calcStorage?: BizCalcStorage;
  /** 计算配置（JSON 文本，结构见 BizCalcConfig；按 calcType 只读取对应分支） */
  calcConfig?: string;
  /** 外部列名（外部只读模型必填）：字段在外部表/视图中的列名，本地模型为空 */
  extColumn?: string;
}

/** 模型索引配置（同表内索引名唯一，列顺序即索引列顺序） */
declare interface ModelIndex {
  /** 索引名（字母开头，仅字母/数字/下划线，最长63个字符） */
  name: string;
  /** 是否唯一索引 */
  unique?: boolean;
  /** 索引列（物理列名有序清单） */
  columns: string[];
  /** 用途说明（写入数据库索引注释，建索引时随 DDL 生成） */
  description?: string;
}

/** 模型物理列（索引配置对话框的列选择来源） */
declare interface ModelColumn {
  /** 物理列名 */
  column: string;
  /** 展示名称（内置列取注释，模型字段取字段名称） */
  label: string;
  /** 是否可建索引（按当前数据库方言判定） */
  indexable?: boolean;
  /** 不可建索引的原因（indexable=false 时给出，与 warning 互斥） */
  reason?: string;
  /** 按保守估算超出方言键长上限的提示（indexable=true 时才可能有值，只提示不拦） */
  warning?: string;
  /** 该列在索引键中占用的字节数估算；缺失表示估不出（大对象列/写死物理类型/方言未识别） */
  indexKeyBytes?: number;
}

/** 当前默认数据源的索引能力（判定依据，只展示不参与判定） */
declare interface DialectIndexCapability {
  /** 方言枚举名（如 MYSQL/ORACLE）；数据库类型无法识别时缺失 */
  dialect?: string;
  /** 方言展示名（如 MySQL/达梦） */
  dialectName?: string;
  /** 是否支持通用二级索引语法（ClickHouse/TDengine 为 false） */
  indexSupported?: boolean;
  /** 是否能读到数据库当前的索引清单（false 时索引比对降级为「无法核对」） */
  metadataQueryable?: boolean;
  /** 单个索引键的字节数上限；缺失表示不做长度判定 */
  maxIndexKeyBytes?: number;
  /** 上限是否在建索引时被数据库强制校验：true=超限必然失败、配置期直接拦；false=只警告不拦 */
  ddlTimeEnforced?: boolean;
  /** 字符串列每字符按多少字节估算（保守取宽字符集最大值，不查库中实际字符集） */
  bytesPerChar?: number;
  /** 能力说明：数值来源、随什么变化、估算口径的偏差方向 */
  note?: string;
}

/** 当前默认数据源的文本字段长度上限（设计器据此限制长度输入并提示换算口径） */
declare interface DialectTextFieldLimit {
  /** 方言枚举名（如 MYSQL/ORACLE）；数据库类型无法识别时缺失 */
  dialect?: string;
  /** 方言展示名（如 MySQL/达梦）；无法识别时为「未识别」 */
  dialectName?: string;
  /** 文本字段可声明的最大长度；缺失表示不限长（类型本身无长度约束）或无法识别 */
  maxLength?: number;
  /** 计量单位：CHAR=字符、BYTE=字节；缺失表示不做长度判定 */
  unit?: "CHAR" | "BYTE";
  /** 上限说明：数值来源、随什么变化 */
  note?: string;
}

/** 「同步到数据库」的执行结果 */
declare interface ModelSyncResult {
  /** 物理表名 */
  tableName: string;
  /** 本次是否新建了物理表 */
  tableCreated: boolean;
  /** 本次新增的列名（表已存在时只补缺失列） */
  addedColumns: string[];
  /** 本次已自动执行扩容的列名（字符串容量扩大：varchar 变长、或声明超方言上限降级长文本；容量扩大可证明无损，同步时直接执行） */
  expandedColumns?: string[];
  /** 本次已自动收紧为 NOT NULL 的列名（模型必填、数据库可空；存在空值的列已跳过） */
  notNullColumns?: string[];
  /** 列改型 SQL（缩减/类型变更或自动执行失败的列，已核对过；改型可能锁表/丢数据，须人工确认数据可迁移） */
  columnSqls?: string[];
  /** 列类型比对结论（类型不一致、无法自动比对的列） */
  columnMessages?: string[];
  /** 索引待执行 SQL（已与数据库现状核对过，需管理员评估后手工执行） */
  indexSqls: string[];
  /** 未经核对的索引 SQL（读不到数据库索引清单时给出，其中的索引可能早已存在，必须与 indexSqls 分区展示） */
  unverifiedIndexSqls?: string[];
  /** 索引比对结论 */
  indexMessages: string[];
  /** 同步过程提示 */
  messages: string[];
}

/** 模型物理表同步状态（needSync=true 时模型列表与同步按钮显示红点） */
declare interface ModelSyncState {
  modelId: string;
  tableName: string;
  tableExists: boolean;
  /** 是否存在未同步变更：表未建/缺列/孤儿列/列类型差异 */
  needSync: boolean;
}

/** 结构差异分组标识（前端按此把差异项分成三组展示） */
type ModelDiffCategory = "TABLE" | "COLUMN" | "INDEX" | "VIEW";

/** 结构差异类别（后端 ModelDiffKind 枚举名） */
type ModelDiffKind =
  | "TABLE_MISSING"
  | "MISSING_COLUMN"
  | "ORPHAN_COLUMN"
  | "COLUMN_TYPE_MISMATCH"
  | "COLUMN_UNVERIFIABLE"
  | "METADATA_UNREADABLE"
  | "INDEX_MISSING"
  | "INDEX_MISMATCH"
  | "INDEX_EXTRA"
  | "INDEX_UNVERIFIED"
  | "INDEX_CONFIG_INVALID"
  | "VIEW_MISSING"
  | "VIEW_DEFINITION_DRIFT"
  | "VIEW_COLUMN_MISSING"
  | "VIEW_FIELD_MISSING";

/** 单条结构差异项：模型定义 vs 数据库实际结构（只读，SQL 仅供参考） */
declare interface StructureDiffItem {
  /** 差异类别 */
  kind: ModelDiffKind;
  /** 分组标识，由 kind 推导 */
  category: ModelDiffCategory;
  /** 对象名：列名/索引名/视图名；表不存在时为表名 */
  objectName: string;
  /** 模型定义文本（声明类型、索引定义、视图 SELECT 等），无对应定义时为空 */
  declared?: string | null;
  /** 数据库实际文本（实际类型、实际索引定义、上次生效的视图 SELECT 等），数据库中不存在时为空 */
  actual?: string | null;
  /** 差异说明（与「同步到数据库」结果弹窗同文案） */
  messages: string[];
  /** 已核对的待执行 SQL（需管理员评估后手工执行） */
  sqls: string[];
  /** 未经核对的待执行 SQL（读不到数据库现状时给出，执行前必须确认对象是否已存在） */
  unverifiedSqls: string[];
  /** 建议执行 SQL（如库中多出的索引删除语句，只提示不进待执行清单） */
  suggestedSql?: string | null;
  /** 是否计入「需要同步」红点判定（索引差异目前不计入） */
  affectsNeedSync: boolean;
  /** 处理建议 */
  hint?: string | null;
}

/** 模型定义与数据库实际结构的差异（只读展示，不执行任何变更） */
declare interface ModelStructureDiff {
  modelId: string;
  /** 模型名称 */
  modelName: string;
  /** 物理表名或视图名 */
  tableName: string;
  /** 模型来源类型：table=物理表，dbView=数据库视图 */
  sourceType: string;
  /** 是否适用结构差异检查（外部只读模型不适用） */
  applicable: boolean;
  /** 不适用原因（applicable=false 时给出） */
  inapplicableReason?: string | null;
  /** 物理对象是否存在（表或视图） */
  tableExists: boolean;
  /** 是否需要同步（与模型列表红点同源判定） */
  needSync: boolean;
  /** 是否为只读模型（系统平台表：只能通过「从表结构刷新」对齐字段配置） */
  readonlyModel: boolean;
  /** 修复指引 */
  actionHint?: string | null;
  /** 差异项清单（列/索引/视图/表） */
  items: StructureDiffItem[];
  /** 整体说明（如列类型元数据读取降级的提示） */
  messages: string[];
}

/** 可导入的物理表清单行（从已有数据库表导入数据模型） */
declare interface ImportTableItem {
  /** 物理表名 */
  tableName: string;
  /** 表注释 */
  tableComment?: string;
  /** 是否已被数据模型绑定 */
  bound?: boolean;
  /** 绑定的模型名称（bound=true 时有值） */
  boundModelName?: string;
}

/** 从已有数据库表导入数据模型请求（仅登记元数据，导入后需「同步到数据库」补齐平台必需列） */
declare interface DataModelImportPayload {
  businessId: string;
  /** 物理表名 */
  tableName: string;
  /** 模型名称 */
  modelName: string;
  /** 模型类型 */
  modelType: BizModelType;
  /** 关联的主表模型ID（子表未指定时后端默认取业务主表） */
  mainModelId?: string;
  /** 关联关系（子表必填） */
  relation?: BizModelRelation;
  description?: string;
}

/** 数据模型（或其字段）被视图或工作流引用的查询结果 */
declare interface ModelRefView {
  /**
   * 引用来源：view 视图 / workflow 工作流 / calc 字段计算
   * 后端已全量下发，此处仍设为可选是为兼容尚未升级的后端（缺失时按 view 处理）
   */
  refKind?: "view" | "workflow" | "calc";
  moduleId?: string;
  /** 模块全路径名称（上级/下级） */
  moduleName?: string;
  businessId?: string;
  businessName?: string;
  /** 视图ID；工作流行上承载的是流程ID */
  viewId: string;
  /** 视图名称；工作流行上承载的是流程名称 */
  viewName: string;
  /** 视图编码（工作流行上为空） */
  viewCode?: string;
  /** 视图类型：base_pc/base_mobile/base_all 基础视图，pc/mobile/all 普通视图（工作流行上为空） */
  viewType?: BizViewType;
  /** 视图是否启用（停用的视图仍会列出，重新启用后同样受影响；工作流行上是流程启用状态） */
  viewEnable?: boolean;
  /**
   * 引用方式。视图：组件直接绑定 / 对象字段引用 / 同业务视图 / 字段ID精确绑定 / 字段名匹配；
   * 工作流：流程节点绑定字段 / 流程字段权限引用 / 流程表单字段引用 / 流程子流程参数映射 / 流程条件表达式（文本匹配）；
   * 字段计算：关联取值-引用模型 / 关联取值-本模型匹配字段 / 关联取值-引用匹配字段 / 关联取值-取值字段
   */
  refType: string;
  /** 命中明细：精确绑定可直接采信，按名字匹配的需人工复核 */
  refDetail?: string;
  /** 命中的历史版本号升序清单（视图行；引用判定覆盖全部历史版本快照） */
  versions?: number[];
  /** 是否命中工作流草稿（仅工作流行；草稿与已发布版本的引用分别列出） */
  draftHit?: boolean;
  /** 字段计算行：引用方模型ID（其余来源行为空） */
  sourceModelId?: string;
  /** 字段计算行：引用方模型名称 */
  sourceModelName?: string;
  /** 字段计算行：引用方模型编码 */
  sourceModelCode?: string;
  /** 字段计算行：引用方字段标识 */
  sourceFieldKey?: string;
  /** 字段计算行：引用方字段名称 */
  sourceFieldName?: string;
}

/**
 * 视图类型：base_* 为基础视图，pc/mobile/all 为普通视图
 * 去掉 base_ 前缀即为对应的设计器 platform（pc/mobile/all）；编辑时不可修改
 */
declare type BizViewType = "base_pc" | "base_mobile" | "base_all" | "pc" | "mobile" | "all";

/** 全量重建视图引用反向表的结果 */
declare interface ViewRefRebuildResult {
  /** 扫描到的视图总数（含重建失败的） */
  viewCount?: number;
  /** 写入的信号行总数 */
  refCount?: number;
  /** 耗时（毫秒） */
  elapsedMs?: number;
  /** 重建失败的视图（单个视图失败不中断整体重建） */
  failed?: string[];
  /**
   * 重建中断且已把反向表清空（半空比空更危险：漏报会让管理员据引用查询误删仍在使用的字段）
   * 为 true 时反向表当前为空，@Init 会在下次重启时自动重建，也可手动点重建
   */
  cleared?: boolean;
  /**
   * 反向表与旧的全量扫描口径的结论差异（仅 compare=true 时返回）
   * 为空即两者等价；非空说明反向表漏报或多报，漏报的后果是管理员据引用查询误删仍在使用的字段
   */
  diffs?: string[];
}

/** 视图信息（schema 为设计器 PageSchema 的 JSON 字符串） */
declare interface BizView {
  id: string;
  /** 所属业务ID */
  businessId: string;
  /** 视图名称 */
  name: string;
  /** 视图编码 */
  code: string;
  /** 视图类型 */
  type: BizViewType;
  /** 普通视图关联的基础视图ID（基础视图本身此字段为空） */
  baseViewId?: string;
  /** 设计器 Schema（JSON 字符串）—— 基础视图存完整结构，普通视图可为空（继承基础） */
  schema?: string;
  /** 视图覆盖配置（JSON 字符串，BizViewOverrides 结构）—— 仅普通视图使用，记录相对基础视图的差异 */
  overrides?: string;
  /** 当前生效版本号（新建即 1） */
  version: number;
  /** 最新版本号（展示口径：max(当前生效, 版本表现存最大)） */
  latestVersion?: number;
  /** 版本说明（仅保存为新版本时使用，写入版本行） */
  versionDescription?: string;
  /** 描述 */
  description?: string;
  /** 是否启用 */
  enable: boolean;
}

/** 视图历史版本（视图版本表快照） */
declare interface BizViewVersion {
  id: string;
  /** 所属视图ID */
  viewId: string;
  /** 版本号 */
  version: number;
  /** 该版本 Schema 快照（JSON 字符串，基础视图） */
  schema?: string;
  /** 该版本覆盖配置快照（JSON 字符串，普通视图） */
  overrides?: string;
  /** 版本说明 */
  description?: string;
  /** 创建人ID */
  createBy?: string;
  /** 发布人姓名（后端回填） */
  createByName?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 视图历史版本分页查询参数（getViewVersions） */
declare interface ReqBizViewVersionPageParams extends ReqPage {
  viewId: string;
}

/** 脚本信息（content 为 JAVA 代码） */
declare interface BizScript {
  id: string;
  /** 所属业务ID */
  businessId: string;
  /** 脚本名称 */
  name: string;
  /** 触发事件（固定枚举：beforeSubmit 提交前 / afterSave 保存后 / taskNode 任务节点，需与后端已实现的钩子对应） */
  event: string;
  /** 脚本内容（JAVA） */
  content?: string;
  /** 描述 */
  description?: string;
  /** 是否启用 */
  enable: boolean;
  /** 忽略异常 */
  ignoreException: boolean;
  /** 脚本执行超时（秒），留空按场景默认 */
  timeout?: number;
}

/* 流程标题规则片段类型 */
declare type FlowTitleSegmentType = "text" | "date" | "moduleName" | "businessName" | "submitter";

/* 流程标题规则片段 */
declare interface FlowTitleSegment {
  id: string; // 片段唯一标识（拖拽 item-key）
  type: FlowTitleSegmentType;
  content?: string; // type=text 时的固定文本内容
  format?: string; // type=date 时的日期格式
}

/** 工作流信息（definition 为 WorkflowDefinition 的 JSON 字符串，主表保存草稿内容） */
declare interface BizWorkflow {
  id: string;
  /** 所属业务ID */
  businessId: string;
  /** 流程名称 */
  name: string;
  /** 流程定义（JSON 字符串，保存即草稿） */
  definition?: string;
  /** 当前生效版本号（新建为0，发布后递增） */
  version: number;
  /** 是否已发布过 */
  published?: boolean;
  /** 是否有未发布的草稿修改（列表标记用，仅查询返回） */
  hasDraft?: boolean;
  /** 描述 */
  description?: string;
  /** 是否启用 */
  enable: boolean;
  /** 流程标题规则（片段数组，非必填；为空表示沿用默认拼接） */
  flowTitleRule?: FlowTitleSegment[];
  /** 流程结束时是否给发起人发送站内消息提醒（默认关闭） */
  finishNotifyEnabled?: boolean;
}

/** 工作流历史版本（版本表快照） */
declare interface BizWorkflowVersion {
  id: string;
  /** 所属工作流ID */
  workflowId: string;
  /** 版本号 */
  version: number;
  /** 该版本流程定义快照（JSON 字符串） */
  definition?: string;
  /** 版本来源：RELEASE 全新发布 / RELEASE_EDIT 修改发布或编辑历史版本 / ROLLBACK 回退 */
  source?: string;
  /** 版本说明 */
  description?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 工作流历史版本分页查询参数（getWorkflowVersions） */
declare interface ReqBizWorkflowVersionPageParams extends ReqPage {
  workflowId: string;
}

/** 工作流详情（列表行进入设计器时加载） */
declare interface WorkflowDetail {
  /** 工作流主表信息（草稿内容） */
  workflow: BizWorkflow;
  /** 当前生效版本的定义（未发布为 null） */
  effectiveDefinition?: string | null;
  /** 是否有未发布的草稿修改 */
  hasUnpublishedChanges: boolean;
}

/** 打印模板（template 为 Univer Workbook JSON 字符串） */
declare interface BizPrintTemplate {
  id: string;
  /** 所属业务ID（独立创建时为空） */
  businessId?: string;
  /** 模板名称 */
  name: string;
  /** 模板编码（业务内唯一；独立模板全局唯一） */
  code: string;
  /** 关联的主表数据模型ID（可空，独立模板不绑定模型） */
  modelId?: string;
  /** 模板内容（Univer Workbook JSON） */
  template?: string;
  /** 纸张尺寸：A4 / A5 / B5 / CUSTOM */
  paperSize?: string;
  /** 纸张方向：portrait 纵向 / landscape 横向 */
  orientation?: string;
  /** 页边距配置（JSON 字符串 {top,right,bottom,left}，单位 mm） */
  margins?: string;
  /** 描述 */
  description?: string;
  /** 是否启用 */
  enable: boolean;
  /** 当前生效版本号（新建即 1） */
  version: number;
  /** 最新版本号（展示口径） */
  latestVersion?: number;
  /** 历史最大版本号 */
  maxVersion?: number;
  /** 版本说明（仅保存为新版本时使用，写入版本行） */
  versionDescription?: string;
}

/** 打印模板历史版本（版本表快照） */
declare interface BizPrintTemplateVersion {
  id: string;
  /** 所属打印模板ID */
  templateId: string;
  /** 版本号 */
  version: number;
  /** 该版本模板内容快照（Univer Workbook JSON） */
  template?: string;
  /** 版本说明 */
  description?: string;
  /** 创建人ID */
  createBy?: string;
  /** 发布人姓名（后端回填） */
  createByName?: string;
  /** 创建时间 */
  createTime?: string;
}

/** 打印模板版本分页查询参数（getPrintTemplateVersions） */
declare interface ReqBizPrintTemplateVersionPageParams extends ReqPage {
  templateId: string;
}

/** 打印模板绑定关系类型：VIEW 视图 / NODE 流程节点 / FLOW 流程 / MENU 菜单 */
declare type BizPrintTemplateRefType = "VIEW" | "NODE" | "FLOW" | "MENU";

/** 打印模板绑定关系（模板 ↔ 打印场景） */
declare interface BizPrintTemplateRef {
  id: string;
  /** 模板ID */
  templateId: string;
  /** 绑定类型 */
  refType: BizPrintTemplateRefType;
  /** 绑定目标ID（视图ID/节点ID/流程ID/菜单ID） */
  refId: string;
  /** 触发上下文标识（如按钮 action 名，可空） */
  context?: string;
  /** 是否启用 */
  enable: boolean;
}

/** 打印渲染数据（后端按模板关联模型读取主表行 + 子表明细） */
declare interface BizPrintRenderData {
  templateId: string;
  /** 模板内容（Univer Workbook JSON） */
  template?: string;
  /** 关联的数据模型ID */
  modelId?: string;
  /** 主表行数据（子表以子模型 code 为键嵌入数组） */
  data: Record<string, any>;
  /** 子模型编码列表 */
  subModelCodes: string[];
  /** 纸张尺寸 */
  paperSize?: string;
  /** 纸张方向 */
  orientation?: string;
  /** 页边距配置 */
  margins?: string;
}
