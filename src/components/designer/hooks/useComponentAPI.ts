import type { InjectionKey } from "vue";
import { h } from "vue";
import type { ComponentSchema, PageSchema, DeviceType } from "../types";
import type { RuntimeStates } from "./useRuntimeState";
import { getRuntimeState, setRuntimeState, getComponentInstance } from "./useRuntimeState";
import { JSError } from "@/typings/errorType";
import type { MessageOptions, NotificationOptions } from "element-plus";
import { showToast, showConfirmDialog, showDialog, showNotify, Field } from "vant";
import { VANT_Z_INDEX, resolveVantTeleport } from "../materials/mobile/vantLayer";

/**
 * 组件 API 上下文（由 ComponentRenderer provide，子组件 inject）
 * 用于 DynamicRowsRenderer 等子组件获取 componentAPI 和 callApi
 */
export interface ComponentAPIContext {
  componentAPI: ComponentAPI | undefined;
  callApi: ((apiId: string, params?: any) => Promise<any>) | undefined;
}

export const COMPONENT_API_KEY: InjectionKey<ComponentAPIContext> = Symbol("componentAPI");

/**
 * 组件操作 API 接口
 * 在自定义事件函数中通过 api 参数访问，用于读取/操作页面中的组件
 */
export interface ComponentAPI {
  /** 获取组件当前值（优先读取运行时状态，回退到 formData） */
  getValue(componentId: string): any;
  /** 设置组件值（更新 formData，同时标记运行时状态） */
  setValue(componentId: string, value: any): void;
  /** 设置组件只读状态（运行时状态，不修改 schema） */
  setReadonly(componentId: string, readonly: boolean): void;
  /** 设置组件禁用状态（运行时状态，不修改 schema） */
  setDisabled(componentId: string, disabled: boolean): void;
  /** 设置组件显示/隐藏（运行时状态，不修改 schema） */
  setVisible(componentId: string, visible: boolean): void;
  /** 设置组件加载状态（运行时状态，不修改 schema） */
  setLoading(componentId: string, loading: boolean): void;
  /** 通用属性设置（运行时状态，不修改 schema，优先级低于专用方法） */
  setProp(componentId: string, prop: string, value: any): void;
  /** 获取组件 schema 对象 */
  getSchema(componentId: string): ComponentSchema | null;
  /** 读取组件属性（优先运行时状态，回退到 schema.props） */
  getProp(componentId: string, propName: string): any;
  /** 调用组件暴露的方法（如 play/pause/stop 等） */
  callMethod(componentId: string, methodName: string, ...args: any[]): any;
  /**
   * 滚动定位到组件（通过组件实例注册表查找 DOM）
   * 重复组件（动态行/卡片列表/循环容器内）使用复合键 `${容器ID}_${行索引}_${组件ID}`，
   * 负索引 -N 表示倒数第 N 行（-1 为最后一行）
   * options 不传时等同 scrollIntoView(true)（滚动到元素顶部）
   */
  scrollTo(id: string, options?: ScrollIntoViewOptions): void;

  /**
   * 消息提示（支持链式调用 api.message.success / warning / info / error）
   * PC 端使用 ElMessage，移动端自动切换为 Vant Toast
   */
  message: {
    (msg: string | MessageOptions): void;
    success(msg: string | MessageOptions): void;
    warning(msg: string | MessageOptions): void;
    info(msg: string | MessageOptions): void;
    error(msg: string | MessageOptions): void;
    closeAll(): void;
  };

  /** 对话框（alert / confirm / prompt），PC 端使用 ElMessageBox，移动端自动切换为 Vant Dialog */
  dialog: {
    /** 确认对话框，返回 Promise<boolean>（确认=true，取消=false） */
    confirm(message: string, title?: string): Promise<boolean>;
    /** 输入对话框，返回用户输入内容（取消则 reject） */
    prompt(message: string, title?: string): Promise<string>;
    /** 提示对话框 */
    alert(message: string, title?: string): Promise<void>;
  };

