/**
 * 预构建在线组件 Volar worker
 * <p>worker 依赖里有大量 CJS/UMD 包（typescript、js-beautify 等），交给业务仓的
 * `?worker` 现场打包时，不同 bundler 对 CJS 的转换策略不一致：UMD 包会把 require
 * 当作值传给工厂函数，浏览器 worker 没有 node 模块系统，模块求值阶段即抛
 * ReferenceError。这里在框架包发布前打成自包含 ESM 产物，
 * 业务仓只负责创建 Worker，dev 与生产加载同一份代码。</p>
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputFile = path.join(root, "dist/online-vue-worker.js");

/**
 * Vue 编译器在 Vite 里默认解析到 esm-bundler 浏览器构建：`__BROWSER__` 被固化为 true。
 * 这会带来两处 worker 必崩的问题：
 * 1. compiler-dom 的 decodeHtmlBrowser 用 document.createElement 解码模板实体（worker 无 document）；
 * 2. compiler-core 在浏览器构建下要求必须显式传 decodeEntities，否则直接抛错。
 * 两者的异常都会被 Volar 的 resolveEmbeddedCode try/catch 吞掉，表现为模板虚拟代码为空，
 * 补全 / 悬浮 / 跳定义全部失效（状态栏仍显示「就绪」）。
 * 这里统一固定到 node.production 构建：feature flag 已固化为 false，decodeEntities 为
 * undefined，完全不触碰 DOM，也不带浏览器构建的校验分支。
 */
const languageCoreRequire = createRequire(createRequire(path.join(root, "package.json")).resolve("@vue/language-core/package.json"));
const VUE_NODE_BUILDS = [
  ["@vue/compiler-dom", "dist/compiler-dom.cjs.prod.js"],
  ["@vue/compiler-core", "dist/compiler-core.cjs.prod.js"],
  ["@vue/shared", "dist/shared.cjs.prod.js"]
].map(([pkg, entry]) => ({
  find: new RegExp(`^${pkg.replace("/", "\\/")}$`),
  replacement: languageCoreRequire.resolve(`${pkg}/${entry}`)
}));

// 产物顶部注入：早于任何模块求值，UMD 包把 require 当值传递时不会命中未定义标识符
const REQUIRE_SHIM = `/* __OPENLOOM_WORKER_REQUIRE_SHIM__ */
if (typeof globalThis.require !== "function") {
  globalThis.require = function (id) {
    throw new Error('浏览器 worker 不支持 require("' + id + '")');
  };
}`;

await build({
  configFile: false,
  root,
  logLevel: "warn",
  resolve: {
    alias: VUE_NODE_BUILDS
  },
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: false,
    copyPublicDir: false,
    minify: true,
    sourcemap: false,
    lib: {
      entry: path.join(root, "src/components/designer/online/editor/volar/volarWorker.ts"),
      formats: ["es"],
      fileName: () => "online-vue-worker.js"
    },
    rolldownOptions: {
      external: [],
      output: { banner: REQUIRE_SHIM }
    }
  }
});

const content = fs.readFileSync(outputFile, "utf8");
if (!content.startsWith("/* __OPENLOOM_WORKER_REQUIRE_SHIM__")) {
  console.error("[online-vue-worker] 产物顶部缺少 require 垫片，构建配置可能被覆盖");
  process.exit(1);
}
if (/^\s*import\s+[^(]/m.test(content)) {
  console.error("[online-vue-worker] 产物仍存在外部 import，说明依赖未被完整打包");
  process.exit(1);
}
if (/document\.createElement\((["'])div\1\)/.test(content)) {
  console.error("[online-vue-worker] 产物仍包含 @vue/compiler-dom 的浏览器实体解码（依赖 document），worker 内会抛错");
  process.exit(1);
}
if (content.includes("decodeEntities option is required")) {
  console.error("[online-vue-worker] 产物仍包含 Vue 编译器的浏览器构建（要求显式 decodeEntities），说明 compiler-core 未被替换为 Node 构建");
  process.exit(1);
}
console.log(`[online-vue-worker] 已生成自包含 worker：${(Buffer.byteLength(content) / 1024 / 1024).toFixed(1)} MB`);