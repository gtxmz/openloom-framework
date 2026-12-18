/**
 * Monaco 语言加载策略表
 * <p>轻量入口（monaco.lite）只静态加载编辑器内核，语言词法/语言服务按 language 在此登记后按需加载。
 * 未登记的 language 由 ensureMonacoLanguage 回退到官方全量语言注册模块，保证功能不丢。
 * <p>本模块是纯数据 + 纯函数，不依赖 monaco 运行时，便于单测。
 */

/** 单个语言的加载策略 */
export interface MonacoLanguageSpec {
  /** 词法定义目录名（对应 monaco-editor/languages/definitions/<id>），null 表示用内置词法或由使用方自行注册 */
  definitions: string | null;
  /** 是否加载 JSON 语言模块（含语言注册、词法与语法校验服务；monaco 0.57 无 definitions/json 目录） */
  jsonService?: boolean;
}

/** 语言 id → 加载策略（语言 id 统一按小写匹配） */
export const MONACO_LANGUAGES: Record<string, MonacoLanguageSpec> = {
  sql: { definitions: "sql" },
  mysql: { definitions: "mysql" },
  pgsql: { definitions: "pgsql" },
  plsql: { definitions: "sql" },
  java: { definitions: "java" },
  javascript: { definitions: "javascript" },
  typescript: { definitions: "typescript" },
  // JSON 的词法由 languages/features/json 一并注册，definitions 下无 json 目录
  json: { definitions: null, jsonService: true },
  jsonc: { definitions: null, jsonService: true },
  xml: { definitions: "xml" },
  html: { definitions: "html" },
  css: { definitions: "css" },
  scss: { definitions: "scss" },
  less: { definitions: "less" },
  yaml: { definitions: "yaml" },
  shell: { definitions: "shell" },
  python: { definitions: "python" },
  markdown: { definitions: "markdown" },
  ini: { definitions: "ini" },
  // 内置词法：editor.api 自带纯文本高亮，无需额外加载
  plaintext: { definitions: null },
  // 自定义语言：词法由 vueSfcLanguage 在业务侧注册
  "vue-sfc": { definitions: null },
  "openloom-online-vue": { definitions: null }
};

/**
 * 解析语言的加载策略
 *
 * @param language 编辑器 language 取值
 * @returns 命中登记的加载策略；未登记（含空值）返回 null，调用方应回退到全量语言注册
 */
export function resolveMonacoLanguage(language?: string): MonacoLanguageSpec | null {
  const id = String(language ?? "").trim().toLowerCase();
  if (!id) return null;
  return MONACO_LANGUAGES[id] ?? null;
}
