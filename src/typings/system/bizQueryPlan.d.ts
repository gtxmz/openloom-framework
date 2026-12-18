/** ==================== 业务查询方案类型定义 ==================== */
/** 注意：均为全局类型声明（declare），与后端 domain/bizQuery 的 BizQueryPlanDTO/BizQueryParamDef 保持字段一致。 */

/** 读场景：列表分页 / 按唯一标识批量取数 / 选择器（下拉） / 聚合统计 / 导出（不分页） */
declare type BizQueryPlanScene = "LIST" | "BY_IDS" | "LOOKUP" | "AGGREGATE" | "EXPORT";

/** 查询方式：模型直查 / 查询脚本 / 钩子加工 */
declare type BizQueryPlanMode = "MODEL" | "SCRIPT" | "HOOK";

/** 分页策略：服务端分页（脚本自行处理分页与总数） / 内存分页（平台取数后切页） */
declare type BizQueryPlanPagingMode = "SERVER" | "MEMORY";

/** 选择器选项数据格式：平面（单选/多选/穿梭框） / 层级（级联/树形） */
declare type BizQueryOptionFormat = "FLAT" | "TREE";

/** 选择器选项加载方式：关键字分页 / 一次全量 / 按父节点逐级 */
declare type BizQueryOptionLoadMode = "PAGED" | "FULL" | "LAZY";

/** 能力声明键：过滤 / 排序 / 精确总数 / 导出 / 关键字搜索 */
declare type BizQueryCapability = "filter" | "sort" | "exactTotal" | "export" | "keyword";

/** 总数语义：精确 / 估算 / 未知（脚本方案自行分页时无法给出精确总数，缺省按精确处理） */
declare type BizQueryTotalMode = "EXACT" | "ESTIMATED" | "UNKNOWN";

/** 查询参数值类型：字符串 / 数字 / 日期 / 日期时间 / 布尔 / 数据字典 */
declare type BizQueryParamType = "STRING" | "NUMBER" | "DATE" | "DATETIME" | "BOOLEAN" | "DICT";

/** 导出列单元格类型：文本 / 内嵌图片 / 文件名+链接 */
declare type BizExportCellType = "TEXT" | "IMAGE" | "FILE";

/** 查询参数定义：声明查询脚本可接收的入参及前端输入形态 */
declare interface BizQueryParamDef {
  /** 参数名（脚本中按此键读取，同一方案内不可重复） */
  name: string;
  /** 展示标签 */
  label?: string;
  /** 值类型 */
  type?: BizQueryParamType;
  /** 是否必填 */
  required?: boolean;
  /** 默认值（字符串形式） */
  defaultValue?: string;
  /** 字典编码（type=DICT 时使用） */
  dictCode?: string;
}

/** 查询方案列表行（分页/清单接口返回，不含 JSON 配置列） */
declare interface BizQueryPlanListDTO {
  id: string;
  /** 数据模型ID */
  modelId: string;
  /** 读场景 */
  scene: BizQueryPlanScene;
  /** 方案名称（同模型同场景唯一） */
  name: string;
  /** 查询方式 */
  mode: BizQueryPlanMode;
  /** 绑定的查询脚本ID（脚本方式才有值） */
  scriptId?: string;
  /** 查询前钩子脚本ID（钩子方式才有值） */
  beforeHookId?: string;
  /** 查询后钩子脚本ID（钩子方式才有值） */
  afterHookId?: string;
  /** 分页策略 */
  pagingMode: BizQueryPlanPagingMode;
  /** 内存分页最大行数 */
  maxRows?: number;
  /** 选项数据格式（仅 LOOKUP；缺省按 FLAT） */
  optionFormat?: BizQueryOptionFormat;
  /** 选项加载方式（仅 LOOKUP；缺省按 PAGED） */
  optionLoadMode?: BizQueryOptionLoadMode;
  /** 排序号 */
  sort: number;
  /** 是否启用 */
  enabled: boolean;
  /** 创建时间 */
  createTime?: string;
  /** 修改时间 */
  updateTime?: string;
}

