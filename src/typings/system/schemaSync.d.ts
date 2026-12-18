/** 差异对象类别（与后端 EntityDiffItem.Category 枚举名一致） */
declare type SchemaDiffCategory = "TABLE" | "COLUMN" | "INDEX" | "PRIMARY_KEY" | "TABLE_COMMENT";

/** 差异类型（与后端 EntityDiffItem.Kind 枚举名一致） */
declare type SchemaDiffKind =
  | "MISSING"
  | "ORPHAN"
  | "TYPE_MISMATCH"
  | "NULLABLE_MISMATCH"
  | "MISMATCH"
  | "EXTRA"
  | "UNVERIFIABLE";

/** 单条结构差异项 */
declare interface SchemaDiffItem {
  /** 结构指纹：前端勾选后回传，后端重扫后按 key 匹配再取 SQL 执行 */
  key: string;
  category: SchemaDiffCategory;
  kind: SchemaDiffKind;
  /** 列名 / 索引名 / 主键列清单 / 表名 */
  objectName: string;
  /** 实体声明值 */
  declared?: string | null;
  /** 数据库实际值 */
  actual?: string | null;
  /** 差异说明 */
  messages: string[];
  /** 已核对的待执行 SQL（为空即不可执行） */
  sqls: string[];
  /** 未经核对的 SQL（读不到库现状时给出，不可执行） */
  unverifiedSqls: string[];
  /** 是否破坏性变更（删列 / 删索引 / 索引重建） */
  destructive: boolean;
  /** 是否可执行（sqls 非空） */
  executable: boolean;
  /** 执行提示与风险说明 */
  hint?: string | null;
}

/** 单表结构差异 */
declare interface SchemaTableDiff {
  /** 数据源标识（master / log） */
  dsName: string;
  /** 物理表名 */
  table: string;
  /** 实体全类名 */
  entityClass: string;
  /** 实体类简名 */
  entityName: string;
  tableExists: boolean;
  diffCount: number;
  destructiveCount: number;
  /** 降级说明（元数据读不到等） */
  notices: string[];
  items: SchemaDiffItem[];
}

/** 表格展示行：单表差异 + 所属数据源展示名（前端摊平时补入） */
declare type SchemaTableRow = SchemaTableDiff & {
  dsLabel?: string;
};

/** 数据源分组 */
declare interface SchemaDataSourceDiff {
  dsName: string;
  dsLabel: string;
  /** 数据源说明（如日志表与主库同库） */
  notice?: string | null;
  tableCount: number;
  diffTableCount: number;
  tables: SchemaTableDiff[];
}

/** 扫描结果 */
declare interface SchemaScanResult {
  dataSources: SchemaDataSourceDiff[];
  tableCount: number;
  diffTableCount: number;
  diffItemCount: number;
  destructiveItemCount: number;
  costMs: number;
  /** 扫描时间（yyyy-MM-dd HH:mm:ss） */
  scannedAt: string;
}

/** 低代码数据模型同步状态 */
declare interface SchemaBizModelDiff {
  modelId: string;
  businessId: string;
  name: string;
  code: string;
  /** table=物理表模型；dbView=数据库视图模型 */
  sourceType: string;
  /** 是否平台系统表只读模型 */
  sysTable: boolean;
  /** 是否需要「同步到数据库」 */
  needSync: boolean;
}

/** 执行差异项的请求 */
declare interface SchemaExecuteParams {
  dsName: string;
  tableName: string;
  /** 勾选的差异项结构指纹 */
  itemKeys: string[];
  /** 含破坏性项时必须为 true */
  confirmDestructive?: boolean;
}

/** 单条 DDL 执行结果 */
declare interface SchemaExecutedItem {
  key: string;
  category: SchemaDiffCategory;
  objectName: string;
  sql: string;
  status: "SUCCESS" | "FAILED";
  message?: string;
  costMs: number;
}

/** 未执行项（结构已变化、已被修复或不可执行） */
declare interface SchemaSkippedItem {
  key: string;
  objectName?: string;
  reason: string;
}

/** 执行结果 */
declare interface SchemaExecuteResult {
  dsName: string;
  tableName: string;
  success: boolean;
  executed: SchemaExecutedItem[];
  skipped: SchemaSkippedItem[];
  /** 失败即停：失败的那一条 */
  failed?: SchemaExecutedItem | null;
  /** 失败后未执行的差异项指纹 */
  remainingKeys: string[];
  costMs: number;
}
