<p align="center"><img src="src/assets/images/logo.svg" alt="openloom logo" width="200"></p>

# @open-loom.com/web-framework

openloom 前端框架层 npm 包（基于 [Geeker-admin](https://github.com/HalseySpicy/Geeker-Admin) 二次开发）。Vue 3 + TypeScript + Vite lib mode（纯 ESM）。

### 代码仓库

- Gitee：https://gitee.com/gtxmz/openloom-framework
- GitHub：https://github.com/gtxmz/openloom-framework

业务项目只需要一个入口文件装配：安装包 → 调一次 `createOpenloomApp()` → `app.mount("#app")`。根组件、登录页、布局、动态路由、菜单权限、axios 拦截器、版本更新检查都在包内。

- 适用：openloom 系业务前端项目（首个接入范本：`openloom-web`）
- 分发方式：正式发布到 npm 仓库（发布地址即 `package.json` 的 `publishConfig.registry`）；本地开发期可用 tgz 绝对路径临时联调
- 环境要求：Node、包管理器版本以 `package.json` 的 `engines` / `packageManager` 为准
- 产物：`dist/index.js`（运行时入口）+ 按需加载的页面/组件 chunk、`dist/index.css`（样式总入口）、`dist/types/`（声明）、`dist/deps-check/`（依赖一致性检查器）、`dist/online-vue-worker.js`（在线组件编辑器 worker）

---

## 一、快速开始

### 1.1 安装

#### 方式 A：从 npm 仓库安装（正式方式）

业务项目安装：

```bash
pnpm add @open-loom.com/web-framework
```

正式依赖必须以版本号形式声明（如 `"@open-loom.com/web-framework": "^x.y.z"`）。本地联调可以临时用 tgz 或本地路径安装，但联调结束必须改回版本号并同步 lockfile；确需长期使用 `file:` 的仓（如 dbclient）保持仓内既有约定（相对路径），**不要把某台机器的绝对路径写进依赖**：本地路径换机器即失效，也会让业务仓的构建来源与已发布版本脱钩，问题无法复现。

也可用**源码直连**联调：业务仓 `.env.local` 配置 `VITE_FW_SRC` 指向框架仓源码，仅 dev serve 且 development 模式生效（由业务仓 Vite 插件分流 `@/` 与包名入口）。此模式下框架改动只做源码修改 + 类型检查，不升版本、不打包、不上传；是否发版另行决定。

#### 关于 peer 依赖

框架的 `peerDependencies`（vue、element-plus、pinia、vue-router、axios、@iconify/vue、@element-plus/icons-vue）需要业务项目自己安装，**版本必须能解析到与框架同一份**。pnpm 默认会自动补装缺失的 peer；如果项目关闭了 `auto-install-peers`，按安装时 pnpm 的 peer 缺失提示补装即可，无需在这里抄版本号。

装完可跑包内检查器确认两侧依赖声明一致（见第四节）。

### 1.2 入口 `main.ts`

业务入口只做装配，**不需要**建 `App.vue`、`router`、`pinia`：

```ts
// src/main.ts
import { createOpenloomApp } from "@open-loom.com/web-framework";
import "@open-loom.com/web-framework/index.css";
import logo from "@/assets/images/logo.svg";
import { designerExtensions } from "@/designer";

createOpenloomApp({
  // 业务 env 必须完整注入（原因见 1.3）
  env: { ...import.meta.env },
  // 业务构建版本号，用于请求头 codeVersion 与版本更新提示
  versionNumber: __APP_INFO__.versionNumber,
  // 业务页面组件表：动态路由解析时业务优先、包内内置 views 兜底
  pageComponents: import.meta.glob("@/views/**/*.vue"),
  // 可选：设计器自定义组件与属性控件；不扩展时删除此项
  designer: designerExtensions,
  // 可选：品牌资源；不传则用包内置图
  brand: { logo }
}).then(app => app.mount("#app"));
```

`createOpenloomApp(options)` 内部依次完成：

1. `setEnv(options.env)`：把业务 env 注入框架的 env 桥（第一步，必须先于一切读取）。
2. 设置版本号、首页地址、持久化前缀、兜底标题、品牌资源与默认主色。
3. 注册扩展：设计器自定义组件/属性控件、数据处理流节点、打印模板公式（校验失败直接抛错阻断启动）；同时并入可插拔模块的页面映射。
4. 按 UA 判断 PC / 移动端，动态加载对应根组件（`pcApp.vue` / `mobileApp.vue`），注册 iconify 离线图标、业务 SVG 图标与全局 `icon` 组件。
5. PC 端全局注册通用组件、在线组件的子 schema 渲染入口、Element Plus（中文包 + 图标）。
6. 创建并安装 Pinia、router（此时才读取 env 里的路由模式；PC 端合并 modules 与 `staticRoutes`，移动端走移动动态路由）。
7. 两端安装 Vant 与全局指令；校验规则的中文包仅在 PC 端注入（移动端表单不走 async-validator）。
8. 执行各可插拔模块的 `setup` 安装钩子，返回 Vue `App` 实例，业务负责 `mount`。

### 1.3 环境变量

**铁律**：`env` 必填，传 `{ ...import.meta.env }`。原因：框架以 lib 方式构建，包源码里写 `import.meta.env.VITE_XXX` 会在**构建框架包时**被冻成框架自己的值；业务 env 只能在运行时注入。包内所有 env 读取统一走 `getEnv()`，注入点就是 `createOpenloomApp` 的第一步。

#### 3.1 框架运行时读取的键

| 键 | 用途 | 不配时的行为 |
|---|---|---|
| `MODE` | Vite 内置模式（`development` / `test` / `production`）：决定默认主色、是否挂 `window.app`、是否启用版本检查等 | `{ ...import.meta.env }` 会自动带上，通常不用手写 |
| `VITE_API_URL` | axios 的 `baseURL`，也是头像、文件、SSE、AI 对话、动态 API 等地址的前缀 | `baseURL` 为空（同源相对路径），需要拼接处会出现 `undefined/...` |
| `VITE_ROUTER_MODE` | 路由模式：`hash` 或 `history` | 除 `hash` 外一律按 history 模式创建 |
| `VITE_PUBLIC_PATH` | 部署 base：拼接 `version.json` 版本文件地址、动态页分享地址 | 版本文件会请求 `undefinedversion.json`；分享地址回退空串 |
| `VITE_COMPID` | 登录页默认公司/租户 ID | 空，由用户在登录页选择租户 |
| `VITE_ADSSO_URL` | 域单点登录跳转路径 | 空；仅开启 `VITE_AD_AUTO_LOGIN` 时使用 |
| `VITE_AD_AUTO_LOGIN` | 未登录时是否自动跳转域单点 | `"false"`；必须是合法 JSON 布尔字面量（`true` / `false`），否则创建路由时抛错 |
| `VITE_COOKIES_MSG_KEY` | 后端 302 单点回跳时，通过 cookie 传递提示消息的键名 | 不弹提示 |
| `VITE_COOKIES_MSG_TYPE` | 上述消息的类型：`success` / `warning` / `info` / `error` | `"error"` |

#### 3.2 业务构建期使用的键（框架不读）

这些键由业务自己的 Vite 配置消费，框架不感知：

- `VITE_PORT`：dev server 端口
- `VITE_OPEN`：dev 启动后是否打开浏览器
- `VITE_USER_NODE_ENV`：业务自定义的环境标识
- `VITE_BUILD_COMPRESS` / `VITE_BUILD_COMPRESS_DELETE_ORIGIN_FILE`：构建压缩与是否删除源文件
- `VITE_PROXY`：dev 代理数组，格式由业务侧代理实现决定（示例：`[["/api","http://localhost:8080",true]]`，第三项通常表示是否 rewrite）
- `VITE_PUBLIC_PATH`：同时作为业务 Vite 的 `base`

#### 3.3 `.env` 文件示例

```ini
# .env.development（开发）
VITE_API_URL=/api
VITE_ROUTER_MODE=hash
VITE_PUBLIC_PATH=/
VITE_COMPID=<租户ID>
VITE_AD_AUTO_LOGIN=false
VITE_ADSSO_URL=/auth/adsso
VITE_COOKIES_MSG_KEY=openloom_msgKey
VITE_COOKIES_MSG_TYPE=openloom_msgType

# 业务构建期
VITE_PORT=8848
VITE_OPEN=true
VITE_USER_NODE_ENV=development
VITE_PROXY=[["/api","http://localhost:8080",true]]
```

```ini
# .env.production（生产）
VITE_API_URL=/api
VITE_ROUTER_MODE=hash
VITE_PUBLIC_PATH=/
VITE_COMPID=<租户ID>
VITE_AD_AUTO_LOGIN=false
VITE_BUILD_COMPRESS=gzip,brotli
VITE_BUILD_COMPRESS_DELETE_ORIGIN_FILE=false
```

`MODE` 由 Vite 按 `--mode` 自动注入，不需要写进 `.env`。

### 1.4 `vite.config.ts`

接入相关的部分（其余按业务需要）：

```ts
import path from "node:path";
import dayjs from "dayjs";
import { defineConfig } from "vite";
import { openloomDepsCheckPlugin } from "@open-loom.com/web-framework/deps-check";

// 业务构建版本号：这里用构建时间戳，也可用其它递增规则
const versionNumber = Number(dayjs().format("YYYYMMDDHHmmss"));

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      // 业务自己的 @ 别名；框架类型不需要额外 paths
      "@": path.resolve(import.meta.dirname, "./src")
    }
  },
  css: {
    preprocessorOptions: {
      scss: {
        // 可选：让业务 scss 能直接使用 $primary-color（框架只提供这一个别名）
        additionalData: '@use "@open-loom.com/web-framework/styles/var.scss" as *;'
      }
    }
  },
  define: {
    // 业务构建版本号（构建时生成），会经 main.ts 的 versionNumber 传给框架
    __APP_INFO__: JSON.stringify({ versionNumber })
  },
  plugins: [
    // 可选：dev/build 启动时检查两侧依赖声明是否一致，仅警告不阻断
    openloomDepsCheckPlugin()
  ],
  build: {
    // 必须用顶层 build.minify；rolldownOptions.output.minify 在 rolldown-vite 8 不生效
    minify: mode === "production"
  },
  optimizeDeps: {
    // 使用 Monaco 时建议加，避免 dev 中途重新预构建导致 worker 失效
    include: ["monaco-editor"]
  }
}));
```

- `@` alias 由业务自行配置；框架声明文件里的 `@/` 已在打包阶段被改写成相对路径，业务不需要为框架类型配 `paths`。
- Monaco worker 的装配由**业务侧**实现（框架不提供这个插件）；`monaco-editor` 本体随框架包依赖一起安装。

### 1.5 `tsconfig` 与全局类型

框架的全局类型（`Menu`、`ViteEnv`、`ImportMetaEnv`、`__APP_INFO__`、`ReqPage`、`Page`、`LabelValue`、`window` 扩展等）通过 `@open-loom.com/web-framework/typings` 生效，二选一：

**方式 A（推荐）**：在业务 `src/typings/openloom-framework.d.ts` 中加一行引用。这样不影响其它 `@types` 的自动加载：

```ts
/// <reference types="@open-loom.com/web-framework/typings" />
```

**方式 B**：写进 `tsconfig.json` 的 `types` 数组：

```json
{
  "compilerOptions": {
    "moduleResolution": "Bundler",
    "types": ["vite/client", "element-plus/global", "@open-loom.com/web-framework/typings"],
    "skipLibCheck": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.tsx", "src/**/*.vue", "vite.config.ts"]
}
```

注意：

- `moduleResolution` 必须是 `Bundler`（或 `node16` / `nodenext`），否则解析不到包的 `exports` 子路径。
- 方式 B 的 `types` 数组会**关闭** TypeScript 对其它 `@types` 的自动加载，需要把 `vite/client`、`element-plus/global` 等一并写上。
- 业务仍需自备 `@` 的 `paths`（只服务业务自身代码）。
- 建议 `skipLibCheck: true`：包类型里保留了 `.scss` 等副作用导入，跳过库检查最省事。

### 1.6 `index.html`

最小结构：

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="/favicon.svg" />
    <title>业务系统</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- `favicon`、`public/` 下的业务资源由业务项目自备。
- 可选：首屏 loading 若要跟随框架的主色与暗黑状态，读取 `localStorage` 中 key 为 `${persistPrefix}global` 的 `primary` / `isDark`（默认前缀 `openloom-`，即 `openloom-global`）。自定义了 `brand.persistPrefix` 时，这里的 key 要同步。

### 1.7 样式

`main.ts` 必须显式引入框架样式：

```ts
import "@open-loom.com/web-framework/index.css";
```

- 框架产物是**单一** `index.css`（`cssCodeSplit: false`），已合并 reset、common、iconfont、Element Plus 明暗主题与覆盖层；lib 构建不会自动注入，漏引会整站无样式。
- 主题主色有两种改法，任选其一：

```ts
// 方式 1：初始化时指定（推荐，会影响框架内置页面与组件）
createOpenloomApp({
  env: { ...import.meta.env },
  theme: { primary: "#1677ff" }
});
```

```css
/* 方式 2：运行时用 CSS 变量覆盖（框架的 useTheme 会派生 light-1..9 / dark-2） */
:root {
  --el-color-primary: #1677ff;
}
```

- `@open-loom.com/web-framework/styles/var.scss` 只有一行 `$primary-color: var(--el-color-primary);`，是变量别名，不是可配置的主题源，**不能**用 `@use ... with (...)` 覆写。业务 scss 想用它，需在 Vite 里按 1.4 注入或手动 `@use`。
- 暗黑模式跟随框架 global store；Element Plus 组件内部样式用 `:deep()` 穿透，teleport 到 `body` 的弹层（下拉、消息框等）需要非 scoped 的专属 class。

### 1.8 路由与权限

业务**不建 router**，菜单与按钮权限由后端下发，框架在路由守卫里注册动态路由。

**业务页面**：通过 `pageComponents` 注入，框架按菜单里配置的组件路径匹配：

```ts
createOpenloomApp({
  env: { ...import.meta.env },
  // 键形如 /src/views/system/user/index.vue；业务优先，包内内置 views 兜底
  pageComponents: import.meta.glob("@/views/**/*.vue")
});
```

**业务私有静态路由**（不走菜单、仅 PC 生效）：

```ts
import type { RouteRecordRaw } from "vue-router";

const staticRoutes: RouteRecordRaw[] = [
  {
    path: "/report",
    name: "/report",
    component: () => import("@/views/report/index.vue"),
    meta: { title: "统计报表", isKeepAlive: true }
  }
];

createOpenloomApp({
  env: { ...import.meta.env },
  staticRoutes
});
```

- `staticRoutes` 追加在框架静态路由之后，移动端不合并；移动端页面请走动态页或菜单。
- 按钮权限用 `v-auth` 指令或 `hasPerms()`，权限码由后端配置。
- 非 dev 环境的路由守卫会比对后端记录的版本号，落后时强提醒刷新；版本号由业务构建注入 `__APP_INFO__.versionNumber`。
- 移动端按 UA 自动切换根组件与移动布局，静态路由包括 `/login`、`/page/:id`、`/bizForm`、`/mobileFlowForm`、`/mobile/message/detail` 与 `/no-permission`；访问根路径或 `/no-permission` 时，有移动端页签菜单则落到首个页签，没有则停在 `/no-permission`。Vant 两端都会安装，Element Plus 仅 PC 安装。

### 1.9 设计器扩展（可选）

业务自定义设计器组件与属性控件，通过 `createOpenloomApp({ designer })` 注册。不要在业务侧深路径 import 内部实现：包的 `exports` 只提供主入口、`index.css`、`styles/var.scss`、`typings`、`deps-check`、`online-vue-worker`、`package.json` 这些子路径。

```ts
createOpenloomApp({
  env: { ...import.meta.env },
  designer: {
    components: [
      {
        // 自定义组件类型必须以 x- 开头
        config: { type: "x-my-widget" /* ComponentConfigModel */ },
        // 渲染器：可为组件本体或懒加载函数（懒加载会被包成 defineAsyncComponent）
        renderer: () => import("./MyWidgetRenderer.vue"),
        // 表单类组件（config.defaultSchema.input === true）必须声明，且必须含 "disabled"
        respondsTo: ["disabled"]
      }
    ],
    propEditors: [
      // 属性编辑控件类型也必须以 x- 开头
      { type: "x-my-widget-config", editor: () => import("./MyWidgetConfigEditor.vue") }
    ]
  }
});
```

启动期强校验（失败直接抛错阻断启动，不会静默降级）：

- 自定义组件与属性控件的 `type` 必须以 `x-` 开头。
- 禁止与内置组件冲突，禁止重复注册。
- 禁止半注册：`platform` 含 `pc` 时必须提供 `renderer`；含 `mobile` 时 `mobileRenderer` / `renderer` 至少一个。
- 表单类组件必须声明 `respondsTo` 且包含 `disabled`；合法值只有 `disabled` / `readonly` / `loading`。
- `propConfigs` / `styleConfigs` 里引用的属性控件必须已经注册。
- 渲染器用懒加载时，业务组件 chunk 会留在业务构建产物里。

完整开发指南见首个接入项目的 `doc/CUSTOM_COMPONENT_GUIDE.md`（不在本仓）。

---

## 二、应用初始化配置 `OpenloomOptions`

`OpenloomOptions` 就是 `createOpenloomApp()` 的**入参对象**。`createOpenloomApp` 是业务项目启动框架的唯一入口（负责安装组件、路由、Pinia、权限、axios、根组件），`OpenloomOptions` 则是在启动时告诉框架：业务 env 从哪来、业务页面在哪、品牌和主题长什么样、首页去哪个地址、要注册哪些设计器扩展。

**只有 `env` 必填**，其余全部可选；不传的项走框架默认值。完整示例如下（覆盖所有字段）：

```ts
import { createOpenloomApp } from "@open-loom.com/web-framework";
import logoUrl from "@/assets/logo.svg";
import { designerExtensions } from "@/designer";

createOpenloomApp({
  // 必填：业务 env
  env: { ...import.meta.env },

  // 版本号：用于请求头 codeVersion 与版本更新提示
  versionNumber: __APP_INFO__.versionNumber,

  // 业务私有静态路由（仅 PC）
  staticRoutes: [
    {
      path: "/report",
      name: "/report",
      component: () => import("@/views/report/index.vue"),
      meta: { title: "统计报表" }
    }
  ],

  // 业务页面组件表
  pageComponents: import.meta.glob("@/views/**/*.vue"),

  // 可插拔功能模块（独立 npm 包）：并入页面映射、静态路由与安装钩子
  modules: [],

  // 业务 SVG 图标（?raw 产物），与框架内置图标合并，同名业务覆盖框架
  svgIcons: import.meta.glob("@/assets/svgs/**/*.svg", { query: "?raw", import: "default", eager: true }),

  // 品牌与持久化
  brand: {
    persistPrefix: "myapp-",
    fallbackTitle: "XX 管理平台",
    logo: logoUrl,
    loginImage: "/login-left.png",
    homeImage: "/welcome.png"
  },

  // 主题主色
  theme: { primary: "#1677ff" },

  // 首页地址
  homeUrl: "/dashboard",

  // 设计器扩展
  designer: designerExtensions,

  // 数据处理流自定义节点与属性控件
  dataFlow: dataFlowExtensions,

  // 打印模板自定义公式
  printFormulas: []
}).then(app => app.mount("#app"));
```

### 字段总表

| 字段 | 类型 | 必填 | 默认值 | 作用 |
|---|---|---|---|---|
| `env` | `Record<string, any>` | 是 | 无 | 业务 env 桥；传 `{ ...import.meta.env }` |
| `versionNumber` | `number` | 否 | `0` | 构建版本号；请求头 `codeVersion` 与版本更新比对 |
| `staticRoutes` | `RouteRecordRaw[]` | 否 | `[]` | 业务静态路由，追加在框架静态路由后，仅 PC |
| `pageComponents` | `Record<string, () => Promise<Component>>` | 否 | `{}` | 业务页面组件表；键为 `/src/views/xxx.vue` |
| `modules` | `OpenloomModule[]` | 否 | `[]` | 可插拔功能模块：并入页面映射、静态路由与安装钩子 |
| `svgIcons` | `Record<string, string>` | 否 | 无 | 业务 SVG 图标表（glob 的 `?raw` 产物），同名覆盖框架内置 |
| `brand.persistPrefix` | `string` | 否 | `"openloom-"` | pinia 持久化 localStorage key 前缀 |
| `brand.fallbackTitle` | `string` | 否 | `"Openloom"` | 后端标题未加载时的兜底标题 |
| `brand.logo` | `string` | 否 | 包内置图 | 登录页与布局左上角共用的系统 logo |
| `brand.loginImage` | `string` | 否 | 包内置图 | PC 登录页左侧插图 |
| `brand.homeImage` | `string` | 否 | 包内置图 | 首页欢迎插图 |
| `theme.primary` | `string` | 否 | 生产环境 `#2C5EBB`，其余 `#7764ED` | 主题主色 |
| `homeUrl` | `string` | 否 | `"/home/index"` | 首页地址 |
| `designer` | `DesignerExtensions` | 否 | 不注册 | 设计器自定义组件与属性控件 |
| `dataFlow` | `DataFlowExtensions` | 否 | 不注册 | 数据处理流自定义画布节点与属性控件 |
| `printFormulas` | `PrintFormulaDefinition[]` | 否 | 不注册 | 打印模板自定义公式（与内置 SUM/COUNT/AVG/MIN/MAX 同表） |

### 字段说明与示例

#### `env`（必填）

框架运行所需的全部环境变量。必须整体传入，不能只传个别键：

```ts
env: { ...import.meta.env }
```

不要写成 `env: { VITE_API_URL: import.meta.env.VITE_API_URL }`——`MODE` 等键也会被框架读取，漏传会导致默认主题、版本检查等行为异常。键清单见 1.3。

#### `versionNumber`

一个递增的构建版本号（通常用构建时间戳）。它会：

- 放进请求头 `codeVersion`，后端可据此判断前端版本；
- 在非 dev 环境与后端记录的版本比对，落后时弹强提醒刷新。

```ts
// vite.config.ts 里生成，再通过 define 注入
const versionNumber = Number(dayjs().format("YYYYMMDDHHmmss"));
```

```ts
// main.ts 里传入
versionNumber: __APP_INFO__.versionNumber
```

不传时默认 `0`，版本更新提示将失去意义。

#### `staticRoutes`

业务自己的静态路由，追加在框架静态路由之后。只在 PC 端注册：

```ts
staticRoutes: [
  {
    path: "/report",
    name: "/report",
    component: () => import("@/views/report/index.vue"),
    meta: { title: "统计报表", isKeepAlive: true }
  }
]
```

适用于"不需要走菜单权限配置的固定页面"。菜单里的页面不要重复放这里，走 1.8 的 `pageComponents` 即可。

#### `pageComponents`

业务页面组件表，通常就是一行 glob：

```ts
pageComponents: import.meta.glob("@/views/**/*.vue")
```

框架用菜单里配置的组件路径（如 `system/user/index`）拼成 `/src/views/system/user/index.vue` 去查表，查表顺序是「业务 → 可插拔模块 → 包内内置 views」。因此：

- glob 的根必须是业务 `src/views`，否则键不匹配；
- 业务页面文件名/目录要与菜单配置一致；
- 业务页面优先，可以覆盖模块与包内同名页面；模块之间后注册者优先。

#### `brand`

品牌与本地持久化配置，全部可选：

```ts
brand: {
  // 同源部署多个 openloom 应用时，用它隔离 localStorage；首屏 loading 读取的 key 也要同步
  persistPrefix: "myapp-",
  // 后端系统标题没加载出来时，登录页显示的标题
  fallbackTitle: "XX 管理平台",
  // 登录页与布局左上角共用；传 import 的 URL 或 public 路径
  logo: logoUrl,
  // PC 登录页左侧插图
  loginImage: "/login-left.png",
  // 首页欢迎插图
  homeImage: "/welcome.png"
}
```

不传的图片项使用包内置图，图片按 `object-fit: contain` 显示，不会变形。

#### `theme`

主题主色：

```ts
theme: { primary: "#1677ff" }
```

不传时按业务 `MODE` 取默认值（生产环境 `#2C5EBB`，其余 `#7764ED`）。运行时也可通过 `--el-color-primary` CSS 变量覆盖，见 1.7。

#### `homeUrl`

登录后首页地址：

```ts
homeUrl: "/dashboard"
```

默认 `"/home/index"`（包内置首页）。改成业务页面时，确保该页面已在 `pageComponents` 里或已配置菜单路由。

#### `designer`

设计器自定义扩展，结构、约束与示例见 1.9。不扩展时删除该字段。

#### `modules`

可插拔功能模块（独立 npm 包，如 `@open-loom.com/db-client`），每个模块可提供页面映射、静态路由与安装钩子：

```ts
modules: [
  {
    name: "dbclient",
    pageComponents: import.meta.glob("@open-loom.com/db-client/src/views/**/*.vue"),
    staticRoutes: [],
    // 路由就绪后执行：注册全局组件/指令等
    setup: app => app.component("DbIcon", DbIcon)
  }
]
```

页面映射与业务 `pageComponents` 同名时业务优先，模块之间后注册者优先；`setup` 在路由创建并安装后执行。

#### `svgIcons`

业务 SVG 图标表，通常由 glob 的 `?raw` 产物生成；与框架内置 SVG 合并，同名（相对路径）业务覆盖框架。注册后按 `svg:<相对路径去掉 .svg>` 使用。

#### `dataFlow`

数据处理流自定义节点与属性控件，结构与校验规则与设计器扩展同口径：

```ts
dataFlow: {
  nodes: [
    {
      type: "df-x-hcmSample", // 渲染键必须以 df-x- 开头
      nodeType: "biz:hcm:sample", // 对应后端节点类型，必须以 biz: 开头
      config: { label: "人事取样", group: "process" },
      renderer: () => import("./HcmSampleNode.vue")
    }
  ],
  propertyEditors: [{ type: "x-hcm-config", editor: () => import("./HcmConfigEditor.vue") }]
}
```

`nodeType` 必须由后端注册同名 `biz:` 节点；属性面板仍由后端 `/dataflow/nodeTypes` 下发的 `propertySchema` 驱动，前端只负责渲染。启动期校验：`df-x-` 前缀、`biz:` 分段、禁止重复注册、属性控件禁止撞内置类型。

#### `printFormulas`

打印模板自定义公式，与内置 `SUM/COUNT/AVG/MIN/MAX` 同表注册，设计器「插入公式」下拉自动出现：

```ts
printFormulas: [
  {
    name: "PROMOTE",
    label: "促销价",
    description: "按原价乘折扣系数计算促销价",
    params: [
      { name: "原价", desc: "明细字段路径，如 items.price", example: "items.price" },
      { name: "折扣系数", desc: "0~1 之间的小数", example: "0.8" }
    ],
    example: "=PROMOTE(items.price, 0.8)",
    evaluate: args => Number(args[0]) * Number(args[1])
  }
]
```

启动期强校验：名称格式（`^[A-Za-z][A-Za-z0-9_]{0,31}$`）、禁止与内置/已注册函数撞名、`label`/`description`/`params` 必填，缺失直接抛错阻断启动。

---

## 三、模块边界

**进包**：api、ai、stores、routers、layouts、components（含 designer 低代码设计器、WorkflowEditor、DataFlowEditor、ProTable、Monaco/ECharts/RichText 等）、directives/enums/hooks/utils/config、views（login/home/platform/system/mobile）、styles/assets/typings。

**留业务项目**：

- `views/demo`、hikvision 四件套（组件 + public 资源 + API + typings）
- 业务页面 `src/views/**`、业务 API、业务组件
- 项目身份：`package.json` name、`.env*`、`favicon`
- 业务静态路由（如需要）与 `src/designer/`（自定义设计器扩展 demo）
- `doc/CUSTOM_COMPONENT_GUIDE.md` 等业务侧接入文档

判断口诀：改底座组件、系统管理页面、axios 行为、设计器、登录/布局 → 改框架仓并出包；改单个业务页面/业务接口 → 只改业务仓。拿不准就看改动是否只影响单个业务页面。

---

## 四、依赖一致性检查（deps-check）

用途：防止业务仓与框架包的依赖声明漂移（典型症状：业务升级了 element-plus，框架还按旧版本编译，运行时样式/行为异常）。

检查集合 = 框架全部 `peerDependencies` + 框架与业务重名的 `dependencies`；判定标准是两侧声明能否解析到同一版本（`^` / `~` / 精确版本的区间有交集即通过）。**仅警告，不阻断构建**。

两种挂法可同时使用：

```jsonc
// package.json：每次 install 后执行（husky 可选）
{ "scripts": { "prepare": "husky && openloom-deps-check" } }
```

```ts
// vite.config.ts：dev/build 启动时执行
import { openloomDepsCheckPlugin } from "@open-loom.com/web-framework/deps-check";
plugins: [openloomDepsCheckPlugin()]
```

> 框架源码直连（`VITE_FW_SRC`）时请传框架源码仓根目录：`openloomDepsCheckPlugin({ frameworkRoot: fw.root })`，否则检查器默认读取已安装框架包自身的 `package.json`，与源码仓版本不一致时会误报。

---

## 五、目录结构

| 路径 | 职责 |
|---|---|
| `src/index.ts` | 包公共出口：样式统一入口、createOpenloomApp、http、Designer/PageRenderer/WorkflowEditor、DataFlowEditor 扩展契约、Monaco SQL 语言服务、AI 框架、stores/hooks/utils/config/enums/router |
| `src/install.ts` | `createOpenloomApp`：注入 env、注册设计器/数据流/打印公式/SVG 扩展、按 UA 选 PC/移动根组件、安装 Vant/EP/Pinia/路由/指令 |
| `src/options.ts` | `OpenloomOptions` 接入配置契约 |
| `src/pcApp.vue` / `src/mobileApp.vue` | PC / 移动端根组件 |
| `src/ai` | AI 生成框架通用层（场景注册见 `ai/scenes`，由使用方按需引入） |
| `src/api` | axios 实例、拦截器、接口层（platform/system） |
| `src/components` | 通用组件 + `designer`（低代码设计器）+ `WorkflowEditor`（LogicFlow 工作流设计器）+ `DataFlowEditor`（数据处理流编辑器）+ `MonacoEditor` |
| `src/config` | 全局常量、env 桥 `getEnv/setEnv`、品牌资源、版本号、图标库、nprogress |
| `src/deps-check` | 依赖一致性检查器（独立子入口 / bin） |
| `src/directives` | 全局指令（auth/copy/draggable/waterMarker 等） |
| `src/enums` | HTTP 相关枚举 |
| `src/hooks` | useTable / useSelection / useDownload / useTheme / useTime 等 |
| `src/layouts` | PC 与移动端布局 |
| `src/routers` | 路由创建、守卫、动态菜单、移动端动态路由、页面组件表 |
| `src/stores` | 8 个 pinia store（auth/dept/global/keepAlive/notice/post/tabs/user） |
| `src/styles` | 全局 SCSS（reset/common/var/element/主题） |
| `src/typings` | 全局类型入口 `index.d.ts` 与 platform/system 声明 |
| `src/utils` | 通用工具、消息封装、adSSO、文件上下文等 |
| `src/views` | 内置页面：home、login、platform、system、mobile（移动端流程详情/通知详情/我的）；`system/dypage` 是动态页面的运行时壳 |

设计器目录补充：`designer/materials`（渲染器，PC 与 mobile 两套）、`designer/panels`（属性/事件/样式面板）、`designer/extension`（自定义扩展注册）、`designer/renderer`（运行时 `PageRenderer`）。`designer/route.ts` 只是参考路由，包内未挂载。

---

## 六、开发、测试与出包

### 脚本

| 命令 | 说明 |
|---|---|
| `pnpm install` | 安装依赖 |
| `pnpm type:check` | `vue-tsc --noEmit --skipLibCheck`（仅在不构建、只要类型结论时单独跑） |
| `pnpm build` | 清空 dist → 物化框架声明并刷新在线组件类型清单 → `vite build` → `vue-tsc` 产出 d.ts → `tsc` 编译 deps-check → `fix-dts-paths` 改写 d.ts 别名 → 构建 online-vue-worker |
| `pnpm test` | vitest；`pretest` 先同步/校验字段权限与数据流属性规则两份共享用例哈希 |
| `pnpm release` | **正式出包命令**：前后端接口契约检查（设置 `OPENLOOM_PLAN_FILE` 时先跑方案核销）→ `pnpm pack`（完整构建）→ 清理仓根其它版本的 tgz → 发布到 `publishConfig.registry` |
| `pnpm publish:tgz` | 只上传：把仓根 mtime 最新的 tgz 发布到发布仓，不重新打包；可 `pnpm publish:tgz -- <文件>` 指定 |
| `pnpm pack` | 本地调试出包：自动触发 `prepack`（即 `pnpm build`），产出 tgz；仅用于本地核对产物，**正式出包必须用 `pnpm release`**（`postpack` 会提醒未上传不算交付） |
| `pnpm run prepack` | **只构建，不出包**。不要拿它当打包命令（最后一步会构建 `dist/online-vue-worker.js`） |
| `pnpm delivery:status` | 交付三态查询：本地 tgz / 发布仓 shasum 与本地是否一致 / 业务仓实装版本；可加 `-- <业务仓目录>` |
| `pnpm verify:contract` | 前后端接口契约检查：`src/api` 里调用的每条路径都必须能在后端 `@Mapping` 中找到 |
| `pnpm verify:plan` | 方案核销门禁：`pnpm verify:plan -- <方案文件>`，按「核销清单」逐条机械验证证据 |

### 测试说明

- `pretest` 执行两个同步脚本，都通过环境变量 `OPENLOOM_BACKEND_DIR` 定位后端仓根目录；脚本内不含任何机器相关路径，未设置该变量时退化为校验已提交副本与已提交哈希是否自洽。
- 字段权限用例：真源 `core/src/test/resources/field-perm-cases.json`，副本与 `.sha256` 在 `src/components/ConditionGroupEditor/__tests__/`。
- 数据流属性规则用例：真源 `core/src/test/resources/dataflow/property-rules-cases.json`，副本与 `.sha256` 在 `src/components/DataFlowEditor/__tests__/`。
- 改后端用例后分别执行 `node scripts/sync-field-perm-cases.mjs --update` 与 `node scripts/sync-property-rules-cases.mjs --update` 同步并提交。
- 无独立 vitest 配置文件，复用 `vite.config.ts`；测试文件分布在各 `__tests__` 目录。

```bash
# 需要比对后端真源时（不设置则只校验副本自洽）
OPENLOOM_BACKEND_DIR=<openloom 后端仓根目录> pnpm test
```

### 出包流程（每次改框架必走）

```bash
# 1. 实时读取当前版本并 +1 后写入 package.json（重出包不升版本是红线，仅末位递增即可）

# 2. 动了求值/校验类逻辑先跑单测（构建已含 vue-tsc 类型检查，出包前不要单独再跑 type:check）
pnpm test

# 3. 正式出包：接口契约检查 → 完整构建 → 产出 tgz → 发布 → 清理其它版本的 tgz
pnpm release

# 4. 核验产物
#    - tgz 内 package.json 的 version 是新版本
#    - dist/types 下无残留 "@/" 说明符
#    - dist/index.js 与上一版 chunk hash 有变化
```

5. 用 `pnpm delivery:status -- <业务仓目录>` 核对交付三态：tgz 已生成、发布仓 `dist.shasum` 与本地 sha1 一致、业务仓已装新版本。

6. 业务仓升级依赖并验证（按该仓既有约定：openloom-web 用版本号，使用 `file:` 的仓保持相对路径，改完 `pnpm install` 同步 lockfile）：

```bash
pnpm add @open-loom.com/web-framework@x.y.z
pnpm type:check
# 然后手测主流程：登录 → 菜单动态路由 → 列表 CRUD → 设计器 → 工作流 → 通知/水印/主题
```

7. 上传由 `pnpm release` 自动完成，无需手工发布；凭据由 npm 从与 `publishConfig.registry` 匹配的配置（`~/.npmrc` 的 `_authToken` / `_auth`）读取，脚本本身不保存账号信息。

### 构建产物

- `dist/index.js` + 按需 chunk；`dist/index.css`（单一 CSS）；`dist/types/**/*.d.ts`；`dist/deps-check/index.js`；`dist/online-vue-worker.js`。
- `src/styles`、`src/typings` 随包源码发布，供 `styles/var.scss` 与 `typings` 子路径使用；在线组件编辑器的 Volar 声明清单源码也在 `files` 内。

---

## 七、开发约束（改框架代码必读）

1. **包内禁止直接读 `import.meta.env.VITE_*`**：一律 `getEnv("VITE_XXX")`。lib mode 会把包自身 env 冻结；一旦漏用，业务运行时拿到的是 `undefined`。`import.meta.env.DEV` 仅可用于开发期护栏。
2. **不要在模块顶层求值阶段读 env**：`setEnv` 发生在 `createOpenloomApp` 第一步；读取应处于运行期（axios 实例、router 均为懒创建）。
3. **`package.json` 禁止加 `sideEffects` 字段**：白名单会摇掉包内顶层注册副作用（设计器物料注册会被消除）。
4. **框架产物自身已压缩**（JS 用 oxc、CSS 用 lightningcss）；业务侧压缩由业务构建决定，必须用顶层 `build.minify`（`rolldownOptions.output.minify` 在 rolldown-vite 8 不生效）。
5. **Element Plus CSS 注入顺序不可挪**：样式统一入口是 `src/styles/entry.ts`（由 `src/index.ts` 与 `src/install.ts` 共同引入，顺序 reset → common → iconfont → EP 基础 → EP 暗色 → 覆盖层），挪进动态 chunk 会被 external 化并晚于 `index.css` 生效。
6. **单一 `index.css`**：`cssCodeSplit: false`，业务 `main.ts` 必须手动引入。
7. **自定义扩展 fail-fast**：`x-` 前缀、禁冲突/重复/半注册、表单组件 `respondsTo` 必含 `disabled`，违规在启动期直接抛错。
8. **重出包必须升版本**：npm 仓库同名版本不可复用，`pnpm release` 会因版本已存在而失败。

## 许可证

本项目基于 [Apache License 2.0](LICENSE) 开源。
