/**
 * 生成在线组件编辑器的类型声明清单
 * <p>在线组件的 script 需要完整的 Vue / SDK 类型推导，这里在构建期把真实 d.ts 收集成
 * 可直接交给 Monaco `addExtraLib` 的文本清单，避免手写声明随版本漂移：</p>
 * <ul>
 *   <li>vue：从 package.json 的 types 入口递归收集全部依赖声明，按 node_modules 布局注册；</li>
 *   <li>@open-loom.com/sdk：用 TypeScript 编译器从真实 sdk.ts 生成声明，别名统一映射到虚拟包名。</li>
 * </ul>
 * <p>生成物 `src/components/designer/online/editor/generated/editorDts.ts` 进版本库，
 * 由 `pnpm build` 前置步骤自动刷新。</p>
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputFile = path.join(root, "src/components/designer/online/editor/generated/editorDts.ts");
const sdkTypesPackage = "@open-loom.com/web-framework-types";
const sdkPublicPackage = "@open-loom.com/sdk";

/** 读取 JSON 文件 */
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** 规范化绝对路径分隔符，便于跨平台比较 */
function normalize(file) {
  return path.resolve(file).replace(/\\/g, "/");
}

/** 仅统一分隔符（保留相对路径语义） */
function toPosix(file) {
  return file.replace(/\\/g, "/");
}

/** 解析符号链接，pnpm 的依赖树只有真实路径才符合 Node 解析规则 */
function realpath(file) {
  try {
    return fs.realpathSync(file);
  } catch {
    return file;
  }
}

/**
 * 解析模块说明符
 * @param {string} specifier 模块名或相对路径
 * @param {string} containingFile 引用方文件
 * @returns {string | null} 解析到的文件路径
 */
function resolveSpecifier(specifier, containingFile) {
  const result = ts.resolveModuleName(
    specifier,
    realpath(containingFile),
    { moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: false },
    ts.sys
  );
  return result.resolvedModule ? normalize(realpath(result.resolvedModule.resolvedFileName)) : null;
}

