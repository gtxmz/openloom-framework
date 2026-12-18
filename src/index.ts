// ==================== @open-loom.com/web-framework 公共出口 ====================

// Monaco 中文语言包：只设置全局 NLS 变量，必须早于任何 monaco 模块求值。
// 放在包入口而非编辑器模块内，是因为开发态预构建会重排模块内的 import 顺序，
// 组件级注入无法保证"语言包先于 monaco"；入口先于一切懒加载 chunk 执行，顺序无关。
import "monaco-editor/nls/lang/zh-cn.js";

// 样式统一入口（见 @/styles/entry.ts 内的顺序说明）
import "@/styles/entry";

// 接入入口
export { createOpenloomApp } from "@/install";
export type { OpenloomModule, OpenloomOptions } from "@/options";
// 打印模板公式扩展类型（业务经 createOpenloomApp({ printFormulas }) 注册自定义公式；
// 注册项须含 label/description/params，供设计器下拉、公式说明与参数提示）
export type {
  PrintFormulaContext,
  PrintFormulaDefinition,
  PrintFormulaParam
} from "@/views/system/BizModule/printTemplate/formula";

// axios 实例（原业务代码 `import http from "@/api"` 的等价出口）
export { default as http } from "@/api";
export type { CustomAxiosRequestConfig } from "@/api";

// designer 低代码设计器 / WorkflowEditor 工作流设计器（业务页面直接复用）
export { default as Designer } from "@/components/designer/index.vue";export { default as PageRenderer } from "@/components/designer/renderer/PageRenderer.vue";
export { default as ComponentRenderer } from "@/components/designer/materials/ComponentRenderer.vue";
// 表单类自定义渲染器复用：componentProps 已剥离表单元数据并含合并后的运行时属性（disabled/readonly 等）
export { useFormItem } from "@/components/designer/materials/useFormItem";
// 运行时动态页面 id 注入键：业务侧自建动态页壳 provide 后，AI 助手等运行时组件可感知当前动态页面
export { DYNAMIC_PAGE_ID_KEY, useDynamicPageId } from "@/components/designer/hooks/useDynamicPageId";
// 文件上传上下文注入键与工具：业务侧动态页壳 provide 后，低代码 upload/imageUpload 组件按页面/流程上下文受控
export {
  UPLOAD_CONTEXT_KEY,
  provideUploadContext,
  useUploadContext,
  useUploadContextRef
} from "@/components/designer/hooks/useUploadContext";
export {
  buildFileUrl,
  appendFileContextToUrl,
  getFileContextHeaders,
  mergeFileContextHeaders,
  buildFileContextHeaders
} from "@/utils/fileContext";
export * from "@/components/designer/types";
export { default as WorkflowEditor } from "@/components/WorkflowEditor/index.vue";
export * from "@/components/WorkflowEditor/types";
// 数据处理流：节点扩展契约（业务经 createOpenloomApp({ dataFlow }) 注册自定义画布节点与属性控件）
export * from "@/components/DataFlowEditor/types/extension";
export {
  registerDataFlowExtensions,
  toDataFlowRenderType,
  getDataFlowLfType,
  getDataFlowPropertyEditor,
  DATA_FLOW_CUSTOM_PREFIX,
  DATA_FLOW_GENERIC_RENDER_TYPE
} from "@/components/DataFlowEditor/extension/register";

// SQL 语言服务内核：注入当前连接上下文与元数据提供者，即可获得补全、诊断与执行错误定位
export {
  createSqlLanguageService,
  provideSqlDiagnostics,
  locateSqlError,
  provideSqlHover,
  findSqlFunction,
  sqlFunctionHover,
  sqlFunctionSignature,
  sqlFunctionSnippet,
  getSqlDialect,
  resolveDialectFamily
} from "@/components/MonacoEditor/sql";
export type {
  SqlAliasVisibility,
  SqlCatalogProvider,
  SqlColumnMeta,
  SqlCompletionResult,
  SqlDiagnostic,
  SqlDiagnosticSeverity,
  SqlErrorLocation,
  SqlForeignKeyMeta,
  SqlFunctionDef,
  SqlHover,
  SqlHoverContent,
  SqlLanguageCompletionProvider,
  SqlLanguageDiagnosticsProvider,
  SqlLanguageHoverProvider,
  SqlLanguageService,
  SqlLanguageServiceOptions,
  SqlNamespace,
  SqlServiceContext,
  SqlSuggestion,
  SqlTableMeta,
  SqlTableRef,
  SqlTextModel,
  SqlTextPosition
} from "@/components/MonacoEditor/sql";

// AI 生成框架通用层（场景注册见 "@/ai/scenes"，由使用方按需引入）
export * from "@/ai";

// stores（pinia）
export { useAuthStore } from "@/stores/modules/auth";
export { useDeptStore } from "@/stores/modules/dept";
export { useGlobalStore } from "@/stores/modules/global";
export { useKeepAliveStore } from "@/stores/modules/keepAlive";
export { useNoticeStore } from "@/stores/modules/notice";
export { usePostStore } from "@/stores/modules/post";
export { useTabsStore } from "@/stores/modules/tabs";
export { useUserStore } from "@/stores/modules/user";

// hooks
export { useDownload } from "@/hooks/useDownload";
export { useOnline } from "@/hooks/useOnline";
export { PAGE_ACTIVATION_KEY, providePageActivation, usePageActivation } from "@/hooks/usePageActivation";
export { useResettableReactive } from "@/hooks/useResettableReactive";
export { useSelection } from "@/hooks/useSelection";
export { useTable } from "@/hooks/useTable";
export { useTheme } from "@/hooks/useTheme";
export { useTime } from "@/hooks/useTime";

// 工具函数（原 @/utils/index 全量）
export * from "@/utils";
export { fingerprintId } from "@/utils/fingerprintUtil";
export { generateRandomString } from "@/utils/stringUtil";

// 配置与 env 桥
export * from "@/config";
export { getEnv, setEnv } from "@/config/env";
export { getAppVersionNumber, setAppVersionNumber } from "@/config/appInfo";
export { getBrandLogo, getBrandLoginImage, getBrandHomeImage, setBrandAssets } from "@/config/brand";

// 枚举与常量
export { ResultEnum, RequestEnum, ContentTypeEnum } from "@/enums/httpEnum";
export { PermOpType } from "@/typings/platform/enums/perm";

// 路由
export { router, ensureDefaultRouter, createAppRouter, resetRouter } from "@/routers";
