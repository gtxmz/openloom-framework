/**
 * 在线组件 SFC 编译服务
 * 仅在编辑页保存/发布时调用（动态加载浏览器版 compiler-sfc），业务页面运行时不加载编译器。
 * 产物为可序列化的五段：script / render / scoped CSS / 依赖清单 / scopeId。
 */

import type { OnlineArtifact, OnlineCompileIssue } from "./types";

/** 编译失败（携带可定位的明细） */
export class OnlineCompileError extends Error {
  issues: OnlineCompileIssue[];

  constructor(message: string, issues: OnlineCompileIssue[] = []) {
    super(message);
    this.name = "OnlineCompileError";
    this.issues = issues;
  }
}

/** 白名单依赖 → 运行时注入参数名 */
const ALLOWED_IMPORT_TARGETS: Record<string, string> = {
  vue: "__VUE__",
  "@open-loom.com/sdk": "__SDK__"
};

type SucraseModule = typeof import("sucrase");

let sucrasePromise: Promise<SucraseModule> | null = null;

/**
 * 按需加载 TS 转译器
 * <p>仅在脚本块声明 lang="ts" 时加载，普通 JS 组件不增加运行时开销。</p>
 */
function loadSucrase(): Promise<SucraseModule> {
  if (!sucrasePromise) sucrasePromise = import("sucrase");
  return sucrasePromise;
}

/** 脚本块是否为 TypeScript */
function isTypeScriptBlock(block: { lang?: string } | null | undefined): boolean {
  return block?.lang === "ts";
}

/**
 * 剥离 TypeScript 类型标注
 * <p>compiler-sfc 只消费 SFC 宏（defineProps / defineEmits 等），普通类型标注会原样保留；
 * 运行时使用 new Function 求值，必须在编译期转译成纯 JS。</p>
 *
 * @param code      compiler-sfc 输出的脚本代码
 * @param filename  源文件名（用于错误信息）
 * @returns 不含类型标注的 JS 代码
 */
async function transpileTypeScript(code: string, filename: string): Promise<string> {
  const { transform } = await loadSucrase();
  return transform(code, {
    transforms: ["typescript"],
    production: true,
    filePath: filename
  }).code;
}

/** 浏览器版 compiler-sfc 的按需入口（显式属性引用，保证浏览器构建保留这些导出） */
type SfcCompiler = {
  version: string;
  parse: typeof import("vue/compiler-sfc").parse;
  compileScript: typeof import("vue/compiler-sfc").compileScript;
  compileTemplate: typeof import("vue/compiler-sfc").compileTemplate;
  compileStyle: typeof import("vue/compiler-sfc").compileStyle;
};

let compilerPromise: Promise<SfcCompiler> | null = null;

/**
 * 动态加载浏览器版 compiler-sfc
 * 仅在线组件编辑页调用一次，模块级缓存
 */
export function loadCompilerSfc(): Promise<SfcCompiler> {
  if (!compilerPromise) {
    compilerPromise = import("vue/compiler-sfc").then(mod => ({
      version: mod.version,
      parse: mod.parse,
      compileScript: mod.compileScript,
      compileTemplate: mod.compileTemplate,
      compileStyle: mod.compileStyle
    }));
  }
  return compilerPromise;
}

/**
 * 把编译器错误转成带行号的明细
 * 编译器各阶段行号基准不同：parse 是全文件行号，compileTemplate/compileStyle 相对块内容、
 * compileScript 抛出的 babel 异常同样相对脚本块内容，故由调用方传入块起始行偏移。
 */
function toIssues(errors: ReadonlyArray<any>, lineOffset = 0): OnlineCompileIssue[] {
  return errors.map(error => {
    if (typeof error === "string") return { message: error };
    // parse/compileTemplate 报 loc.start，compileScript 抛出的 babel 异常直接给 loc，postcss 错误把 line 挂根上
    const loc = error?.loc?.start ?? error?.loc ?? (typeof error?.line === "number" ? error : undefined);
    // babel 的 message 带代码帧与文件名，多行内容不适合展示，只取首行
    const message = String(error?.message ?? error)
      .split("\n")[0]
      .replace(/^\[vue\/compiler-sfc\]\s*/, "")
      .trim();
    return {
      message,
      line: typeof loc?.line === "number" ? loc.line + lineOffset : undefined,
      column: typeof loc?.column === "number" ? loc.column : undefined
    };
  });
}

