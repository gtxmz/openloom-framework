/**
 * 在线组件 Volar worker 入口
 * <p>由业务仓的 Monaco worker 装配以 `?worker` 打包：worker 内持有 TypeScript 与
 * Vue 官方语言服务，按 node_modules 布局挂载构建期收集的类型清单，
 * 为模板表达式、指令绑定与组件 props/slots 提供真实类型推导。</p>
 */

// 必须排在其它依赖之前：UMD 依赖在模块求值阶段就会用到全局 require
import "./requireShim";
import { createTypeScriptWorkerLanguageService } from "@volar/monaco/worker";
import { createVueLanguagePlugin, getDefaultCompilerOptions } from "@vue/language-core";
import { createVueLanguageServicePlugins } from "@vue/language-service";
import * as ts from "typescript";
import { create as createTypeScriptServicePlugin } from "volar-service-typescript";
import { URI } from "vscode-uri";
import { initialize } from "monaco-editor/editor/editor.worker";
import { VOLAR_DTS_FILES } from "../generated/volarDts";
import { createVolarFileSystem } from "./volarFs";

/** 主线程 createWebWorker 透传的编译配置 */
export interface VolarWorkerCreateData {
  compilerOptions?: ts.CompilerOptions;
  vueCompilerOptions?: Record<string, unknown>;
}

const asFileName = (uri: URI) => uri.path;
const asUri = (fileName: string) => URI.file(fileName);

initialize((ctx: any, createData?: VolarWorkerCreateData) => {
  // monaco 0.57 在 WebWorkerServer 构造期同步执行本工厂（webWorker.js 里
  // `this.requestHandler = requestHandlerFactory(this)`），而它提供的 getMirrorModels
  // 闭包引用着同一语句中尚未赋值的 worker 变量；Volar 创建语言服务时会同步读一次
  // mirror models，此时访问即抛 "Cannot access 'n' before initialization"。
  // 因此这里只返回转发壳，把语言服务的创建推迟到第一次 RPC 到达时——那是新消息，
  // monaco 侧变量早已完成赋值，读写 mirror models 安全。
  let service: any;
  let failure: unknown;
  const resolveService = () => {
    if (failure) throw failure;
    if (!service) {
      try {
        service = createLanguageService(ctx, createData);
      } catch (error) {
        // worker 抛错时主线程只拿到一个空的 error 事件，这里先把完整堆栈打进控制台便于定位
        failure = error;
        console.error("[online-volar] 语言服务初始化失败", (error as Error)?.stack ?? error);
        throw error;
      }
    }
    return service;
  };
  return new Proxy({} as Record<string, unknown>, {
    get(_target, key) {
      if (typeof key !== "string") return undefined;
      // 主线程/运行时可能探测 then 判断是否 Promise，不能触发初始化
      if (key === "then" || key === "toJSON") return undefined;
      const instance = resolveService();
      const value = instance[key];
      return typeof value === "function" ? value.bind(instance) : value;
    }
  });
});

function createLanguageService(ctx: any, createData?: VolarWorkerCreateData) {
  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: true,
    allowNonTsExtensions: true,
    esModuleInterop: true,
    skipLibCheck: true,
    strict: false,
    noEmit: true,
    jsx: ts.JsxEmit.Preserve,
    // 清单里没有 @types 目录，禁止 TS 自动探测，避免解析到不存在的包
    types: [],
    ...createData?.compilerOptions
  };
  const vueCompilerOptions = {
    ...getDefaultCompilerOptions(),
    ...createData?.vueCompilerOptions
  };

  return createTypeScriptWorkerLanguageService({
    typescript: ts,
    compilerOptions,
    workerContext: ctx,
    env: {
      workspaceFolders: [URI.file("/")],
      fs: createVolarFileSystem(VOLAR_DTS_FILES)
    },
    uriConverter: { asFileName, asUri },
    // @vue/language-* 依赖的 @volar/language-core 与 @volar/monaco 依赖的版本不同实例，
    // 声明层泛型不互通，运行期结构一致
    languagePlugins: [createVueLanguagePlugin(ts, compilerOptions, vueCompilerOptions as any, asFileName)] as any,
    // @vue/language-service 只提供 Vue 侧插件，TypeScript 语义能力（补全/悬浮/诊断，
    // 含 emit 事件名这类字面量联合补全）必须由 volar-service-typescript 补齐
    languageServicePlugins: [
      // jade 分支的 vue-template 插件会拉起 volar-service-pug，而该包在浏览器端是空实现
      // （create() 返回 {}，没有 provide），@vue/language-service 却无条件读
      // provide["html/languageService"]，会让整个语言服务初始化抛错；在线组件只支持 html 模板
      ...createVueLanguageServicePlugins(ts).filter(plugin => plugin.name !== "vue-template (jade)"),
      ...createTypeScriptServicePlugin(ts)
    ] as any
  });
}
