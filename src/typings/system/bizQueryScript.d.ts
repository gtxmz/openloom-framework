/** ==================== 业务查询脚本类型定义 ==================== */
/** 注意：均为全局类型声明（declare），与后端 /bizQueryScript 接口契约保持字段一致。 */

/** 脚本类型：分页查询 / 导出 / 按标识批量 / 选择器 / 聚合 / 查询前钩子 / 查询后钩子 / 计算 */
declare type BizQueryScriptScene =
  | "QUERY_PAGE"
  | "EXPORT"
  | "QUERY_BY_IDS"
  | "LOOKUP"
  | "AGGREGATE"
  | "HOOK_BEFORE"
  | "HOOK_AFTER"
  | "CALC";

/** 脚本状态：草稿（有未发布内容） / 已发布 / 已停用 */
declare type BizQueryScriptStatus = "DRAFT" | "PUBLISHED" | "DISABLED";

/** 能力声明键：过滤 / 排序 / 精确总数 / 导出 / 关键字搜索 */
declare type BizQueryScriptCap = "filter" | "sort" | "exactTotal" | "export" | "keyword";

/** 查询脚本（新增/编辑提交用，新增时 id 为空） */
declare interface QueryScript {
  id?: string;
  /** 所属业务ID（设计页上下文带入，创建后不可改选） */
  businessId?: string;
  /** 脚本类型（创建后不可修改） */
  scene: BizQueryScriptScene;
  /** 脚本名称 */
  name: string;
  /** 说明 */
  description?: string;
  /** 脚本内容（liquor Java 片段，run() 为入口） */
  content: string;
  /** 执行超时（秒），留空按场景默认 */
  timeout?: number;
  /** 可跨模型访问的模型编码清单 */
  resources: string[];
  /** 声明的返回列（用于列对照校验） */
  declaredColumns: string[];
  /** 能力声明 */
  declaredCaps: BizQueryScriptCap[];
  /** 当前版本号（0/空=从未发布） */
  currentVersion?: number;
  /** 脚本状态 */
  status?: BizQueryScriptStatus;
  /** 修改时间 */
  updateTime?: string;
  /** 修改人 */
  updateBy?: string;
}

/** 后端返回的查询脚本（id 必填） */
declare type QueryScriptVO = QueryScript & Required<Pick<QueryScript, "id">>;

/** 查询脚本分页查询参数（/page） */
declare interface ReqQueryScriptParams extends ReqPage {
  /** 所属业务ID（只列本业务的脚本） */
  businessId?: string;
  /** 脚本类型 */
  scene?: BizQueryScriptScene;
  /** 名称关键字 */
  keyword?: string;
  /** 脚本状态 */
  status?: BizQueryScriptStatus;
}

/** 查询脚本版本行（/pageVersions） */
declare interface QueryScriptVersion {
  /** 版本记录ID */
  id: string;
  /** 版本号 */
  version: number;
  /** 编译状态（后端枚举名） */
  compileStatus?: string;
  /** 编译信息/错误详情 */
  compileMsg?: string;
  /** 发布时间 */
  publishTime?: string;
  /** 发布人ID */
  publishBy?: string;
  /** 发布人姓名 */
  publishByName?: string;
  /** 该版本的脚本内容（只读预览用） */
  content: string;
}

/** 试运行请求（/debug）：scriptId 与 content 至少一个，content 优先用于验证未保存内容 */
declare interface QueryScriptDebugQuery {
  scriptId?: string;
  content?: string;
  scene?: BizQueryScriptScene;
  /** 数据模型ID（必填） */
  modelId: string;
  /** 编辑器当前声明返回列（不传=按脚本ID对应记录） */
  declaredColumns?: string[];
  /** 编辑器当前能力声明（不传=按脚本ID对应记录） */
  declaredCaps?: BizQueryScriptCap[];
  /** 编辑器当前可跨模型访问的模型编码（不传=按脚本ID对应记录） */
  resources?: string[];
  /** 查询参数 */
  params?: Record<string, any>;
  pageNum?: number;
  pageSize?: number;
}

/** 试运行结果（/debug） */
declare interface QueryScriptDebugResult {
  /** 返回行数据 */
  rows: Record<string, any>[];
  /** 总行数 */
  total: number;
  /** 总数统计方式（后端返回的枚举名） */
  totalMode?: string;
  /** 告警（含列对照告警） */
  warnings: string[];
  /** 聚合场景的聚合结果 */
  aggregate?: any;
  /** 耗时（毫秒） */
  costMs: number;
  /** 实际执行的脚本版本 */
  scriptVersion?: number;
}
