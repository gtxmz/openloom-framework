/**
 * 代码块语言登记表（唯一事实源）
 *
 * <p>只登记 `prismjs/components` 中确实存在的语法定义；`deps` 仅列非基线依赖
 * （markup / css / clike / javascript 由 prismjs 主模块自带）。语言按需加载，
 * 未登记的语言在运行时回退纯文本。</p>
 */
import { Prism, withGlobalPrism } from "./prismRuntime";

export interface CodeBlockLanguage {
  /** Prism 语法 id，同时用于 `language-xxx` class 与 highlight 的 grammar 名 */
  id: string;
  /** 属性面板展示名 */
  label: string;
  /** 常见别名（容错属性值，如 js / ts / html） */
  aliases?: string[];
  /** 非基线依赖，须先于本语言加载 */
  deps?: string[];
}

export const CODE_BLOCK_LANGUAGES: CodeBlockLanguage[] = [
  { id: "sql", label: "SQL", aliases: ["mysql", "pgsql", "postgresql", "postgres"] },
  { id: "plsql", label: "PL/SQL", aliases: ["oracle"], deps: ["sql"] },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript", aliases: ["js", "node", "mjs", "cjs"] },
  { id: "typescript", label: "TypeScript", aliases: ["ts"] },
  { id: "python", label: "Python", aliases: ["py"] },
  { id: "json", label: "JSON", aliases: ["jsonc"] },
  { id: "markup", label: "HTML / XML", aliases: ["html", "xml", "xhtml", "svg"] },
  { id: "yaml", label: "YAML", aliases: ["yml"] },
  { id: "bash", label: "Shell", aliases: ["sh", "shell", "zsh", "console"] },
  { id: "css", label: "CSS" },
  { id: "scss", label: "SCSS", aliases: ["sass"], deps: ["css"] },
  { id: "go", label: "Go", aliases: ["golang"] },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++", aliases: ["c++", "cplusplus", "cc", "hpp"], deps: ["c"] },
  { id: "csharp", label: "C#", aliases: ["c#", "cs", "dotnet"] },
  { id: "php", label: "PHP", deps: ["markup-templating"] },
  { id: "kotlin", label: "Kotlin", aliases: ["kt", "kts"] },
  { id: "rust", label: "Rust", aliases: ["rs"] },
  { id: "ini", label: "INI", aliases: ["conf", "properties"] },
  { id: "graphql", label: "GraphQL", aliases: ["gql"] },
  { id: "docker", label: "Dockerfile", aliases: ["dockerfile"] },
  { id: "powershell", label: "PowerShell", aliases: ["ps1", "psm1", "pwsh"] },
  { id: "ruby", label: "Ruby", aliases: ["rb"] },
  { id: "swift", label: "Swift" },
  { id: "markdown", label: "Markdown", aliases: ["md", "mdx"] },
  { id: "toml", label: "TOML" }
];

/** 无高亮时的归一结果 */
export const PLAIN_LANGUAGE = "plaintext";

const LANGUAGE_BY_ID = new Map(CODE_BLOCK_LANGUAGES.map(language => [language.id, language]));

const LANGUAGE_ID_BY_ALIAS = new Map<string, string>();
for (const language of CODE_BLOCK_LANGUAGES) {
  LANGUAGE_ID_BY_ALIAS.set(language.id, language.id);
  for (const alias of language.aliases ?? []) LANGUAGE_ID_BY_ALIAS.set(alias, language.id);
}

/**
 * 归一语言标识：小写、去分隔符后按别名匹配；未命中（含空值）回退 `plaintext`。
 */
export function normalizeLanguage(input?: string | null): string {
  const raw = String(input ?? "").trim().toLowerCase();
  if (!raw) return PLAIN_LANGUAGE;
  return LANGUAGE_ID_BY_ALIAS.get(raw) ?? LANGUAGE_ID_BY_ALIAS.get(raw.replace(/[\s_\-/]+/g, "")) ?? PLAIN_LANGUAGE;
}

/** 语法是否已注册（基线语言在 prismjs 主模块加载后即存在） */
export function isLanguageLoaded(id: string): boolean {
  return Boolean(id && Prism.languages[id]);
}

/** 语言登记项（未知语言返回 undefined） */
export function getRegisteredLanguage(id: string): CodeBlockLanguage | undefined {
  return LANGUAGE_BY_ID.get(id);
}

/**
 * 语言加载器：每个语言一条静态 import，Vite 按条目分包，未用到的语言不会进入首屏。
 * 依赖关系由 {@link CODE_BLOCK_LANGUAGES} 的 deps 描述，不依赖 Prism 的全局自动加载。
 */
const LANGUAGE_LOADERS: Record<string, () => Promise<unknown>> = {
  sql: () => import("prismjs/components/prism-sql"),
  plsql: () => import("prismjs/components/prism-plsql"),
  java: () => import("prismjs/components/prism-java"),
  javascript: () => import("prismjs/components/prism-javascript"),
  typescript: () => import("prismjs/components/prism-typescript"),
  python: () => import("prismjs/components/prism-python"),
  json: () => import("prismjs/components/prism-json"),
  markup: () => import("prismjs/components/prism-markup"),
  yaml: () => import("prismjs/components/prism-yaml"),
  bash: () => import("prismjs/components/prism-bash"),
  css: () => import("prismjs/components/prism-css"),
  scss: () => import("prismjs/components/prism-scss"),
  go: () => import("prismjs/components/prism-go"),
  c: () => import("prismjs/components/prism-c"),
  cpp: () => import("prismjs/components/prism-cpp"),
  csharp: () => import("prismjs/components/prism-csharp"),
  php: () => import("prismjs/components/prism-php"),
  "markup-templating": () => import("prismjs/components/prism-markup-templating"),
  kotlin: () => import("prismjs/components/prism-kotlin"),
  rust: () => import("prismjs/components/prism-rust"),
  ini: () => import("prismjs/components/prism-ini"),
  graphql: () => import("prismjs/components/prism-graphql"),
  docker: () => import("prismjs/components/prism-docker"),
  powershell: () => import("prismjs/components/prism-powershell"),
  ruby: () => import("prismjs/components/prism-ruby"),
  swift: () => import("prismjs/components/prism-swift"),
  markdown: () => import("prismjs/components/prism-markdown"),
  toml: () => import("prismjs/components/prism-toml")
};

/** 已完成/进行中的加载任务，避免重复拉取同一语言 chunk */
const loadingTasks = new Map<string, Promise<void>>();

/**
 * 按需加载语言语法（先加载 deps）；未登记且无加载器的语言直接返回。
 * 加载失败的 Promise 会从缓存移除，允许后续重试。
 */
export function loadLanguageModule(id: string): Promise<void> {
  // markup-templating 这类辅助依赖只出现在 deps 中，不在语言登记表里生效，但同样要能加载
  const loader = LANGUAGE_LOADERS[id];
  if (!loader || isLanguageLoaded(id)) return Promise.resolve();

  const existing = loadingTasks.get(id);
  if (existing) return existing;

  const deps = LANGUAGE_BY_ID.get(id)?.deps ?? [];
  const task = (async () => {
    for (const dep of deps) {
      await loadLanguageModule(dep);
    }
    await withGlobalPrism(() => loader());
    if (!Prism.languages[id]) throw new Error(`语言 ${id} 的语法未注册`);
  })();

  loadingTasks.set(id, task);
  return task.catch(error => {
    loadingTasks.delete(id);
    throw error;
  });
}