  /** 通知（PC 端 ElNotification / 移动端 Vant Notify 封装，支持标题+内容，可自动关闭） */
  notify: {
    /** 普通通知（传入完整配置对象） */
    (options: Partial<NotificationOptions>): void;
    /** 成功通知，title 可选（默认“成功”） */
    success(msg: string, title?: string): void;
    /** 警告通知，title 可选（默认“警告”） */
    warning(msg: string, title?: string): void;
    /** 信息通知，title 可选（默认“信息”） */
    info(msg: string, title?: string): void;
    /** 错误通知，title 可选（默认“错误”） */
    error(msg: string, title?: string): void;
    /** 关闭所有通知 */
    closeAll(): void;
  };
}

/* ─── 安全防护：执行令牌机制 ─── */
let activeToken: symbol | null = null;

// 事件执行期间包装全局定时器：使 setTimeout/setInterval 回调自动恢复执行令牌，
// 支持 setTimeout(() => api.xxx(), 1000) 等延迟调用场景（回调执行时事件函数可能已返回、令牌已失效）
const originalSetTimeout: typeof setTimeout = globalThis.setTimeout.bind(globalThis);
const originalSetInterval: typeof setInterval = globalThis.setInterval.bind(globalThis);
/** 定时器包装深度：嵌套事件执行时防止提前还原（外层事件仍在执行） */
let timerWrapDepth = 0;

/** 包装定时器回调：执行前恢复注册时刻的执行令牌（若令牌存在） */
function wrapTimerCallback(handler: (...args: any[]) => void): (...args: any[]) => void {
  const captured = activeToken;
  return (...args: any[]) => {
    if (captured) activeToken = captured;
    return handler(...args);
  };
}

/**
 * 激活执行上下文，返回令牌（事件执行前调用）
 * 同时包装全局 setTimeout/setInterval：事件执行期间注册的定时器，
 * 其回调在令牌失效后仍可正常使用 api（回调执行前自动恢复令牌）
 */
export function activateExecution(): symbol {
  const token = Symbol("execution");
  activeToken = token;
  if (timerWrapDepth === 0) {
    globalThis.setTimeout = ((handler: (...args: any[]) => void, ms?: number, ...args: any[]) =>
      originalSetTimeout(wrapTimerCallback(handler), ms, ...args)) as typeof setTimeout;
    globalThis.setInterval = ((handler: (...args: any[]) => void, ms?: number, ...args: any[]) =>
      originalSetInterval(wrapTimerCallback(handler), ms, ...args)) as typeof setInterval;
  }
  timerWrapDepth++;
  return token;
}

/**
 * 停用执行上下文（事件执行后调用，令牌立即失效）
 * 所有嵌套事件执行结束后还原全局定时器
 */
export function deactivateExecution(token: symbol): void {
  timerWrapDepth = Math.max(0, timerWrapDepth - 1);
  if (timerWrapDepth === 0) {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.setInterval = originalSetInterval;
  }
  if (activeToken === token) {
    activeToken = null;
  }
}

function assertExecution(): void {
  if (!activeToken) {
    throw new JSError("api 对象只能在事件处理函数内部使用");
  }
}

/**
 * 同步捕获当前执行令牌，供异步场景在 await 之前调用。
 * 返回 null 表示当前不在事件处理函数内部。
 */
export function captureToken(): symbol | null {
  return activeToken;
}

/**
 * 包装 Promise，使 .then() 链在回调执行时自动恢复令牌。
 * 解决用户写 api.dialog.confirm(...).then(() => api.xxx()) 时令牌已失效的问题。
 *
 * 重要：必须在 await 之前调用 captureToken() 捕获令牌，然后在 await 之后使用捕获的令牌调用本函数。
 *
 * @param promise 要包装的 Promise
 * @param capturedToken 由 captureToken() 同步捕获的令牌
 */
export function chainWithToken<T>(promise: Promise<T>, capturedToken: symbol | null): Promise<T> {
  if (!capturedToken) return promise;
  return promise.then(
    result => {
      activeToken = capturedToken;
      return result;
    },
    error => {
      activeToken = capturedToken;
      throw error;
    }
  );
}

