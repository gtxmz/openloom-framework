/**
 * SQL 语言服务门面：把词法/语法/绑定/补全/诊断组装成编辑器可直接消费的契约。
 * <p>编辑器只需注入"当前连接上下文"与"元数据提供者"，其余能力（补全、诊断、执行错误定位）
 * 由内核统一负责，业务侧不再各自维护正则上下文判断。</p>
 */

import { SqlCatalog } from "./catalog";
import { clearSqlParseCache, provideSqlCompletions } from "./completion";
import { getSqlDialect, resolveDialectFamily } from "./dialect";
import { locateSqlError, provideSqlDiagnostics, type SqlErrorLocation } from "./diagnostics";
import { provideSqlHover } from "./hover";
import type {
  SqlCatalogProvider,
  SqlCompletionResult,
  SqlDiagnostic,
  SqlHover,
  SqlServiceContext,
  SqlTextModel,
  SqlTextPosition
} from "./types";

/** 补全提供者（与 MonacoEditor 的 completionProvider 契约一致） */
export interface SqlLanguageCompletionProvider {
  /** 触发字符 */
  triggerCharacters: string[];
  /** 提供补全项 */
  provideCompletionItems: (model: SqlTextModel, position: SqlTextPosition) => Promise<SqlCompletionResult>;
}

/** 诊断提供者（由编辑器传入光标偏移，用于抑制光标处的未完成语法） */
export interface SqlLanguageDiagnosticsProvider {
  /**
   * 计算诊断。
   *
   * @param model 编辑器模型
   * @param cursorOffset 光标偏移（不传表示按整段校验）
   * @returns 诊断列表
   */
  (model: SqlTextModel, cursorOffset?: number): Promise<SqlDiagnostic[]>;
}

/** 悬停提供者 */
export interface SqlLanguageHoverProvider {
  /**
   * 计算悬停提示。
   *
   * @param model 编辑器模型
   * @param position 光标位置
   * @returns 悬停内容；无提示时为 null
   */
  (model: SqlTextModel, position: SqlTextPosition): SqlHover | null;
}

/** 语言服务选项 */
export interface SqlLanguageServiceOptions {
  /** 读取当前上下文（每次补全/诊断实时读取，支持切换连接） */
  context: () => SqlServiceContext;
  /** 元数据提供者 */
  catalog: SqlCatalogProvider;
  /** 自定义标识符引用（默认按方言定界符）；传入后表限定名也复用该函数 */
  quote?: (name: string) => string;
  /** 自定义表限定名（默认按方言取库/模式前缀）；需要与后端拼接口径完全一致时传入 */
  qualify?: (name: string, context: SqlServiceContext) => string;
  /** 使用频次排序（按连接维度提供，内核据此把常用表/列排前） */
  rank?: (kind: "table" | "column", label: string) => number;
  /** 关键字插入大小写（默认 upper；标识符始终按元数据原样插入） */
  keywordCase?: "upper" | "lower";
}

/** SQL 语言服务 */
export interface SqlLanguageService {
  /** 补全提供者 */
  completionProvider: SqlLanguageCompletionProvider;
  /** 诊断提供者 */
  provideDiagnostics: SqlLanguageDiagnosticsProvider;
  /** 悬停提供者 */
  hoverProvider: SqlLanguageHoverProvider;
  /** 执行错误定位 */
  locateError: (text: string, message: string) => SqlErrorLocation | null;
  /** 清空补全解析缓存与元数据缓存（切换连接时调用） */
  clearCache: () => void;
}

/**
 * 按方言定界符给标识符加引号。
 *
 * @param name 标识符
 * @param style 定界符风格
 * @returns 引用后的标识符
 */
const quoteByStyle = (name: string, style: string): string => {
  if (style === "backtick") {
    return `\`${name.replace(/`/g, "``")}\``;
  }
  if (style === "bracket") {
    return `[${name.replace(/]/g, "]]")}]`;
  }
  return `"${name.replace(/"/g, "\"\"")}"`;
};

/**
 * 拼接表限定名（库/模式前缀）。
 *
 * @param name 表名
 * @param context 服务上下文
 * @param quote 标识符引用
 * @returns 限定名
 */
const qualifyTable = (name: string, context: SqlServiceContext, quote: (name: string) => string): string => {
  const family = resolveDialectFamily(context.dbType);
  // MySQL 系以"库"为前缀，其余方言以"模式"为前缀
  const prefix = family === "MYSQL" || family === "CLICKHOUSE" || family === "TDENGINE"
    ? context.catalog ?? context.schema
    : context.schema ?? context.catalog;
  return prefix ? `${quote(prefix)}.${quote(name)}` : quote(name);
};

/**
 * 创建 SQL 语言服务。
 *
 * @param options 服务选项
 * @returns 语言服务
 */
export const createSqlLanguageService = (options: SqlLanguageServiceOptions): SqlLanguageService => {
  let catalog = new SqlCatalog(options.catalog);

  const resolveQuote = () => {
    if (options.quote) {
      return options.quote;
    }
    const style = getSqlDialect(options.context().dbType).quoteStyle;
    return (name: string) => quoteByStyle(name, style);
  };

  const completionProvider: SqlLanguageCompletionProvider = {
    triggerCharacters: [".", " ", ",", "(", "\"", "`", "["],
    provideCompletionItems: (model, position) =>
      provideSqlCompletions(model, position, {
        context: options.context(),
        catalog,
        quote: resolveQuote(),
        qualify: name =>
          options.qualify
            ? options.qualify(name, options.context())
            : qualifyTable(name, options.context(), resolveQuote()),
        rank: options.rank,
        keywordCase: options.keywordCase
      })
  };

  const provideDiagnostics: SqlLanguageDiagnosticsProvider = (model, cursorOffset) =>
    provideSqlDiagnostics(model.getValue(), {
      context: options.context(),
      catalog,
      cursorOffset
    });

  const hoverProvider: SqlLanguageHoverProvider = (model, position) => provideSqlHover(model, position);

  return {
    completionProvider,
    provideDiagnostics,
    hoverProvider,
    locateError: (text, message) => locateSqlError(text, message, options.context().dbType),
    clearCache: () => {
      clearSqlParseCache();
      catalog = new SqlCatalog(options.catalog);
    }
  };
};