/** 查询方案详情（新增/编辑提交用，新增时 id 为空） */
declare interface BizQueryPlanDTO {
  id?: string;
  /** 数据模型ID */
  modelId: string;
  /** 读场景 */
  scene: BizQueryPlanScene;
  /** 方案名称（同模型同场景唯一） */
  name: string;
  /** 查询方式 */
  mode: BizQueryPlanMode;
  /** 绑定的查询脚本ID（脚本方式必填） */
  scriptId?: string;
  /** 查询前钩子脚本ID */
  beforeHookId?: string;
  /** 查询后钩子脚本ID */
  afterHookId?: string;
  /** 分页策略（钩子方式不需要分页，可为空） */
  pagingMode?: BizQueryPlanPagingMode;
  /** 内存分页最大行数（MEMORY 时生效，默认 1000，上限 10000） */
  maxRows?: number;
  /** 导出列（仅 EXPORT 场景；导出方案配置，导出时可在弹窗中临时改选，空=全部可导出字段） */
  exportColumns?: string[];
  /** 导出列展示类型（仅 EXPORT 场景；字段键 → IMAGE/FILE，未标记或 TEXT 表示普通文本） */
  exportCellTypes?: Record<string, BizExportCellType>;
  /** 导出行数上限（仅 EXPORT 场景；空=平台默认上限） */
  exportMaxRows?: number;
  /** 选项数据格式（仅 LOOKUP；新增/编辑时必传，缺省按 FLAT） */
  optionFormat?: BizQueryOptionFormat;
  /** 选项加载方式（仅 LOOKUP；新增/编辑时必传，缺省按 PAGED） */
  optionLoadMode?: BizQueryOptionLoadMode;
  /** 选项值字段（仅 LOOKUP + MODEL；空表示用主键） */
  optionValueField?: string;
  /** 选项父级字段（仅 LOOKUP + MODEL + TREE；必填） */
  optionParentField?: string;
  /** 选择器显示字段（仅 LOOKUP + MODEL 方式，模型的字段键） */
  labelField?: string;
  /** 选择器关键字搜索字段（仅 LOOKUP + MODEL 方式，模型的字段键清单） */
  keywordFields?: string[];
  /** 能力声明 */
  capabilities: BizQueryCapability[];
  /** 查询参数定义 */
  params: BizQueryParamDef[];
  /** 查询脚本可跨模型访问的模型编码清单 */
  allowedModels: string[];
  /** 排序号 */
  sort: number;
  /** 是否启用 */
  enabled: boolean;
}

/**
 * 运行态列表方案视图（业务列表组件运行态读取）。
 * 只含能力声明与查询参数定义，不含方案的设计端配置（取数方式、脚本/钩子绑定、导出列等）。
 */
declare interface BizQueryPlanRuntimeView {
  id?: string;
  /** 能力声明 */
  capabilities: BizQueryCapability[];
  /** 查询参数定义 */
  params: BizQueryParamDef[];
}

/** 按标识批量取数解析状态（引用字段属性展示「正常 / 不可用」用） */
declare interface BizQueryByIdsStatus {
  /** 是否可用（不可用时引用方字段保存被拒绝） */
  available: boolean;
  /** 命中的按标识方案ID（未配置时为空） */
  planId?: string;
  /** 方案名称 */
  planName?: string;
  /** 取数方式 */
  mode?: BizQueryPlanMode;
  /** 状态说明 */
  reason?: string;
}

/** 查询方案分页查询参数（getPageList） */declare interface ReqBizQueryPlanParams extends ReqPage {
  /** 数据模型ID */
  modelId?: string;
  /** 读场景 */
  scene?: BizQueryPlanScene;
  /** 查询方式 */
  mode?: BizQueryPlanMode;
  /** 绑定的查询脚本ID */
  scriptId?: string;
  /** 是否启用 */
  enabled?: boolean;
}

/**
 * 运行态导出方案摘要（业务列表导出设置弹窗的候选与默认值来源）。
 * 只含导出所需字段，业务页无需查询方案管理权限。
 */
declare interface BizExportPlanOption {
  /** 方案ID */
  id: string;
  /** 方案名称（同模型同场景唯一） */
  name: string;
  /** 取数方式（MODEL=模型直查 / HOOK=钩子加工 / SCRIPT=查询脚本） */
  mode: BizQueryPlanMode;
  /** 是否启用（停用方案仍返回，由弹窗标注；导出请求会被后端拒绝） */
  enabled: boolean;
  /** 默认导出列（为空表示导出全部可导出字段） */
  exportColumns?: string[];
  /** 导出列展示类型（字段键 → IMAGE/FILE，空或 TEXT 表示普通文本） */
  exportCellTypes?: Record<string, BizExportCellType>;
  /** 方案导出行数上限（为空表示只受平台上限约束） */
  exportMaxRows?: number;
}

/** 运行态导出方案选项集（平台上限 + 命中方案摘要） */
declare interface BizExportPlanOptions {
  /** 平台导出行数硬上限（系统配置缺失时为平台默认值） */
  maxRows: number;
  /** 命中请求的导出方案摘要（保持请求中的方案顺序，失效方案不返回） */
  plans: BizExportPlanOption[];
}