/** 向上查找最近的 package.json，返回包名与包根目录 */
function findPackage(file) {
  let dir = path.dirname(file);
  for (;;) {
    const candidate = path.join(dir, "package.json");
    if (fs.existsSync(candidate)) {
      return { name: readJson(candidate).name, dir };
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** 提取声明文件中的外部依赖（只匹配真实 import/export 语句与引用指令） */
function collectSpecifiers(content) {
  const specifiers = new Set();
  const patterns = [
    /^\s*import\s+[^;]*?from\s+["']([^"']+)["']/gm,
    /^\s*export\s+[^;]*?from\s+["']([^"']+)["']/gm,
    /import\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\/\/\/\s*<reference\s+path\s*=\s*["']([^"']+)["']/g
  ];
  for (const pattern of patterns) {
    let matched;
    while ((matched = pattern.exec(content))) specifiers.add(matched[1]);
  }
  return [...specifiers];
}

/**
 * 递归收集 vue 运行时声明树
 * <p>在线组件不需要编译器 API（compile/compileToFunction），从 @vue/runtime-dom 入口收集，
 * 避免把 compiler-core / @babel 的 AST 类型一并带入；vue 入口另行桥接。</p>
 * @returns {Map<string, string>} 虚拟路径 → 声明文本
 */
function collectVueDts() {
  const vuePkgFile = path.join(root, "node_modules/vue/package.json");
  if (!fs.existsSync(vuePkgFile)) {
    throw new Error("[editor-dts] 未找到 vue 依赖，请先安装依赖后再生成类型清单");
  }
  const entry = resolveSpecifier("@vue/runtime-dom", vuePkgFile);
  if (!entry) throw new Error("[editor-dts] 无法解析 @vue/runtime-dom，请检查依赖安装");
  const files = new Map();
  const packageEntries = new Map();
  const queue = [entry];
  // 只收集在线组件可用的运行时依赖，编译器与路由增强不在白名单内
  const allowed = specifier => specifier === "vue" || specifier === "csstype" || specifier.startsWith("@vue/");

  while (queue.length) {
    const file = queue.shift();
    if (files.has(file) || !fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, "utf8");
    files.set(file, content);

    const pkg = findPackage(file);
    if (pkg && !packageEntries.has(pkg.name)) packageEntries.set(pkg.name, { file, pkg });
    for (const specifier of collectSpecifiers(content)) {
      if (specifier.startsWith("node:") || specifier.startsWith("http")) continue;
      if (!specifier.startsWith(".") && !specifier.startsWith("/") && !allowed(specifier)) continue;
      const resolved = resolveSpecifier(specifier, file);
      if (resolved && resolved.endsWith(".d.ts")) queue.push(resolved);
    }
  }

  const virtual = new Map();
  for (const [file, content] of files) {
    const pkg = findPackage(file);
    if (!pkg) continue;
    const rel = normalize(file).slice(normalize(pkg.dir).length + 1);
    virtual.set(`/node_modules/${pkg.name}/${rel}`, content);
  }
  // 包入口桥接：让 TS 的 Node 解析能命中 package.json 之外的 index.d.ts
  for (const [name, { file, pkg }] of packageEntries) {
    const rel = normalize(file).slice(normalize(pkg.dir).length + 1);
    if (rel === "index.d.ts") continue;
    virtual.set(`/node_modules/${name}/index.d.ts`, `export * from "./${rel.replace(/\.d\.ts$/, "")}";\n`);
  }
  // vue 入口桥接到运行时声明（compile/compileToFunction 属于编译器 API，在线组件不使用）
  virtual.set("/node_modules/vue/index.d.ts", `export * from "@vue/runtime-dom";\n`);
  return virtual;
}

/**
 * 用 TypeScript 编译器从 sdk.ts 生成声明，并把 `@/` 别名映射为虚拟包名
 * @returns {Map<string, string>} 虚拟路径 → 声明文本
 */
function collectSdkDts() {
  const entry = path.join(root, "src/components/designer/online/sdk.ts");
  if (!fs.existsSync(entry)) throw new Error(`[editor-dts] 未找到 SDK 入口：${entry}`);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "openloom-sdk-dts-"));
  const options = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: root,
    paths: { "@/*": ["./src/*"] },
    declaration: true,
    emitDeclarationOnly: true,
    skipLibCheck: true,
    noEmitOnError: false,
    strict: false,
    outDir
  };
  const program = ts.createProgram([entry], options);
  const emitResult = program.emit(undefined, undefined, undefined, true);
  if (emitResult.emitSkipped) {
    throw new Error("[editor-dts] 生成 SDK 声明失败，请检查 TypeScript 编译错误");
  }

  const emitted = [];
  const walk = dir => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else if (item.name.endsWith(".d.ts")) emitted.push(full);
    }
  };
  walk(outDir);
  if (!emitted.length) throw new Error("[editor-dts] SDK 声明为空，构建中止");

  // 只保留 sdk 声明真正引用到的文件，避免把无关模块也注入编辑器
  const byRel = new Map();
  for (const file of emitted) {
    byRel.set(toPosix(path.relative(outDir, file)), fs.readFileSync(file, "utf8"));
  }
  const sdkRel = toPosix(path.relative(outDir, path.join(outDir, "components/designer/online/sdk.d.ts")));
  if (!byRel.has(sdkRel)) throw new Error(`[editor-dts] 未生成 SDK 入口声明：${sdkRel}`);

  const reachable = new Map();
  const queue = [sdkRel];
  while (queue.length) {
    const rel = queue.shift();
    if (reachable.has(rel)) continue;
    const content = byRel.get(rel);
    if (content === undefined) continue;
    reachable.set(rel, content);
    for (const specifier of collectSpecifiers(content)) {
      if (specifier.startsWith("@/")) {
        const target = specifier.slice(2).replace(/\.ts$/, "");
        const candidates = [`${target}.d.ts`, `${target}/index.d.ts`];
        for (const candidate of candidates) {
          if (byRel.has(candidate)) {
            queue.push(candidate);
            break;
          }
        }
      } else if (specifier.startsWith(".")) {
        const target = normalize(path.posix.join(path.posix.dirname(rel), specifier)).replace(/\.ts$/, "");
        for (const candidate of [`${target}.d.ts`, `${target}/index.d.ts`]) {
          if (byRel.has(candidate)) {
            queue.push(candidate);
            break;
          }
        }
      }
    }
  }

  const virtual = new Map();
  for (const [rel, content] of reachable) {
    const rewritten = content.replace(/(["'])@\//g, `$1${sdkTypesPackage}/`);
    virtual.set(`/node_modules/${sdkTypesPackage}/${rel}`, rewritten);
  }
  virtual.set(
    `/node_modules/${sdkPublicPackage}/index.d.ts`,
    `export * from "${sdkTypesPackage}/components/designer/online/sdk";\n`
  );
  fs.rmSync(outDir, { recursive: true, force: true });
  return virtual;
}

// ---------------------------------------------------------------------------
// Volar 清单：模板表达式与组件 props/slots 推导需要完整的类型环境（vue + EP + Vant +
// 框架组件 + TS 标准库），由 worker 内的内存文件系统按 node_modules 布局消费
// ---------------------------------------------------------------------------

const volarOutputFile = path.join(
  root,
  "src/components/designer/online/editor/generated/volarDts.ts"
);
const volarFrameworkPackage = "@open-loom.com/web-framework";

/**
 * 解析声明文件的引用目标（相对路径走拼接，包名走 TypeScript 模块解析）
 * <p>EP 的声明大量使用带 `.js` 后缀的相对导入，直接拼接比逐条调用
 * resolveModuleName 快一个量级（全量 EP 有近两千个声明文件）。</p>
 */
function resolveDts(specifier, fromFile) {
  if (specifier.startsWith(".") || specifier.startsWith("/")) {
    const base = normalize(path.resolve(path.dirname(fromFile), specifier));
    const candidates = base.endsWith(".js")
      ? [`${base.slice(0, -3)}.d.ts`]
      : [`${base}.d.ts`, `${base}/index.d.ts`];
    return candidates.find(candidate => fs.existsSync(candidate)) ?? null;
  }
  return resolveSpecifier(specifier, fromFile);
}

/**
 * 递归收集入口声明可达的整棵类型树
 * @param {string[]} entries 入口声明文件
 * @param {(specifier: string) => boolean} allow 外部包白名单
 * @returns {{ files: Map<string, string>, skipped: Set<string> }}
 */
function collectDtsClosure(entries, allow = () => true) {
  const files = new Map();
  const skipped = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.shift();
    if (files.has(file) || !fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, "utf8");
    files.set(file, content);
    for (const specifier of collectSpecifiers(content)) {
      if (specifier.startsWith("node:") || /^https?:/.test(specifier)) continue;
      const isRelative = specifier.startsWith(".") || specifier.startsWith("/");
      if (!isRelative && !allow(specifier)) {
        skipped.add(specifier);
        continue;
      }
      const resolved = resolveDts(specifier, file);
      if (resolved) queue.push(resolved);
    }
  }
  return { files, skipped };
}

/** 把真实声明文件按所属包映射为 node_modules 虚拟路径，并补齐包清单 */
function addPackageFiles(virtual, files) {
  const packages = new Map();
  for (const [file, content] of files) {
    const pkg = findPackage(file);
    if (!pkg) continue;
    packages.set(pkg.name, pkg);
    const rel = normalize(file).slice(normalize(pkg.dir).length + 1);
    virtual.set(`/node_modules/${pkg.name}/${rel}`, content);
  }
  for (const [name, pkg] of packages) {
    const manifest = path.join(pkg.dir, "package.json");
    if (!fs.existsSync(manifest)) continue;
    virtual.set(`/node_modules/${name}/package.json`, fs.readFileSync(manifest, "utf8"));
  }
}

/** TypeScript 标准库：target=ESNext 对应 lib.esnext.full.d.ts，按 reference lib 递归 */
function collectTypeScriptLib() {
  const libDir = path.join(root, "node_modules/typescript/lib");
  const entry = path.join(libDir, "lib.esnext.full.d.ts");
  if (!fs.existsSync(entry)) {
    throw new Error("[editor-dts] 未找到 typescript 标准库 lib.esnext.full.d.ts，请先安装依赖");
  }
  const virtual = new Map();
  const queue = [entry];
  const seen = new Set();
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file) || !fs.existsSync(file)) continue;
    seen.add(file);
    const content = fs.readFileSync(file, "utf8");
    virtual.set(`/node_modules/typescript/lib/${path.basename(file)}`, content);
    for (const matched of content.matchAll(/\/\/\/\s*<reference\s+lib\s*=\s*["']([^"']+)["']/g)) {
      const next = path.join(libDir, `lib.${matched[1]}.d.ts`);
      if (fs.existsSync(next)) queue.push(next);
    }
  }
  return virtual;
}

