/**
 * 在线组件宿主上下文
 *
 * <p>OnlineRenderer 在渲染在线 SFC 时 provide 本上下文，
 * 供宿主内使用的框架组件（如 SchemaDropZone）读取当前组件的 schema、模式与设备。
 * Symbol 键只对框架内部可见，在线组件源码通过 `<SchemaDropZone>` 使用即可。</p>
 */
import type { ComputedRef, InjectionKey } from "vue";
import type { ComponentSchema } from "../types";

/** 在线组件宿主上下文 */
export interface OnlineHostDesignContext {
  /** 当前在线组件 schema（含 slots / props 的响应式引用） */
  schema: ComponentSchema;
  /** 当前渲染模式 */
  mode: "design" | "preview" | "render";
  /** 当前设备 */
  device: "pc" | "mobile";
}

/** 注入键：值用 computed 包一层，schema 替换时消费端自动更新 */
export const ONLINE_HOST_DESIGN_KEY: InjectionKey<ComputedRef<OnlineHostDesignContext>> = Symbol("onlineHostDesign");

/** 在线组件 props.__host —— 宿主下发给在线 SFC 的运行上下文 */
export interface OnlineHostProps {
  /** 默认插槽子组件 */
  children: ComponentSchema[];
  /** 头部插槽子组件（内置业务列表/流程中心的工具栏区） */
  headerChildren: ComponentSchema[];
  /** 头部右侧插槽子组件 */
  headerRightChildren: ComponentSchema[];
  /** 具名插槽 schema */
  slots: Record<string, any>;
  /** 渲染模式 */
  mode: "design" | "preview" | "render";
  /** 当前设备 */
  device: "pc" | "mobile";
  /** 组件 API（事件/方法里操作页面组件） */
  api: any;
  /** 接口调用能力 */
  callApi: any;
  /** 上传上下文（sdk.file 缺省取此处） */
  uploadContext: any;
  /** 表单级附件登记表（sdk.file.register* 使用） */
  fileRegistry: any;
  /** 动态页面 ID（非动态页面场景为空） */
  pageId?: string;
  /** 表单级禁用（el-form / van-form 的 disabled），字段型在线组件需据此只读 */
  formDisabled: boolean;
}

/** 宿主侧可提供的原始上下文 */
export interface OnlineHostSource {
  schema: ComponentSchema;
  mode?: OnlineHostProps["mode"];
  device: OnlineHostProps["device"];
  api?: any;
  callApi?: any;
  uploadContext?: any;
  fileRegistry?: any;
  /** 动态页面 ID（宿主侧可能拿到 null，组装时归一为 undefined） */
  pageId?: string | null;
  formDisabled?: boolean;
}

/** 组装 props.__host（纯函数，便于单测） */
export function buildOnlineHostProps(source: OnlineHostSource): OnlineHostProps {
  const { schema, mode = "render", device, api, callApi, uploadContext, fileRegistry, pageId, formDisabled } = source;
  return {
    children: schema.children ?? [],
    headerChildren: schema.headerChildren ?? [],
    headerRightChildren: schema.headerRightChildren ?? [],
    slots: schema.slots ?? {},
    mode,
    device,
    api: api ?? null,
    callApi: callApi ?? null,
    uploadContext: uploadContext ?? null,
    fileRegistry: fileRegistry ?? null,
    pageId: pageId ?? undefined,
    formDisabled: formDisabled === true
  };
}
