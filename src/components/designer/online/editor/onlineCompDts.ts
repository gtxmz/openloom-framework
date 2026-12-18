/**
 * 在线组件编辑器类型声明注入
 * <p>清单由 scripts/collect-online-comp-dts.mjs 在构建期从真实 vue 声明与 sdk.ts 生成，
 * 这里只负责一次性注册到 Monaco 的 TypeScript 语言服务，避免手写声明与依赖版本漂移。</p>
 */

import { typescript } from "@/components/MonacoEditor/monaco.typescript";
import { EDITOR_DTS_FILES } from "./generated/editorDts";

/** Vue SFC 编译器宏声明：宏由 compiler-sfc 消费，不在 vue 包的导出里，需单独声明才能推导返回值 */
const SFC_MACROS_DTS = `declare global {
  type EmitFnFromArray<T extends readonly string[]> = (event: T[number], ...args: any[]) => void;
  type EmitFnFromObject<T> = <K extends keyof T & string>(event: K, ...args: T[K] extends any[] ? T[K] : any[]) => void;

  function defineEmits<T extends readonly string[]>(emits: T): EmitFnFromArray<T>;
  function defineEmits<T extends Record<string, any[]>>(emits: T): EmitFnFromObject<T>;
  function defineEmits<T extends (...args: any[]) => any>(emits?: T): T;

  function defineProps<T = Record<string, any>>(): T;
  function defineProps<T = Record<string, any>>(props: T): T;

  function withDefaults<T, D extends Partial<T>>(props: T, defaults: D): T;
  function defineExpose(exposed?: Record<string, any>): void;
  function defineOptions(options?: Record<string, any>): void;
  function defineSlots<T = Record<string, any>>(): T;
  function defineModel<T = any>(name?: string, options?: Record<string, any>): T;
}

export {};
`;

/** 在线组件宿主上下文与子 schema 渲染器声明（运行时由 OnlineRenderer 下发） */
const ONLINE_HOST_DTS = `import "vue";

declare global {
  interface OnlineHostContext {
    /** 设计器拖入本组件的子组件原始 schema（扁平数组） */
    children: any[];
    /** 具名插槽声明的子组件 */
    slots: Record<string, any[]>;
    /** 当前渲染模式：设计态 / 预览 / 正式页面 */
    mode: "design" | "preview" | "render";
    /** 当前设备 */
    device: "pc" | "mobile";
    /** 组件操作 API（api.callMethod / getValue / setValue 等），设计态可能为 null */
    api: any;
    /** 调用已配置接口：callApi("接口ID", 参数) */
    callApi: ((apiId: string, params?: any) => Promise<any>) | null;
    /**
     * 文件上传上下文（宿主页面上传 upload 物料时下发）；
     * 传给 sdk.file.upload / sdk.file.remove / sdk.file.url 的第二参
     */
    uploadContext:
      | { type: "FLOW" | "BIZ_DATA" | "BIZ_DATA_DRAFT" | "PAGE"; id: string; modelId?: string; readonly?: boolean }
      | null;
    /** 动态页面 ID（AI 对话等页面级权限接口使用；设计器/非动态页面为 null） */
    pageId: string | null;
  }
}

declare module "vue" {
  export interface GlobalComponents {
    /** 渲染一个设计器子 schema；传 cell 时按动态行单元格语义绑定行数据 */
    SchemaCellRenderer: any;
    /**
     * 动态落区：设计态渲染可拖入区域，运行态按 schema.slots[zone] 递归渲染子组件。
     * 组件元数据需同时声明 dropZones（画布据此不再生成外部插槽区）。
     */
    SchemaDropZone: {
      /** 落区键，子组件存于 schema.slots[zone] */
      zone: string;
      /** 拖放白名单：generic=普通容器；toolbar=明细工具栏；column=明细列 */
      kind?: "generic" | "toolbar" | "column";
      /** 是否允许多个子组件（明细列通常传 false） */
      multiple?: boolean;
      /** 空态占位提示 */
      placeholder?: string;
      /** 明细行数据（运行态） */
      row?: Record<string, any>;
      /** 行索引（运行态） */
      rowIndex?: number;
      /** 全部行数据（运行态） */
      rows?: any[];
      /** 明细列字段（运行态） */
      field?: string;
      /** 运行态渲染前对子 schema 浅合并（如按单元格设置 disabled/readonly） */
      schemaPatch?: (schema: any) => any;
    };
  }
}

export {};
`;

/** 类型注入路径（只注册一次） */
const MACRO_DTS_PATH = "file:///node_modules/@open-loom.com/vue-sfc-macros/index.d.ts";
const HOST_DTS_PATH = "file:///node_modules/@open-loom.com/online-host/index.d.ts";

let injected = false;

/**
 * 注入在线组件编辑器的全部类型声明
 * <p>幂等；首次调用会配置 TS 编译器选项并注册 vue / SDK / 宏声明。</p>
 */
export function ensureOnlineCompDts(): void {
  if (injected) return;
  // monaco 0.57 起 TS 语言服务的入口从 languages.typescript 迁到顶层 typescript 命名空间
  const { typescriptDefaults, ScriptTarget, ModuleKind, ModuleResolutionKind } = typescript;
  typescriptDefaults.setCompilerOptions({
    ...typescriptDefaults.getCompilerOptions(),
    target: ScriptTarget.ESNext,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.NodeJs,
    allowNonTsExtensions: true,
    allowJs: true
  });
  for (const file of EDITOR_DTS_FILES) {
    typescriptDefaults.addExtraLib(file.content, `file://${file.path}`);
  }
  typescriptDefaults.addExtraLib(SFC_MACROS_DTS, MACRO_DTS_PATH);
  typescriptDefaults.addExtraLib(ONLINE_HOST_DTS, HOST_DTS_PATH);
  injected = true;
}

/** 供单测断言：生成的清单文件数（未注入时也返回静态长度） */
export function getEditorDtsFileCount(): number {
  return EDITOR_DTS_FILES.length;
}
