/**
 * SQL 语言服务公共出口（框架内部与业务侧共用的稳定契约）。
 */

export type {
  SqlCatalogProvider,
  SqlColumnMeta,
  SqlCompletionResult,
  SqlDiagnostic,
  SqlDiagnosticSeverity,
  SqlForeignKeyMeta,
  SqlHover,
  SqlHoverContent,
  SqlNamespace,
  SqlServiceContext,
  SqlSuggestion,
  SqlTableMeta,
  SqlTableRef,
  SqlTextModel,
  SqlTextPosition
} from "./types";

export {
  createSqlLanguageService,
  type SqlLanguageCompletionProvider,
  type SqlLanguageDiagnosticsProvider,
  type SqlLanguageHoverProvider,
  type SqlLanguageService,
  type SqlLanguageServiceOptions
} from "./languageService";

export { locateSqlError, provideSqlDiagnostics, type SqlDiagnosticsOptions, type SqlErrorLocation } from "./diagnostics";
export { provideSqlCompletions, clearSqlParseCache, type SqlCompletionOptions } from "./completion";
export { provideSqlHover } from "./hover";
export {
  findSqlFunction,
  sqlFunctionHover,
  sqlFunctionSignature,
  sqlFunctionSnippet,
  type SqlFunctionDef
} from "./functions";
export {
  getSqlDialect,
  resolveDialectFamily,
  normalizeDbType,
  type SqlAliasVisibility,
  type SqlDialect,
  type SqlKeyword
} from "./dialect";
export { scanSqlStatements, statementAtOffset, type SqlStatementRange } from "./statementScanner";
export { parseSqlStatement, type SqlParseResult } from "./parser";
export { bindStatement, type QueryScope } from "./binder";
export { SQL_SNIPPETS, sqlSnippets, type SqlSnippet, type SqlSnippetScope } from "./snippets";
export {
  maskTemplateParams,
  provideTemplateParams,
  type TemplateParamKind,
  type TemplateParamMember,
  type TemplateParamPosition,
  type TemplateParamResult,
  type TemplateParamRoot,
  type TemplateParamSource,
  type TemplateParamSuggestion,
  type TemplateParamTextModel
} from "./templateParams";