/**
 * 在带执行令牌的上下文中执行回调（供自定义校验函数等非事件入口使用）
 *
 * 执行期间激活令牌，结束后失效；若外层已存在令牌（如在事件代码中触发 form.validate()），
 * 结束时恢复外层令牌，避免把外层执行上下文提前清空。
 * @param fn 需要执行的函数，可返回 Promise
 */
export async function runWithExecution<T>(fn: () => T | Promise<T>): Promise<T> {
  const previousToken = activeToken;
  const token = activateExecution();
  try {
    return await fn();
  } finally {
    deactivateExecution(token);
    if (previousToken) activeToken = previousToken;
  }
}

/**
 * 在组件树中递归查找组件
 */
function findComponentById(id: string, components: ComponentSchema[]): ComponentSchema | null {
  for (const comp of components) {
    if (comp.id === id) return comp;
    // 插槽子组件（表单标签区 / 表格头部·业务列表工具栏 / 底部区）同样参与查找，
    // 否则 api.setDisabled、api.getSchema 等状态类 API 无法定位插槽内组件
    for (const key of ["labelChildren", "headerChildren", "headerRightChildren", "footerChildren", "children"] as const) {
      const list = comp[key];
      if (list?.length) {
        const found = findComponentById(id, list);
        if (found) return found;
      }
    }
  }
  return null;
}

/**
 * 按格式字符串解析值，提取各 token 及其对应的字符串值
 * 返回 null 表示解析失败（格式不匹配）
 */
function parseByFormat(format: string, value: string): Array<{ token: string; value: string }> | null {
  const TOKENS = [
    "YYYY",
    "YY",
    "MM",
    "M",
    "DD",
    "dd",
    "D",
    "d",
    "HH",
    "hh",
    "H",
    "h",
    "mm",
    "m",
    "ss",
    "s",
    "SSS",
    "SS",
    "S",
    "A",
    "a"
  ];
  const result: Array<{ token: string; value: string }> = [];
  let fi = 0;
  let vi = 0;

  while (fi < format.length && vi <= value.length) {
    let matchedToken = "";
    for (const t of TOKENS) {
      if (format.startsWith(t, fi)) {
        matchedToken = t;
        break;
      }
    }

    if (matchedToken) {
      fi += matchedToken.length;
      // 查找下一个 token 的位置，确定当前值的结束位置
      let nextLiteral = "";
      let tempFi = fi;
      while (tempFi < format.length) {
        let foundToken = false;
        for (const t of TOKENS) {
          if (format.startsWith(t, tempFi)) {
            foundToken = true;
            break;
          }
        }
        if (foundToken) break;
        nextLiteral += format[tempFi];
        tempFi++;
      }

      let endIndex: number;
      if (nextLiteral.length === 0) {
        endIndex = value.length;
      } else {
        endIndex = value.indexOf(nextLiteral, vi);
        if (endIndex === -1) return null;
      }

      result.push({ token: matchedToken, value: value.substring(vi, endIndex) });
      vi = endIndex;
    } else {
      // 分隔符：必须在值中精确匹配
      if (vi >= value.length || format[fi] !== value[vi]) return null;
      fi++;
      vi++;
    }
  }

  if (fi !== format.length || vi !== value.length) return null;
  return result;
}

/**
 * 对解析后的日期/时间字段进行语义范围校验
 */
function validateDateTimeValue(parsed: Array<{ token: string; value: string }>): boolean {
  let year = 0;
  let month = 0;

  for (const { token, value } of parsed) {
    const num = parseInt(value, 10);
    switch (token) {
      case "YYYY":
      case "YY":
        if (isNaN(num) || num < 0) return false;
        year = num;
        break;
      case "MM":
      case "M":
        if (isNaN(num) || num < 1 || num > 12) return false;
        month = num;
        break;
      case "DD":
      case "dd":
      case "D":
      case "d": {
        if (isNaN(num) || num < 1) return false;
        // 根据月份和年份确定最大天数
        const maxDays = month > 0 ? new Date(year || 2000, month, 0).getDate() : 31;
        if (num > maxDays) return false;
        break;
      }
      case "HH":
      case "H":
        if (isNaN(num) || num < 0 || num > 23) return false;
        break;
      case "hh":
      case "h":
        if (isNaN(num) || num < 1 || num > 12) return false;
        break;
      case "mm":
      case "m":
        if (isNaN(num) || num < 0 || num > 59) return false;
        break;
      case "ss":
      case "s":
        if (isNaN(num) || num < 0 || num > 59) return false;
        break;
      case "SSS":
      case "SS":
      case "S":
        if (isNaN(num) || num < 0) return false;
        break;
      case "A":
        if (!/^[AP]M$/.test(value)) return false;
        break;
      case "a":
        if (!/^[ap]m$/.test(value)) return false;
        break;
    }
  }
  return true;
}