/** 块内偏移换算为全文件位置（1-based 行列） */
function toBlockIssue(message: string, blockContent: string, index: number, lineOffset: number): OnlineCompileIssue {
  const before = blockContent.slice(0, index).split("\n");
  return {
    message,
    line: lineOffset + before.length,
    column: before[before.length - 1].length + 1
  };
}

/** 去掉重复诊断（同一位置同一文案可能被多个编译阶段报出） */
function dedupeIssues(issues: OnlineCompileIssue[]): OnlineCompileIssue[] {
  const seen = new Set<string>();
  return issues.filter(issue => {
    const key = `${issue.line ?? ""}:${issue.column ?? ""}:${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 汇总错误信息（含行号） */
function formatIssues(prefix: string, issues: OnlineCompileIssue[]): string {
  const detail = issues
    .map(issue => (issue.line ? `第 ${issue.line} 行${issue.column ? `第 ${issue.column} 列` : ""}：${issue.message}` : issue.message))
    .join("；");
  return detail ? `${prefix}：${detail}` : prefix;
}

/** import 违规项（index 为块内偏移，供诊断换算行号） */
interface ImportViolation {
  message: string;
  index: number;
}

/**
 * 扫描 import 语句，返回与编译口径一致的违规项
 * 与 rewriteImports 共用同一套判定，保证编辑期诊断与保存期报错不会打架
 */
function scanImportViolations(code: string): ImportViolation[] {
  const violations: ImportViolation[] = [];
  // type-only 导入编译后不产生运行时代码，整行遮蔽（等长替换，保持后续偏移不变）
  const masked = code.replace(
    /^[ \t]*import\s+type\s+\{[^}]*\}\s+from\s*['"][^'"]+['"];?[ \t]*$/gm,
    matched => " ".repeat(matched.length)
  );
  const namedSpans: Array<[number, number]> = [];
  const namedRe = /import\s*\{[^}]*\}\s*from\s*['"]([^'"]+)['"];?/g;
  let matched: RegExpExecArray | null;
  while ((matched = namedRe.exec(masked))) {
    namedSpans.push([matched.index, matched.index + matched[0].length]);
    const mod = matched[1];
    if (!ALLOWED_IMPORT_TARGETS[mod]) {
      violations.push({
        message: `不允许引入依赖「${mod}」，在线组件仅可使用 vue 与 @open-loom.com/sdk`,
        index: matched.index
      });
    }
  }
  // 其余 import 语句（默认导入 / 命名空间导入 / 副作用导入）一律拒绝
  const strayRe = /(^|\n)([ \t]*import\s[^\n;]*)/g;
  while ((matched = strayRe.exec(masked))) {
    const start = matched.index + matched[1].length;
    if (namedSpans.some(([from, to]) => start >= from && start < to)) continue;
    violations.push({
      message: `不支持的 import 写法「${matched[2].trim()}」，请使用具名导入（import { x } from "vue"）`,
      index: start
    });
  }
  return violations;
}

/**
 * 重写 import 语句为运行时注入参数解构
 * `import { a, b as c } from "vue"` → `const { a, b: c } = __VUE__;`
 * 非白名单模块（含 element-plus、相对路径、副作用导入）直接报错
 */
function rewriteImports(code: string): { code: string; deps: string[] } {
  // 防御兜底：调用方通常已在原始源码上扫描过，此处重复命中时仍要挡住
  const violation = scanImportViolations(code)[0];
  if (violation) throw new OnlineCompileError(violation.message);
  const deps = new Set<string>();
  // type-only 导入编译后不产生运行时代码，整行剥离
  const withoutTypeImports = code.replace(/^[ \t]*import\s+type\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?[ \t]*$/gm, "");
  const rewritten = withoutTypeImports.replace(
    /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/g,
    (_all, names: string, mod: string) => {
      deps.add(mod);
      const destructured = names
        .split(",")
        .map(name => name.trim())
        .filter(Boolean)
        // 具名导入内的 type 修饰（import { type Foo }）只影响类型，运行时解构去掉该修饰
        .map(name => name.replace(/^type\s+/, ""))
        .map(name => name.replace(/\s+as\s+/, ": "))
        .join(", ");
      return `const { ${destructured} } = ${ALLOWED_IMPORT_TARGETS[mod]};`;
    }
  );
  return { code: rewritten, deps: Array.from(deps) };
}

/**
 * 编译 SFC 源码为可序列化产物
 *
 * @param source     SFC 源码
 * @param code       组件编码（用于 scopeId，type = x-online-{code}）
 * @returns 编译产物
 * @throws OnlineCompileError 编译失败时抛出，携带行号明细
 */
export async function compileOnlineSfc(source: string, code: string): Promise<OnlineArtifact> {
  if (!source?.trim()) {
    throw new OnlineCompileError("组件源码不能为空");
  }
  const sfc = await loadCompilerSfc();
  const filename = `${code}.vue`;
  const scopeId = `data-v-x-online-${code}`;

  const { descriptor, errors } = sfc.parse(source, { filename });
  if (errors.length) {
    const issues = toIssues(errors);
    throw new OnlineCompileError(formatIssues("SFC 解析失败", issues), issues);
  }
  if (!descriptor.template && !descriptor.script && !descriptor.scriptSetup) {
    throw new OnlineCompileError("组件必须包含 <template> 与 <script>");
  }

  // ---- 脚本：编译为组件对象定义 ----
  const scriptBlock = descriptor.scriptSetup ?? descriptor.script;
  const scriptLineOffset = (scriptBlock?.loc.start.line ?? 1) - 1;
  if (scriptBlock?.lang === "tsx") {
    throw new OnlineCompileError('在线组件暂不支持 lang="tsx"，请使用 lang="ts"');
  }
  let scriptContent = "";
  let scriptDeps: string[] = [];
  let bindings: Record<string, unknown> | undefined;
  if (descriptor.script || descriptor.scriptSetup) {
    // 在原始脚本内容上先做 import 白名单校验，行号才能落到源码真实位置
    const importViolation = scriptBlock && scanImportViolations(scriptBlock.content)[0];
    if (importViolation && scriptBlock) {
      const issue = toBlockIssue(importViolation.message, scriptBlock.content, importViolation.index, scriptLineOffset);
      throw new OnlineCompileError(formatIssues("<script> 编译失败", [issue]), [issue]);
    }
    let scriptResult: ReturnType<SfcCompiler["compileScript"]>;
    try {
      scriptResult = sfc.compileScript(descriptor, {
        id: `x-online-${code}`,
        inlineTemplate: false,
        genDefaultAs: "__online_comp__"
      });
    } catch (e: any) {
      throw new OnlineCompileError(formatIssues("<script> 编译失败", toIssues([e], scriptLineOffset)), toIssues([e], scriptLineOffset));
    }
    // TS 脚本：宏消费后仍有类型标注，需转译成纯 JS 才能被 new Function 求值
    let compiledScript = scriptResult.content;
    if (isTypeScriptBlock(scriptBlock)) {
      try {
        compiledScript = await transpileTypeScript(compiledScript, filename);
      } catch (e: any) {
        throw new OnlineCompileError(formatIssues("<script> 编译失败", toIssues([e], scriptLineOffset)), toIssues([e], scriptLineOffset));
      }
    }
    const rewritten = rewriteImports(compiledScript);
    scriptContent = rewritten.code;
    scriptDeps = rewritten.deps;
    bindings = scriptResult.bindings as Record<string, unknown>;
  } else {
    scriptContent = "const __online_comp__ = {};";
  }

  // ---- 模板：编译为渲染函数 ----
  const templateLineOffset = (descriptor.template?.loc.start.line ?? 1) - 1;
  let renderContent = "function render() { return null; }";
  if (descriptor.template) {
    let templateResult: ReturnType<SfcCompiler["compileTemplate"]>;
    try {
      templateResult = sfc.compileTemplate({
        source: descriptor.template.content,
        filename,
        id: scopeId,
        scoped: true,
        isProd: true,
        compilerOptions: bindings ? { bindingMetadata: bindings as any } : undefined
      });
    } catch (e: any) {
      throw new OnlineCompileError(formatIssues("<template> 编译失败", toIssues([e], templateLineOffset)), toIssues([e], templateLineOffset));
    }
    if (templateResult.errors.length) {
      const issues = toIssues(templateResult.errors, templateLineOffset);
      throw new OnlineCompileError(formatIssues("<template> 编译失败", issues), issues);
    }
    const rewritten = rewriteImports(templateResult.code);
    renderContent = rewritten.code.replace("export function render", "function render");
    scriptDeps.push(...rewritten.deps);
  }

  // ---- 样式：scoped CSS 文本 ----
  const styleParts: string[] = [];
  for (const style of descriptor.styles) {
    const styleLineOffset = style.loc.start.line - 1;
    let styleResult: ReturnType<SfcCompiler["compileStyle"]>;
    try {
      styleResult = sfc.compileStyle({
        source: style.content,
        filename,
        id: scopeId,
        scoped: style.scoped
      });
    } catch (e: any) {
      throw new OnlineCompileError(formatIssues("<style> 编译失败", toIssues([e], styleLineOffset)), toIssues([e], styleLineOffset));
    }
    if (styleResult.errors.length) {
      const issues = toIssues(styleResult.errors, styleLineOffset);
      throw new OnlineCompileError(formatIssues("<style> 编译失败", issues), issues);
    }
    styleParts.push(styleResult.code);
  }

  return {
    compilerVersion: sfc.version,
    scopeId,
    deps: Array.from(new Set(scriptDeps)),
    script: scriptContent,
    render: renderContent,
    style: styleParts.join("\n")
  };
}

/**
 * 静态分析 SFC 源码，返回带全文件行号的诊断明细
 *
 * 供编辑期行内提示使用：不校验「必须包含 template/script」等结构要求，避免输入过程中产生噪音；
 * 解析失败时描述符不可靠，直接返回解析错误。
 */
export async function analyzeOnlineSfc(source: string): Promise<OnlineCompileIssue[]> {
  if (!source?.trim()) return [];
  const sfc = await loadCompilerSfc();
  const filename = "anonymous.vue";
  const issues: OnlineCompileIssue[] = [];

  const { descriptor, errors } = sfc.parse(source, { filename });
  issues.push(...toIssues(errors));
  if (errors.length) return dedupeIssues(issues);

  // ---- 脚本 ----
  const scriptBlock = descriptor.scriptSetup ?? descriptor.script;
  const scriptLineOffset = (scriptBlock?.loc.start.line ?? 1) - 1;
  let bindings: Record<string, unknown> | undefined;
  if (scriptBlock) {
    if (scriptBlock.lang === "tsx") {
      issues.push({
        message: '在线组件暂不支持 lang="tsx"，请使用 lang="ts"',
        line: scriptBlock.loc.start.line,
        column: 1
      });
    }
    for (const violation of scanImportViolations(scriptBlock.content)) {
      issues.push(toBlockIssue(violation.message, scriptBlock.content, violation.index, scriptLineOffset));
    }
    try {
      const scriptResult = sfc.compileScript(descriptor, { id: "x-online-diagnose", inlineTemplate: false });
      // TS 语法校验：转译失败说明存在无法剥离的类型语法，提前以诊断形式暴露
      if (isTypeScriptBlock(scriptBlock)) {
        await transpileTypeScript(scriptResult.content, filename);
      }
      bindings = scriptResult.bindings as Record<string, unknown>;
    } catch (e: any) {
      issues.push(...toIssues([e], scriptLineOffset));
    }
  }

  // ---- 模板 ----
  if (descriptor.template) {
    const templateLineOffset = descriptor.template.loc.start.line - 1;
    try {
      const templateResult = sfc.compileTemplate({
        source: descriptor.template.content,
        filename,
        id: "x-online-diagnose",
        scoped: true,
        isProd: true,
        compilerOptions: bindings ? { bindingMetadata: bindings as any } : undefined
      });
      issues.push(...toIssues(templateResult.errors, templateLineOffset));
    } catch (e: any) {
      issues.push(...toIssues([e], templateLineOffset));
    }
  }

  // ---- 样式 ----
  for (const style of descriptor.styles) {
    const styleLineOffset = style.loc.start.line - 1;
    try {
      const styleResult = sfc.compileStyle({
        source: style.content,
        filename,
        id: "x-online-diagnose",
        scoped: style.scoped
      });
      issues.push(...toIssues(styleResult.errors, styleLineOffset));
    } catch (e: any) {
      issues.push(...toIssues([e], styleLineOffset));
    }
  }

  return dedupeIssues(issues);
}
