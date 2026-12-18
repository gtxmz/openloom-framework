/**
 * SQL 语言服务公共类型：上下文、元数据契约、诊断项。
 * <p>内核不依赖 monaco 命名空间与具体数据源实现，由调用方注入元数据提供者。</p>
 */

/** SQL 服务上下文（当前连接的方言与库/模式，每次请求实时读取） */
export interface SqlServiceContext {
  /** 数据库类型（DynamicDatabase / DatabaseEnum 枚举名） */
  dbType?: string;
  /** 目录名 */
  catalog?: string | null;
  /** 模式名 */
  schema?: string | null;
  /**
   * 隐式作用域表：编辑器已知的"当前表"（如查询标签页绑定的表）。
   * 语句还没写 FROM 时用它给列补全，不参与语义校验，避免未写完的语句被误报。
   */
  implicitTables?: SqlTableRef[];
}

/** 库/模式 */
export interface SqlNamespace {
  /** 展示名称 */
  name: string;
  /** 目录名 */
  catalog?: string | null;
  /** 模式名 */
  schema?: string | null;
}

/** 表/视图元数据 */
export interface SqlTableMeta {
  /** 表名 */
  name: string;
  /** 表注释 */
  comment?: string;
  /** TABLE 或 VIEW */
  tableType?: string;
}

/** 列元数据 */
export interface SqlColumnMeta {
  /** 列名 */
  name: string;
  /** 物理类型名 */
  typeName?: string;
  /** 列注释 */
  remarks?: string;
  /** 列序号 */
  ordinal?: number;
}

/** 外键元数据（用于 JOIN 关联条件推导） */
export interface SqlForeignKeyMeta {
  /** 外键名（部分数据库匿名为空） */
  name?: string;
  /** 本表列名 */
  column: string;
  /** 引用表名（不带库/模式） */
  refTable: string;
  /** 引用列名 */
  refColumn: string;
}

/** 表引用（可带库/模式限定） */
export interface SqlTableRef {
  /** 表名 */
  name: string;
  /** 目录名 */
  catalog?: string | null;
  /** 模式名 */
  schema?: string | null;
}

/**
 * 元数据提供者：由调用方把具体数据源 API 适配进来。
 * <p>实现方需保证请求失败时抛出异常，内核据此判定"元数据不可用"并跳过语义校验，避免误报。</p>
 */
export interface SqlCatalogProvider {
  /** 库/模式清单 */
  namespaces: () => Promise<SqlNamespace[]>;
  /** 指定命名空间下的表/视图；不传表示当前上下文 */
  tables: (namespace?: SqlNamespace | null) => Promise<SqlTableMeta[]>;
  /** 指定表的列 */
  columns: (table: SqlTableRef) => Promise<SqlColumnMeta[]>;
  /**
   * 指定表的外键；不实现表示不支持关联条件推导。
   * <p>实现方失败时应抛出异常，内核降级为不给关联候选。</p>
   */
  relations?: (table: SqlTableRef) => Promise<SqlForeignKeyMeta[]>;
}

/** 诊断严重级别（error 为阻断性错误，warning 为可疑但不阻断） */
export type SqlDiagnosticSeverity = "error" | "warning";

/** 诊断项（与 Monaco marker 结构对齐，行列从 1 开始） */
export interface SqlDiagnostic {
  /** 严重级别 */
  severity: SqlDiagnosticSeverity;
  /** 展示消息 */
  message: string;
  /** 起始行号（从 1 开始） */
  startLineNumber: number;
  /** 起始列号（从 1 开始） */
  startColumn: number;
  /** 结束行号（从 1 开始） */
  endLineNumber: number;
  /** 结束列号（从 1 开始） */
  endColumn: number;
  /** 规则编码（便于定位与去重） */
  code?: string;
}

/** 光标在文本中的行列位置 */
export interface SqlTextPosition {
  /** 行号（从 1 开始） */
  lineNumber: number;
  /** 列号（从 1 开始） */
  column: number;
}

/** 补全所需的编辑器模型最小契约（避免内核依赖 monaco 类型） */
export interface SqlTextModel {
  /** 全文 */
  getValue: () => string;
  /** 行列 → 偏移 */
  getOffsetAt: (position: SqlTextPosition) => number;
  /** 偏移 → 行列 */
  getPositionAt: (offset: number) => SqlTextPosition;
  /** 光标处的单词及其起止列 */
  getWordUntilPosition: (position: SqlTextPosition) => { word: string; startColumn: number; endColumn: number };
}

/** 补全建议项（与 monaco CompletionItem 结构兼容） */
export interface SqlSuggestion {
  /** 展示文本 */
  label: string;
  /** 类型（monaco CompletionItemKind 数值） */
  kind: number;
  /** 插入文本 */
  insertText: string;
  /** 过滤文本（引号场景与 label 对齐） */
  filterText?: string;
  /** 说明 */
  detail?: string;
  /** 排序文本（同分候选按此排序） */
  sortText?: string;
  /** 插入文本规则（monaco CompletionItemInsertTextRule，4 表示按片段插入） */
  insertTextRules?: number;
  /** 替换范围 */
  range: {
    /** 起始行 */
    startLineNumber: number;
    /** 起始列 */
    startColumn: number;
    /** 结束行 */
    endLineNumber: number;
    /** 结束列 */
    endColumn: number;
  };
}

/** 补全结果 */
export interface SqlCompletionResult {
  /** 候选列表 */
  suggestions: SqlSuggestion[];
  /**
   * 结果是否不完整（候选被数量上限截断）。
   * <p>Monaco 收到 true 后会在每次键入时重新请求提供者，而不是在已返回的清单上做本地模糊过滤；
   * 否则清单外的表/列（大量表时字母序靠后的表）将永远无法通过继续输入命中。</p>
   */
  incomplete?: boolean;
}

/** 悬停内容（与 Monaco IMarkdownString 对齐） */
export interface SqlHoverContent {
  /** Markdown 文本 */
  value: string;
}

/** 悬停结果（与 Monaco Hover 结构兼容） */
export interface SqlHover {
  /** 内容块 */
  contents: SqlHoverContent[];
  /** 命中范围 */
  range?: {
    /** 起始行 */
    startLineNumber: number;
    /** 起始列 */
    startColumn: number;
    /** 结束行 */
    endLineNumber: number;
    /** 结束列 */
    endColumn: number;
  };
}