/**
 * 校验值是否符合组件的格式要求（valueFormat）
 * 包含格式匹配和语义范围校验（如 12 小时制不允许 13、月份不允许 13 等）
 * 返回 true 表示校验通过，可以写入
 */
function validateValueFormat(comp: ComponentSchema, value: any): boolean {
  // 仅校验字符串值；null/undefined/数字等非字符串直接放行（清空、数值组件等场景）
  if (typeof value !== "string") return true;

  const type = comp.type;
  const format = comp.props?.valueFormat;

  // 没有配置 valueFormat 的组件不做校验
  if (!format) return true;

  // 仅对时间/日期选择器进行格式校验
  if (type === "timePicker" || type === "datePicker") {
    const validate = (v: string) => {
      const parsed = parseByFormat(format, v);
      if (!parsed) return false;
      return validateDateTimeValue(parsed);
    };
    // 范围选择器的值是数组，逐一校验每个元素
    if (Array.isArray(value)) {
      return value.every(v => typeof v !== "string" || validate(v));
    }
    return validate(value);
  }

  return true;
}

/**
 * 检查组件是否被锁定，如果是则提醒用户并返回 true
 * @param pageSchema 页面 Schema
 * @param componentId 组件 ID
 * @returns true 表示被锁定，应中断操作
 */
function checkComponentLocked(pageSchema: PageSchema, componentId: string): void {
  const comp = resolveComponentRef(componentId, pageSchema.components)?.schema;
  if (comp?.locked) {
    throw new JSError(`组件 "${comp.label || comp.id}" 已被锁定，不允许修改`);
  }
}

/** 重复渲染容器类型（动态行/卡片列表/循环容器），复合键仅对容器内组件生效 */
const REPEAT_CONTAINER_TYPES = ["dynamicRows", "cardList", "loopContainer"];

/**
 * 解析组件引用：支持普通组件 ID 与复合键 `${容器ID}_${行索引}_${组件ID}`。
 * 复合键用于定位动态行/卡片列表/循环容器内重复渲染的组件（如某一行操作列的按钮），
 * 行索引为负整数时表示倒数第 N 行（-1 最后一行、-2 倒数第二行，行数变化自动跟随）；
 * 与 callMethod/scrollTo 的复合键格式一致；解析失败返回 null
 */
function resolveComponentRef(
  componentId: string,
  components: ComponentSchema[]
): { schema: ComponentSchema; runtimeKey: string } | null {
  // 普通组件 ID：直接命中 schema 树
  const comp = findComponentById(componentId, components);
  if (comp) return { schema: comp, runtimeKey: componentId };

  // 复合键解析：从右往左拆出 组件ID、行索引、容器ID
  const idx1 = componentId.lastIndexOf("_");
  if (idx1 <= 0) return null;
  const schemaId = componentId.slice(idx1 + 1);
  const prefix = componentId.slice(0, idx1);
  const idx2 = prefix.lastIndexOf("_");
  if (idx2 <= 0) return null;
  const rowIndex = prefix.slice(idx2 + 1);
  const containerId = prefix.slice(0, idx2);
  // -1 表示当前最后一行，其余必须为非负整数
  if (!/^-?\d+$/.test(rowIndex)) return null;

  const schema = findComponentById(schemaId, components);
  const container = findComponentById(containerId, components);
  if (!schema || !container || !REPEAT_CONTAINER_TYPES.includes(container.type)) return null;
  // 复合键原样作为运行时状态存储键（与 schema.id 状态互相独立，互不覆盖）
  return { schema, runtimeKey: componentId };
}

