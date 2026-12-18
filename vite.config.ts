import path from "path";
import { defineConfig, type UserConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import Icons from "unplugin-icons/vite";
import pkg from "./package.json" with { type: "json" };

// dependencies/peerDependencies 全部外部化，只打包本包源码；
// @iconify-json/* 的图标 JSON 在源码中被 import，不外部化，直接内联进产物
const escapeRegex = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const externals = [...Object.keys(pkg.peerDependencies), ...Object.keys(pkg.dependencies)].map(
  name => new RegExp("^" + escapeRegex(name) + "($|/)")
);

export default defineConfig(({ mode }): UserConfig => {
  return {
    plugins: [vue(), vueJsx(), Icons({ compiler: "vue3", autoInstall: false })],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src")
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `@use "@/styles/var.scss" as *;`
        }
      }
    },
    build: {
      target: "es2022",
      outDir: "dist",
      sourcemap: mode !== "production",
      // 库产物开启 oxc 压缩（rolldown 内置，零新增依赖）：去注释 + mangle 内部标识符
      minify: "oxc",
      // CSS 显式走 lightningcss 压缩（minify 开启后的默认档，显式声明防默认值漂移）
      cssMinify: "lightningcss",
      cssCodeSplit: false,
      lib: {
        entry: path.resolve(import.meta.dirname, "src/index.ts"),
        formats: ["es"],
        fileName: () => "index.js",
        cssFileName: "index"
      },
      rollupOptions: {
        // element-plus 的 css 不外部化：随入口静态导入合并进 index.css 首部，
        // 保证 EP 基础样式先于组件/页面样式生效（否则运行时注入会反过来覆盖页面样式）；
        // 其余第三方 css（vant/nprogress/xgplayer 等）保持外部化，随 chunk 按需注入
        external: (id: string) =>
          externals.some(re => re.test(id)) && !(id.startsWith("element-plus") && id.endsWith(".css")),
        output: {
          // 单入口单产物，chunk 全部内联进 index.js（业务侧按需 lazy 加载组件代码由动态 import 保留）
          inlineDynamicImports: false,
          assetFileNames: assetInfo => {
            return assetInfo.names?.[0]?.endsWith(".css") ? "index.css" : "assets/[name][extname]";
          },
          // lib+es 下 vite 默认档 { compress, mangle, codegen: false } 保留换行与 //#region；
          // 补齐 codegen: true 实现全量去空白/注释（与 vite 默认档浅合并，用户字段优先）
          minify: { compress: true, mangle: true, codegen: true },
          // annotation: true 保留 /* @__PURE__ */ 等注解（业务仓再打包 DCE 精度锚点）；
          // jsdoc/legal: false 去中文 JSDoc 与 license 注释（依赖全 external，dist 无实体第三方源码）
          comments: { annotation: true, jsdoc: false, legal: false }
        }
      }
    }
  };
});