/** Element Plus：入口即 `es/index.d.ts`，闭包覆盖全部组件声明 */
function collectElementPlusDts() {
  const pkgDir = path.join(root, "node_modules/element-plus");
  const entry = path.join(pkgDir, "es/index.d.ts");
  if (!fs.existsSync(entry)) {
    throw new Error("[editor-dts] 未找到 element-plus 类型入口 es/index.d.ts");
  }
  const { files } = collectDtsClosure([entry]);
  const virtual = new Map();
  addPackageFiles(virtual, files);
  const globalDts = path.join(pkgDir, "global.d.ts");
  if (fs.existsSync(globalDts)) {
    virtual.set("/node_modules/element-plus/global.d.ts", fs.readFileSync(globalDts, "utf8"));
  }
  return virtual;
}

/** Vant：入口 `lib/index.d.ts`，返回清单与组件目录名 */
function collectVantDts() {
  const pkgDir = path.join(root, "node_modules/vant");
  const entry = path.join(pkgDir, "lib/index.d.ts");
  if (!fs.existsSync(entry)) throw new Error("[editor-dts] 未找到 vant 类型入口 lib/index.d.ts");
  const { files } = collectDtsClosure([entry]);
  const virtual = new Map();
  addPackageFiles(virtual, files);
  const dirs = [...fs.readFileSync(entry, "utf8").matchAll(/from\s+["']\.\/([a-z0-9-]+)["']/g)].map(m => m[1]);
  return { virtual, dirs };
}

/**
 * 框架组件：只收 components 目录（designer 不参与全局注册），
 * 直接读 dist/types 的上一版产物，避免把 index.d.ts 牵出的 monaco / echarts 类型带入
 */
function collectFrameworkDts() {
  const pkgDir = path.join(root, "dist/types");
  const componentsDir = path.join(pkgDir, "components");
  if (!fs.existsSync(componentsDir)) {
    throw new Error("[editor-dts] 未找到 dist/types/components，请先执行一次构建再生成 Volar 清单");
  }
  const virtual = new Map();
  const components = [];
  const walk = dir => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        walk(full);
        continue;
      }
      if (!item.name.endsWith(".d.ts")) continue;
      const rel = toPosix(path.relative(pkgDir, full));
      virtual.set(`/node_modules/${volarFrameworkPackage}/${rel}`, fs.readFileSync(full, "utf8"));
      if (item.name.endsWith(".vue.d.ts")) {
        components.push({ rel, key: rel.slice(0, -".d.ts".length) });
      }
    }
  };
  walk(componentsDir);
  virtual.set(
    `/node_modules/${volarFrameworkPackage}/package.json`,
    JSON.stringify({ name: volarFrameworkPackage }, null, 2)
  );
  return { virtual, components };
}