/**
 * 将复合键中的负索引（-N 表示倒数第 N 行）解析为当前实际行索引（通过容器实例获取行数）。
 * 状态类 API 的 runtimeKey 原样使用负索引（读取端按行负索引动态合并）；
 * 实例类 API（callMethod/scrollTo）需要真实实例，须先解析为实际复合键。
 * 解析失败（空行/容器未挂载/越界）时原样返回，走调用方"实例未找到"报错路径
 */
function resolveNegativeRowInstanceId(componentId: string): string {
  const idx1 = componentId.lastIndexOf("_");
  if (idx1 <= 0) return componentId;
  const schemaId = componentId.slice(idx1 + 1);
  const prefix = componentId.slice(0, idx1);
  const idx2 = prefix.lastIndexOf("_");
  if (idx2 <= 0) return componentId;
  const rowIndex = prefix.slice(idx2 + 1);
  const containerId = prefix.slice(0, idx2);
  const n = Number(rowIndex);
  // 仅负整数（-1/-2...）需要换算；-0 与 0 等同正索引，直接原样
  if (!Number.isInteger(n) || n >= 0) return componentId;
  // 容器实例行数：动态行/卡片列表暴露 getValue()，循环容器暴露 data
  const container = getComponentInstance(containerId);
  const rows = container?.getValue?.() ?? container?.data;
  if (!Array.isArray(rows) || rows.length === 0) return componentId;
  const actualIndex = rows.length + n;
  if (actualIndex < 0 || actualIndex >= rows.length) return componentId;
  return `${containerId}_${actualIndex}_${schemaId}`;
}

/**
 * 查找组件引用（schema + 运行时状态存储键），找不到时抛出异常（中断后续代码执行）
 */
function resolveRefOrThrow(
  componentId: string,
  components: ComponentSchema[],
  methodName: string
): { schema: ComponentSchema; runtimeKey: string } {
  const ref = resolveComponentRef(componentId, components);
  if (!ref) {
    throw new JSError(`api.${methodName}：组件ID "${componentId}" 不存在`);
  }
  return ref;
}

/**
 * 查找组件，找不到时抛出异常（中断后续代码执行）
 */
function findOrThrow(componentId: string, components: ComponentSchema[], methodName: string): ComponentSchema {
  return resolveRefOrThrow(componentId, components, methodName).schema;
}

/* ─── Element Plus 动态导入缓存 ─── */
let elModule: typeof import("element-plus") | null = null;
function loadElementPlus() {
  if (!elModule) elModule = import("element-plus") as any;
  return elModule!;
}

/* ─── 移动端提示实现（Vant 4） ─── */

/** Vant 的 DialogOptions 类型声明缺少 zIndex 字段（组件 props 实际支持），本地扩展 */
type VantDialogOptions = Parameters<typeof showDialog>[0] & { zIndex?: number | string };

/** 提取消息文本（兼容字符串与配置对象两种传参） */
function extractMessageText(msg: string | MessageOptions): string {
  if (typeof msg === "string") return msg;
  const m = (msg as any)?.message;
  return m === null ? "" : String(m);
}

/** 提取消息显示时长（未指定时返回 undefined，由组件库默认值接管） */
function extractMessageDuration(msg: string | MessageOptions): number | undefined {
  if (typeof msg === "string") return undefined;
  return (msg as any)?.duration;
}

/** Vant 版 api.message（Toast）：success→success、error→fail、warning/info→text */
function vantToast(msg: string | MessageOptions, type?: "success" | "warning" | "info" | "error"): void {
  const message = extractMessageText(msg);
  const duration = extractMessageDuration(msg);
  const toastType = type === "success" ? "success" : type === "error" ? "fail" : "text";
  showToast({
    message,
    type: toastType,
    zIndex: VANT_Z_INDEX,
    teleport: resolveVantTeleport(),
    ...(duration === undefined ? {} : { duration })
  });
}

