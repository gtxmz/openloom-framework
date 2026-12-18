/**
 * Monaco 轻量入口
 * <p>只静态加载编辑器内核与全部 editor 贡献点，语言词法 / 语言服务按 language 由
 * ensureMonacoLanguage 动态加载；单语言场景（如 SQL）不再下载整套语言定义与
 * TS / JSON / CSS / HTML 语言服务。
 * <p>本模块与全量入口（monaco.ts）re-export 同一个 editor.api 模块实例，
 * 运行期是同一个 monaco 单例，不会产生双实例或重复注册。
 * <p>与官方 index.js 的差异：去掉全部 languages/definitions、languages/features 与 LSP 客户端，
 * 其余 contrib 保持一致；升级 monaco 版本时需按官方 index.js 重新对齐第 2 段清单。
 */
import "monaco-editor/nls/lang/zh-cn.js";

// 编辑器内核（不含任何语言定义与语言服务）
import "monaco-editor/editor/editor.api";

// 官方 features/register.all：全部 editor 贡献点（内含 codicon.css）
import "monaco-editor/features/register.all";

// 官方 index.js 中未被 features/register.all 覆盖、但编辑器交互必需的贡献点
import "monaco-editor/editor/browser/coreCommands";
import "monaco-editor/editor/common/standaloneStrings";
import "monaco-editor/editor/contrib/caretOperations/browser/caretOperations";
import "monaco-editor/editor/contrib/dropOrPasteInto/browser/copyPasteContribution";
import "monaco-editor/editor/contrib/gotoSymbol/browser/goToCommands";
import "monaco-editor/editor/contrib/gotoError/browser/markerSelectionStatus";
import "monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens";
import "monaco-editor/editor/contrib/suggest/browser/suggestController";

import { resolveMonacoLanguage } from "./monacoLanguages";

/** 语言词法加载器：key 为 definitions 目录名，每个词法都是独立的异步 chunk */
const DEFINITION_LOADERS: Record<string, () => Promise<unknown>> = {
  sql: () => import("monaco-editor/languages/definitions/sql/register"),
  mysql: () => import("monaco-editor/languages/definitions/mysql/register"),
  pgsql: () => import("monaco-editor/languages/definitions/pgsql/register"),
  java: () => import("monaco-editor/languages/definitions/java/register"),
  javascript: () => import("monaco-editor/languages/definitions/javascript/register"),
  typescript: () => import("monaco-editor/languages/definitions/typescript/register"),
  xml: () => import("monaco-editor/languages/definitions/xml/register"),
  html: () => import("monaco-editor/languages/definitions/html/register"),
  css: () => import("monaco-editor/languages/definitions/css/register"),
  scss: () => import("monaco-editor/languages/definitions/scss/register"),
  less: () => import("monaco-editor/languages/definitions/less/register"),
  yaml: () => import("monaco-editor/languages/definitions/yaml/register"),
  shell: () => import("monaco-editor/languages/definitions/shell/register"),
  python: () => import("monaco-editor/languages/definitions/python/register"),
  markdown: () => import("monaco-editor/languages/definitions/markdown/register"),
  ini: () => import("monaco-editor/languages/definitions/ini/register")
};

/** 未登记语言的全量兜底：宁慢不丢功能（含全部语言定义与四套语言服务） */
const FULL_LANGUAGE_ENTRY = () => import("monaco-editor/languages/register.all");

/**
 * JSON 语言服务（语法校验 / 模板变量标记依赖它产生 markers）
 * <p>monaco 0.57 的 JSON 语言注册、词法与语言服务都在 languages/features/json，
 * definitions 下没有 json 目录，因此该模块同时承担词法注册职责。
 */
let jsonServiceTask: Promise<unknown> | null = null;

/** 语言加载任务缓存：同一语言只加载一次，并发调用共享同一个任务 */
const languageTasks = new Map<string, Promise<void>>();

function loadJsonService(): Promise<unknown> {
  if (!jsonServiceTask) {
    jsonServiceTask = import("monaco-editor/languages/features/json/register").catch(error => {
      jsonServiceTask = null;
      throw error;
    });
  }
  return jsonServiceTask;
}

/**
 * 确保指定语言在当前 monaco 实例中可用（幂等）
 *
 * @param language 编辑器 language 取值；未登记的语言回退到官方全量语言注册模块
 * @returns 语言就绪（或加载失败）后 resolve
 */
export function ensureMonacoLanguage(language?: string): Promise<void> {
  const id = String(language ?? "").trim().toLowerCase();
  const key = id || "__fallback__";
  const existing = languageTasks.get(key);
  if (existing) return existing;
  const task = loadLanguage(id).catch(error => {
    // 失败不缓存，允许后续重试（编辑器会降级为纯文本高亮）
    languageTasks.delete(key);
    throw error;
  });
  languageTasks.set(key, task);
  return task;
}

async function loadLanguage(id: string): Promise<void> {
  const spec = resolveMonacoLanguage(id);
  if (!spec) {
    await FULL_LANGUAGE_ENTRY();
    return;
  }
  if (spec.definitions) {
    const loader = DEFINITION_LOADERS[spec.definitions];
    if (loader) await loader();
  }
  if (spec.jsonService) await loadJsonService();
}

export * from "monaco-editor/editor/editor.api";
export type { MonacoLanguageSpec } from "./monacoLanguages";