/** kebab-case → PascalCase（Vant 全局组件名统一加 Van 前缀） */
function toPascalCase(value) {
  return value
    .split("-")
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/**
 * 全局组件声明：让模板里的 `<el-button>` / `<van-button>` / `<ProTable>`
 * 直接拿到组件 props / slots / emits 类型
 */
function buildGlobalComponentsDts(epGlobalDts, vantDirs, frameworkComponents) {
  const lines = new Map();
  // EP 官方 global.d.ts 是全局脚本（declare module "vue" 会重定义模块），
  // 前面补 import 使其成为模块增强
  const epNames = [...epGlobalDts.matchAll(/^\s*(El[A-Za-z0-9]+):/gm)].map(m => m[1]);
  for (const name of epNames) lines.set(name, `typeof import("element-plus")[${JSON.stringify(name)}]`);
  for (const dir of vantDirs) {
    const exported = toPascalCase(dir);
    lines.set(`Van${exported}`, `typeof import("vant")[${JSON.stringify(exported)}]`);
  }
  for (const item of frameworkComponents) {
    const specifier = `${volarFrameworkPackage}/${item.rel.replace(/\.d\.ts$/, "")}`;
    lines.set(item.name, `typeof import(${JSON.stringify(specifier)})["default"]`);
  }
  const body = [...lines.entries()]
    .map(([name, type]) => `    ${name}: ${type};`)
    .join("\n");
  return `import "vue";
declare module "vue" {
  export interface GlobalComponents {
${body}
  }
}
`;
}

/** 框架全局注册名 = 文件名（index.vue 取目录名），与 src/components/index.ts 口径一致 */
function listFrameworkComponents(frameworkComponents) {
  const sourceDir = path.join(root, "src/components");
  const registered = new Map();
  const walk = dir => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        if (item.name === "designer") continue;
        walk(full);
      } else if (item.name.endsWith(".vue")) {
        const relative = toPosix(path.relative(sourceDir, full));
        let name = item.name.slice(0, item.name.length - ".vue".length);
        if (name === "index") name = path.posix.basename(path.posix.dirname(relative));
        registered.set(name, `components/${relative}`);
      }
    }
  };
  walk(sourceDir);
  return frameworkComponents
    .map(item => ({ ...item, name: [...registered.entries()].find(([, rel]) => rel === item.key)?.[0] }))
    .filter(item => item.name);
}