/** Vant 版输入对话框（Vant 无 prompt，用 ConfirmDialog + Field 组合实现，取消则 reject） */
async function vantPrompt(message: string, title?: string): Promise<string> {
  let inputValue = "";
  const dialogOptions: VantDialogOptions = {
    title: title || "提示",
    zIndex: VANT_Z_INDEX,
    teleport: resolveVantTeleport(),
    message: () =>
      h(Field, {
        label: message,
        modelValue: inputValue,
        autofocus: true,
        "onUpdate:modelValue": (v: string) => {
          inputValue = v;
        }
      })
  };
  await showConfirmDialog(dialogOptions);
  return inputValue;
}

/** Element Plus 通知类型 → Vant Notify 类型映射（info 无对应，映射为 primary） */
const NOTIFY_TYPE_MAP: Record<string, "primary" | "success" | "warning" | "danger"> = {
  success: "success",
  warning: "warning",
  info: "primary",
  error: "danger"
};

/** Vant 版通知（标题拼在内容前，类型映射到 Vant Notify 颜色） */
function vantNotify(msg: string, title: string, type?: "success" | "warning" | "info" | "error"): void {
  showNotify({
    type: type ? NOTIFY_TYPE_MAP[type] : "primary",
    message: `${title}：${msg}`,
    zIndex: VANT_Z_INDEX,
    teleport: resolveVantTeleport()
  });
}

/**
 * 创建组件操作 API
 * 在事件执行时注入到自定义函数的上下文中
 *
 * @param pageSchema 页面 Schema（响应式引用，用于查找组件）
 * @param formData 表单数据对象（响应式引用，用于读写组件值）
 * @param runtimeStates 运行时状态存储（不修改 schema，仅影响运行时行为）
 * @param setField 表单字段更新回调（用于触发 change 事件通知 PreviewDialog 等监听者）
 * @param getDevice 获取当前渲染设备的函数（mobile 时 message/dialog/notify 使用 Vant，否则 Element Plus）
 */
export function createComponentAPI(
  pageSchema: PageSchema,
  formData: Record<string, any>,
  runtimeStates: RuntimeStates | null,
  setField?: (field: string, value: any) => void,
  getDevice?: () => DeviceType
): ComponentAPI {
  /** 调用时刻判定是否移动端（每次调用实时取值，支持预览中切换设备） */
  const isMobile = () => getDevice?.() === "mobile";

  const raw: ComponentAPI = {
    getValue(componentId: string): any {
      const { schema: comp, runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "getValue");
      // 优先从运行时状态读取（api.setValue 设置的值）
      const state = getRuntimeState(runtimeStates, runtimeKey);
      if (state?.hasValue) return state.value;
      if (comp.field) {
        return formData[comp.field];
      }
      // 无 field 的展示组件（html/markdown/richTextDisplay），从 props.content 读取
      if (comp.props && "content" in comp.props) {
        return comp.props.content;
      }
      return undefined;
    },

    setValue(componentId: string, value: any): void {
      checkComponentLocked(pageSchema, componentId);
      const { schema: comp, runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setValue");
      // 格式校验：不符合 valueFormat 时拒绝写入
      if (!validateValueFormat(comp, value)) {
        const format = comp.props?.valueFormat || "未知";
        throw new JSError(`api.setValue：值 "${value}" 不符合 ${comp.label || comp.id} 的格式要求（${format}）`);
      }
      // 复合键（单元格内组件）：仅写运行时状态，不写顶层 formData（行数据由容器管理，避免字段名污染）
      const isCellRef = runtimeKey !== componentId;
      if (!isCellRef && comp.field) {
        // 通过 setField 更新，同时触发 change 事件通知 PreviewDialog 等监听者
        if (setField) {
          setField(comp.field, value);
        } else {
          formData[comp.field] = value;
        }
      } else if (!isCellRef && comp.props && "content" in comp.props) {
        // 无 field 的展示组件（html/markdown/richTextDisplay），直接更新 props.content
        comp.props.content = value;
      }
      // 同时写入运行时状态，确保 getValue 能读取到最新值
      setRuntimeState(runtimeStates, runtimeKey, { value, hasValue: true });
      // 对于管理自身内部状态的组件（如 dynamicRows/cardList），直接调用其暴露的 setValue 方法，
      // 确保内部数据同步，避免仅依赖 modelValue 链路的时序问题
      if ((comp.type === "dynamicRows" || comp.type === "cardList") && Array.isArray(value)) {
        const instance = getComponentInstance(componentId);
        if (instance && typeof instance.setValue === "function") {
          instance.setValue(value);
        }
      }
    },

    setReadonly(componentId: string, readonly: boolean): void {
      checkComponentLocked(pageSchema, componentId);
      const { runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setReadonly");
      setRuntimeState(runtimeStates, runtimeKey, { readonly });
    },

    setDisabled(componentId: string, disabled: boolean): void {
      checkComponentLocked(pageSchema, componentId);
      const { runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setDisabled");
      setRuntimeState(runtimeStates, runtimeKey, { disabled });
    },

    setVisible(componentId: string, visible: boolean): void {
      checkComponentLocked(pageSchema, componentId);
      const { runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setVisible");
      setRuntimeState(runtimeStates, runtimeKey, { hidden: !visible });
    },

    setLoading(componentId: string, loading: boolean): void {
      checkComponentLocked(pageSchema, componentId);
      const { runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setLoading");
      setRuntimeState(runtimeStates, runtimeKey, { loading });
    },

    setProp(componentId: string, prop: string, value: any): void {
      checkComponentLocked(pageSchema, componentId);
      const { runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "setProp");
      // 已知专用属性直接写入对应字段，与专用方法共享同一位置，后执行覆盖先前的
      const knownProps = ["readonly", "disabled", "loading"] as const;
      if (knownProps.includes(prop as any)) {
        setRuntimeState(runtimeStates, runtimeKey, { [prop]: value } as any);
      } else if (prop === "hidden") {
        setRuntimeState(runtimeStates, runtimeKey, { hidden: value });
      } else {
        const state = getRuntimeState(runtimeStates, runtimeKey);
        const overrides = { ...(state?.propOverrides || {}), [prop]: value };
        setRuntimeState(runtimeStates, runtimeKey, { propOverrides: overrides });
      }
    },

    getSchema(componentId: string): ComponentSchema | null {
      return resolveRefOrThrow(componentId, pageSchema.components, "getSchema").schema;
    },

    getProp(componentId: string, propName: string): any {
      const { schema: comp, runtimeKey } = resolveRefOrThrow(componentId, pageSchema.components, "getProp");
      const state = getRuntimeState(runtimeStates, runtimeKey);
      // 运行时状态中的专用字段优先
      if (state) {
        if (propName === "visible") return !state.hidden;
        if (propName in state && propName !== "propOverrides" && propName !== "hasValue") {
          return (state as any)[propName];
        }
        if (state.propOverrides && propName in state.propOverrides) {
          return state.propOverrides[propName];
        }
      }
      // 回退到 schema.props
      return comp.props?.[propName];
    },

    callMethod(componentId: string, methodName: string, ...args: any[]): any {
      const instance = getComponentInstance(resolveNegativeRowInstanceId(componentId));
      if (!instance) {
        throw new JSError(`api.callMethod：组件ID "${componentId}" 未找到`);
      }
      if (typeof instance[methodName] !== "function") {
        throw new JSError(`api.callMethod：组件 "${componentId}" 没有方法 "${methodName}"`);
      }
      return instance[methodName](...args);
    },

    scrollTo(id: string, options?: ScrollIntoViewOptions): void {
      const instance = getComponentInstance(resolveNegativeRowInstanceId(id));
      const el = instance?.$el;
      if (el instanceof Element) {
        el.scrollIntoView(options ?? true);
      } else {
        console.warn(`api.scrollTo：未找到组件ID "${id}" 的实例或其实例无对应 DOM`);
      }
    },

    // ── 消息提示（ElMessage 封装） ────────────────────────────────────────────────
    message: Object.assign(
      async (msg: string | MessageOptions) => {
        if (isMobile()) vantToast(msg);
        else (await loadElementPlus()).ElMessage(msg);
      },
      {
        success: async (msg: string | MessageOptions) =>
          isMobile() ? vantToast(msg, "success") : (await loadElementPlus()).ElMessage.success(msg),
        warning: async (msg: string | MessageOptions) =>
          isMobile() ? vantToast(msg, "warning") : (await loadElementPlus()).ElMessage.warning(msg),
        info: async (msg: string | MessageOptions) =>
          isMobile() ? vantToast(msg, "info") : (await loadElementPlus()).ElMessage.info(msg),
        error: async (msg: string | MessageOptions) =>
          isMobile() ? vantToast(msg, "error") : (await loadElementPlus()).ElMessage.error(msg),
        closeAll: async () => {
          if (!isMobile()) (await loadElementPlus()).ElMessage.closeAll();
        }
      }
    ),

    // ── 对话框（ElMessageBox 封装） ──────────────────────────────────────────────
    dialog: {
      async confirm(message: string, title?: string): Promise<boolean> {
        const token = captureToken();
        try {
          if (isMobile()) {
            const opts: VantDialogOptions = {
              title: title || "提示",
              message,
              zIndex: VANT_Z_INDEX,
              teleport: resolveVantTeleport()
            };
            await showConfirmDialog(opts);
          } else await (await loadElementPlus()).ElMessageBox.confirm(message, title || "提示");
          return chainWithToken(Promise.resolve(true), token);
        } catch {
          return chainWithToken(Promise.resolve(false), token);
        }
      },
      async prompt(message: string, title?: string): Promise<string> {
        const token = captureToken();
        const value = isMobile()
          ? await vantPrompt(message, title)
          : (await (await loadElementPlus()).ElMessageBox.prompt(message, title || "提示")).value;
        return chainWithToken(Promise.resolve(value), token);
      },
      async alert(message: string, title?: string): Promise<void> {
        const token = captureToken();
        if (isMobile()) {
          const opts: VantDialogOptions = {
            title: title || "提示",
            message,
            zIndex: VANT_Z_INDEX,
            teleport: resolveVantTeleport()
          };
          await showDialog(opts);
        } else await (await loadElementPlus()).ElMessageBox.alert(message, title || "提示");
        return chainWithToken(Promise.resolve(), token);
      }
    },

    // ── 通知（ElNotification 封装） ────────────────────────────────────────────
    notify: Object.assign(
      async (options: Partial<NotificationOptions>) => {
        if (isMobile()) {
          const type = NOTIFY_TYPE_MAP[(options.type as string) || ""] || "primary";
          const text = options.title ? `${options.title}：${options.message ?? ""}` : String(options.message ?? "");
          showNotify({
            type,
            message: text,
            zIndex: VANT_Z_INDEX,
            teleport: resolveVantTeleport(),
            ...(options.duration === undefined ? {} : { duration: options.duration })
          });
        } else {
          (await loadElementPlus()).ElNotification(options as any);
        }
      },
      {
        success: async (msg: string, title?: string) =>
          isMobile()
            ? vantNotify(msg, title || "成功", "success")
            : (await loadElementPlus()).ElNotification.success({ title: title || "成功", message: msg }),
        warning: async (msg: string, title?: string) =>
          isMobile()
            ? vantNotify(msg, title || "警告", "warning")
            : (await loadElementPlus()).ElNotification.warning({ title: title || "警告", message: msg }),
        info: async (msg: string, title?: string) =>
          isMobile()
            ? vantNotify(msg, title || "信息", "info")
            : (await loadElementPlus()).ElNotification.info({ title: title || "信息", message: msg }),
        error: async (msg: string, title?: string) =>
          isMobile()
            ? vantNotify(msg, title || "错误", "error")
            : (await loadElementPlus()).ElNotification.error({ title: title || "错误", message: msg }),
        closeAll: async () => {
          if (!isMobile()) (await loadElementPlus()).ElNotification.closeAll();
        }
      }
    )
  };

  // 冻结原始对象，防止篡改方法
  Object.freeze(raw);

  // 用 Proxy 包装：每次调用都校验执行令牌
  return new Proxy(raw, {
    get(target, prop, receiver) {
      assertExecution();
      return Reflect.get(target, prop, receiver);
    },
    set() {
      throw new JSError("api 对象不可修改");
    },
    deleteProperty() {
      throw new JSError("api 对象不可修改");
    }
  });
}