/** 为缺少真实 package.json 的虚拟包补合成清单（types 指向 index.d.ts 桥接） */
function addSyntheticPackageJson(files) {
  const names = new Set();
  for (const filePath of files.keys()) {
    if (!filePath.startsWith("/node_modules/")) continue;
    const segments = filePath.slice("/node_modules/".length).split("/");
    names.add(segments[0].startsWith("@") ? `${segments[0]}/${segments[1]}` : segments[0]);
  }
  for (const name of names) {
    if (!name || name === "undefined") continue;
    const manifest = `/node_modules/${name}/package.json`;
    if (files.has(manifest) || !files.has(`/node_modules/${name}/index.d.ts`)) continue;
    files.set(manifest, JSON.stringify({ name, types: "index.d.ts" }, null, 2));
  }
}

/** 断言 Volar 清单具备必需条目，防止收集逻辑静默退化 */
function assertVolarComplete(files) {
  const required = [
    "/node_modules/typescript/lib/lib.esnext.full.d.ts",
    "/node_modules/typescript/lib/lib.dom.d.ts",
    "/node_modules/vue/index.d.ts",
    "/node_modules/vue/global-components.d.ts",
    "/node_modules/@vue/runtime-dom/index.d.ts",
    "/node_modules/element-plus/es/index.d.ts",
    "/node_modules/element-plus/package.json",
    "/node_modules/vant/lib/index.d.ts",
    "/node_modules/vant/package.json"
  ];
  const missing = required.filter(item => !files.has(item));
  if (missing.length) {
    throw new Error(`[editor-dts] Volar 清单缺少必需条目：\n${missing.join("\n")}`);
  }
  const globals = files.get("/node_modules/vue/global-components.d.ts");
  for (const name of ["ElButton", "VanButton"]) {
    if (!globals.includes(`${name}:`)) {
      throw new Error(`[editor-dts] 全局组件声明缺少 ${name}，模板 props 推导会失效`);
    }
  }
}

/** 生成物内容（按虚拟路径排序，保证多次生成结果稳定） */
function buildModule(files, runtime) {
  const entries = [...files.entries()].sort(([a], [b]) => a.localeCompare(b));
  const body = entries
    .map(([filePath, content]) => `  { path: ${JSON.stringify(filePath)}, content: ${JSON.stringify(content)} }`)
    .join(",\n");
  return `/**
 * 在线组件编辑器类型声明清单（构建期生成，请勿手工修改）
 * <p>由 scripts/collect-online-comp-dts.mjs 从真实 vue 与 sdk.ts 收集，
 * 供 Monaco addExtraLib 注入，保证类型推导与依赖版本一致。</p>
 */

export interface EditorDtsFile {
  /** Monaco extraLib 注册路径（file:/// 之后的绝对路径） */
  path: string;
  /** 声明文本 */
  content: string;
}

/** 语言服务运行时版本（供编辑器状态栏展示，随依赖升级自动更新） */
export const EDITOR_RUNTIME = ${JSON.stringify(runtime, null, 2)} as const;

export const EDITOR_DTS_FILES: EditorDtsFile[] = [
${body}
];
`;
}

/** 读取已安装包的真实版本，缺失时降级为 unknown 而不是中断构建 */
function readPackageVersion(pkgName) {
  try {
    const file = path.join(root, "node_modules", pkgName, "package.json");
    return JSON.parse(fs.readFileSync(file, "utf8")).version ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** 断言清单具备必需条目，防止收集逻辑静默退化 */
function assertComplete(files) {
  const required = [
    "/node_modules/vue/index.d.ts",
    "/node_modules/@vue/runtime-dom/index.d.ts",
    "/node_modules/@vue/runtime-core/index.d.ts",
    "/node_modules/@vue/reactivity/index.d.ts",
    "/node_modules/@vue/shared/index.d.ts",
    "/node_modules/csstype/index.d.ts",
    "/node_modules/@open-loom.com/sdk/index.d.ts",
    `/node_modules/${sdkTypesPackage}/components/designer/online/sdk.d.ts`
  ];
  const missing = required.filter(item => !files.has(item));
  if (missing.length) {
    throw new Error(`[editor-dts] 类型清单缺少必需条目：\n${missing.join("\n")}`);
  }
  const sdkEntry = files.get(`/node_modules/${sdkTypesPackage}/components/designer/online/sdk.d.ts`);
  for (const exported of ["onlineComponentSdk", "onlinePerm", "OnlineComponentHttp"]) {
    if (!sdkEntry.includes(exported)) {
      throw new Error(`[editor-dts] SDK 声明缺少公开成员 ${exported}，类型推导会丢失`);
    }
  }
}

const vueFiles = collectVueDts();
const sdkFiles = collectSdkDts();
for (const [filePath, content] of sdkFiles) vueFiles.set(filePath, content);
assertComplete(vueFiles);

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(
  outputFile,
  buildModule(vueFiles, {
    typescript: readPackageVersion("typescript"),
    vueLanguageService: readPackageVersion("@vue/language-service"),
    volar: readPackageVersion("@volar/monaco")
  }),
  "utf8"
);
const totalBytes = [...vueFiles.values()].reduce((sum, content) => sum + Buffer.byteLength(content, "utf8"), 0);
console.log(
  `[editor-dts] 已生成 ${vueFiles.size} 个声明文件，共 ${(totalBytes / 1024).toFixed(1)} KB → ${path.relative(root, outputFile)}`
);

// ---------------------------------------------------------------------------
// Volar 清单：主线程用 editorDts.ts（轻量），worker 用 volarDts.ts（全量）
// ---------------------------------------------------------------------------
const volarFiles = new Map(vueFiles);
for (const [filePath, content] of collectTypeScriptLib()) volarFiles.set(filePath, content);

const epFiles = collectElementPlusDts();
for (const [filePath, content] of epFiles) volarFiles.set(filePath, content);

const vant = collectVantDts();
for (const [filePath, content] of vant.virtual) volarFiles.set(filePath, content);

const framework = collectFrameworkDts();
for (const [filePath, content] of framework.virtual) volarFiles.set(filePath, content);

const frameworkComponents = listFrameworkComponents(framework.components);
const epGlobalDts = epFiles.get("/node_modules/element-plus/global.d.ts") ?? "";
volarFiles.set(
  "/node_modules/vue/global-components.d.ts",
  buildGlobalComponentsDts(epGlobalDts, vant.dirs, frameworkComponents)
);
volarFiles.set(
  "/node_modules/vue/index.d.ts",
  `export * from "@vue/runtime-dom";\nimport "./global-components";\n`
);

addSyntheticPackageJson(volarFiles);
assertVolarComplete(volarFiles);

const volarEntries = [...volarFiles.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([filePath, content]) => ({ path: filePath, content }));
// 以 JSON.parse + 模板字符串承载：TypeScript 只看到一个字符串 token，
// 不会为上万条声明文本逐个推导字面量类型（vue-tsc 内存会爆）
const payload = JSON.stringify({ files: volarEntries })
  .replace(/\\/g, "\\\\")
  .replace(/`/g, "\\`")
  .replace(/\$\{/g, "\\${");
fs.writeFileSync(
  volarOutputFile,
  `/**
 * 在线组件 Volar 类型清单（构建期生成，请勿手工修改）
 * <p>由 scripts/collect-online-comp-dts.mjs 从真实依赖声明收集，供 worker 内的
 * 内存文件系统按 node_modules 布局挂载；用 JSON.parse 承载是为了避免类型检查
 * 为上万条声明文本推导字面量类型。</p>
 */

/** 虚拟声明文件 */
export interface VolarDtsFile {
  /** 虚拟绝对路径（形如 /node_modules/vue/index.d.ts） */
  path: string;
  /** 声明文本 */
  content: string;
}

export const VOLAR_DTS_FILES = (JSON.parse(\`${payload}\`) as { files: VolarDtsFile[] }).files;
`,
  "utf8"
);
const volarBytes = volarEntries.reduce((sum, item) => sum + Buffer.byteLength(item.content, "utf8"), 0);
console.log(
  `[editor-dts] 已生成 Volar 清单 ${volarEntries.length} 个声明文件，共 ${(volarBytes / 1024 / 1024).toFixed(2)} MB` +
    `（组件 ${frameworkComponents.length} 个 / Vant ${vant.dirs.length} 个）→ ${path.relative(root, volarOutputFile)}`
);
