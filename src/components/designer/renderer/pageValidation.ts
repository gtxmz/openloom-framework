/**
 * 整页提交校验注册表。
 *
 * 页面级 el-form 只能校验自带 el-form-item 的字段；form 容器（内层 el-form）、动态行、卡片列表
 * 各自持有独立的校验上下文，必须由容器主动注册，PageRenderer 在提交时统一调用。
 *
 * 约定：
 * - 容器在 setup 中调用 `usePageValidation` 注册自身 `validate`，卸载时自动注销；
 * - 返回 `{ valid:false, message }` 或直接抛错均视为校验失败，PageRenderer 统一转成可读错误；
 * - 错误消息经 `normalizeValidateError` 归一：Element Plus 抛出的是 invalidFields 对象，不是 Error，
 *   直接取 `e.message` 拿不到任何内容（用户只看到切页签、没有文字提示）。
 */
import { inject, onBeforeUnmount, onMounted, provide, type InjectionKey } from "vue";
import type { ComponentSchema } from "../types";
import { isFieldOwnedContainer } from "../constants/container";
import { collectChildArrays } from "../utils/componentSlots";

/** 容器校验结果 */
export interface ContainerValidation {
  valid: boolean;
  message?: string;
}

/** 容器校验注册项 */
export interface PageValidationEntry {
  /** 容器展示名（取 schema.label，用作错误前缀） */
  name: string;
  validate: () => Promise<ContainerValidation | void> | ContainerValidation | void;
  /** 定位到本容器内的指定字段：找到并滚动返回 true，未命中返回 false */
  scrollToField?: (field: string) => boolean;
  /** 本容器整体校验失败（物料/行级必填）时滚动到容器自身 */
  scrollContainerIntoView?: () => void;
}

/** 容器注册的可选能力（滚动定位） */
export interface PageValidationOptions {
  /** 定位到本容器内的指定字段 */
  scrollToField?: (field: string) => boolean;
  /** 滚动到容器自身 */
  scrollContainerIntoView?: () => void;
}

/** 整页校验注册表（PageRenderer provide，容器组件 inject 后注册） */
export const PAGE_VALIDATION_KEY: InjectionKey<Set<PageValidationEntry>> = Symbol("openloomPageValidation");

/**
 * 注册容器校验：仅在 PageRenderer 提供的上下文内生效（设计器画布、独立预览均可）
 *
 * @param name     容器展示名（响应式 getter 或字符串）
 * @param validate 校验函数
 * @param options  滚动定位能力（可选）
 */
export function usePageValidation(
  name: string | (() => string),
  validate: PageValidationEntry["validate"],
  options: PageValidationOptions = {}
) {
  const registry = inject(PAGE_VALIDATION_KEY, null);
  if (!registry) return;
  const entry: PageValidationEntry = {
    name: typeof name === "function" ? name() : name,
    validate,
    ...options
  };
  onMounted(() => registry.add(entry));
  onBeforeUnmount(() => registry.delete(entry));
}

/**
 * 整页校验注册表的 provide 包装（PageRenderer 使用）
 *
 * @returns 注册表实例（同一页面内的容器共用）
 */
export function providePageValidation(): Set<PageValidationEntry> {
  const registry = new Set<PageValidationEntry>();
  provide(PAGE_VALIDATION_KEY, registry);
  return registry;
}

/** 必填判空：空白串/空数组/null 视为未填（false 与 0 合法，与后端口径一致） */
export function isEmptyFormValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 必填规则：用 validator 自行判空，不使用 async-validator 的 whitespace 选项。
 *
 * whitespace 会让规则改走 string 校验器（type 默认 string），数组/数字/布尔值即使非空
 * 也会被判类型不符并吐出必填文案——图片上传、文件上传、多选、明细容器（数组值）
 * 和开关/数字（false/0）都会因此误报。
 *
 * @param message 校验失败提示
 * @param trigger 触发时机（不传时由 el-form.validate() 直接校验）
 */
export function createRequiredRule(message: string, trigger?: string | string[]): Record<string, any> {
  const rule: Record<string, any> = {
    required: true,
    validator: (_rule: unknown, value: unknown, callback: (error?: Error) => void) => {
      callback(isEmptyFormValue(value) ? new Error(message) : undefined);
    }
  };
  if (trigger) rule.trigger = trigger;
  return rule;
}

/** 缺失必填字段（字段名 + 展示名） */
export interface MissingField {
  field: string;
  label: string;
}

/**
 * 必填遍历（含字段名）：用于提交时统一提示与滚动定位。
 *
 * 与 `collectMissingRequired` 同口径；子表容器的子组件是列定义（值在行数组里），
 * 不参与字段遍历，整表/列必填由容器自身的 validate 负责。
 *
 * @param components 组件树
 * @param formData   页面表单数据
 * @returns 缺失的必填字段（按 schema 顺序）
 */
export function collectMissingRequiredFields(
  components: ComponentSchema[],
  formData: Record<string, any>
): MissingField[] {
  const missing: MissingField[] = [];
  const walk = (list: ComponentSchema[]) => {
    for (const comp of list) {
      if (comp.hidden) continue;
      if (comp.field && comp.input && comp.props?.required && isEmptyFormValue(formData[comp.field])) {
        missing.push({ field: comp.field, label: comp.label ?? comp.props?.label ?? comp.field });
      }
      if (isFieldOwnedContainer(comp)) continue;
      for (const { children } of collectChildArrays(comp)) walk(children);
    }
  };
  walk(components);
  return missing;
}

/**
 * 必填遍历：移动端无 el-form 上下文，这是整页必填校验的兜底入口；
 * PC 侧作为 el-form 校验的补充，覆盖 form 容器内部等页面级 el-form 管不到的字段。
 *
 * @param components 组件树
 * @param formData   页面表单数据
 * @param missing    缺失字段展示名收集器
 */
export function collectMissingRequired(
  components: ComponentSchema[],
  formData: Record<string, any>,
  missing: string[]
) {
  for (const item of collectMissingRequiredFields(components, formData)) {
    missing.push(item.label);
  }
}

/** 从校验错误的单值中提取可读消息（Element Plus / Vant 的多种失败形态） */
function messageOf(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const msg = messageOf(item);
      if (msg) return msg;
    }
    return "";
  }
  if (typeof value === "object") {
    const msg = (value as { message?: unknown }).message;
    return typeof msg === "string" ? msg : "";
  }
  return "";
}

/**
 * 校验错误归一为可读消息。
 *
 * Element Plus `validate()` 失败时 reject 的是 `invalidFields`（形如 `{ field: [{ message }] }`），
 * Vant 失败时 reject 可能是字符串数组，业务自定义校验则抛 Error。
 *
 * @param error 捕获到的任意校验失败值
 * @returns 可读消息（可能为空串）
 */
export function normalizeValidateError(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message || "";
  if (Array.isArray(error)) {
    return error
      .map(messageOf)
      .filter(Boolean)
      .join("；");
  }
  if (typeof error === "object") {
    const direct = messageOf(error);
    if (direct) return direct;
    const messages: string[] = [];
    for (const value of Object.values(error as Record<string, unknown>)) {
      const msg = messageOf(value);
      if (msg) messages.push(msg);
    }
    return messages.join("；");
  }
  return String(error);
}

/**
 * 合并多条校验消息：去空、去重、以「；」连接
 *
 * @param messages 各来源消息（可含空值）
 * @returns 合并后的消息；无内容返回空串
 */
export function composePageErrors(messages: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of messages) {
    const text = (item ?? "").trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result.join("；");
}

/**
 * 提取校验错误中的非必填类消息。
 *
 * Element Plus 的 invalidFields（`{ field: [{ message }] }`）与 Vant 的 reject 值
 * （`{ field: message }`）都以字段名为键，必填字段已由整页汇总统一提示，
 * 这里按字段名剔除，只保留格式/自定义规则等其余错误。
 *
 * @param error      捕获到的校验失败值
 * @param skipFields 由汇总提示接管、不再单独输出的字段名
 */
export function pickInvalidMessages(error: unknown, skipFields: ReadonlySet<string>): string {
  if (!error || typeof error !== "object" || error instanceof Error || Array.isArray(error)) {
    return normalizeValidateError(error);
  }
  const entries = Object.entries(error as Record<string, unknown>);
  const fieldScoped =
    entries.length > 0 &&
    entries.every(
      ([key, value]) =>
        !!key && (typeof value === "string" || Array.isArray(value) || (value !== null && typeof value === "object"))
    );
  if (!fieldScoped) return normalizeValidateError(error);
  const messages: string[] = [];
  for (const [field, value] of entries) {
    if (skipFields.has(field)) continue;
    const msg = normalizeValidateError(value);
    if (msg) messages.push(msg);
  }
  return messages.join("；");
}

/**
 * 元素是否完全离开视口（任一部分可见即视为可见）。
 *
 * 拿不到布局尺寸（隐藏页签、display:none）时按不可见处理。
 *
 * @param el 目标元素
 */
export function isOutOfViewport(el: Element): boolean {
  if (typeof window === "undefined" || typeof el.getBoundingClientRect !== "function") return false;
  const rect = el.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
  if (rect.width === 0 && rect.height === 0) return true;
  return rect.bottom <= 0 || rect.top >= viewportHeight || rect.right <= 0 || rect.left >= viewportWidth;
}

/**
 * 元素不在视口内时平滑滚动到视口中央；已在视口内不滚动。
 *
 * @param el 目标元素
 * @returns 是否提供了可用元素
 */
export function scrollIntoViewIfNeeded(el: Element | null | undefined): boolean {
  if (!el) return false;
  if (!isOutOfViewport(el)) return true;
  el.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
  return true;
}

/** 校验失败高亮类名（样式定义于 src/styles/common.scss） */
export const FIELD_ERROR_FLASH_CLASS = "openloom-field-error-flash";

const flashTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/**
 * 给目标元素加一次红色脉冲高亮，超时后自动移除。
 *
 * 连续触发时会重新播放动画：先移除类并强制回流，再重新添加。
 *
 * @param el       目标元素
 * @param duration 高亮持续毫秒数（默认覆盖两轮动画）
 * @returns 是否成功添加
 */
export function flashFieldError(el: Element | null | undefined, duration = 1500): boolean {
  if (!el || typeof el.classList === "undefined") return false;
  const element = el as HTMLElement;
  const prev = flashTimers.get(el);
  if (prev) clearTimeout(prev);
  element.classList.remove(FIELD_ERROR_FLASH_CLASS);
  // 强制回流，保证同一元素连续校验失败时动画可以重新播放
  void element.offsetWidth;
  element.classList.add(FIELD_ERROR_FLASH_CLASS);
  flashTimers.set(
    el,
    setTimeout(() => {
      element.classList.remove(FIELD_ERROR_FLASH_CLASS);
      flashTimers.delete(el);
    }, duration)
  );
  return true;
}

/**
 * 滚动到目标（已在视口内不滚）并加红色脉冲高亮。
 *
 * @param el 目标元素
 * @returns 是否提供了可用元素
 */
export function revealFieldError(el: Element | null | undefined): boolean {
  if (!el) return false;
  scrollIntoViewIfNeeded(el);
  return flashFieldError(el);
}

/**
 * 在指定根节点内按字段名找字段宿主元素。
 *
 * @param root  查找范围（通常是表单容器根节点）
 * @param field 字段名
 */
export function findFieldElementWithin(root: Element | null | undefined, field: string): HTMLElement | null {
  if (!root || typeof HTMLElement === "undefined") return null;
  const nodes = root.querySelectorAll("[name]");
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.getAttribute("name") !== field) continue;
    const host = node.closest?.(".el-form-item, .van-cell, .van-field");
    if (host instanceof HTMLElement) return host;
    if (node instanceof HTMLElement) return node;
  }
  return null;
}

/**
 * 从 el-form 实例中按字段名取 el-form-item 的根元素。
 *
 * Element Plus 暴露了 `getField(prop)` 与 `fields`，字段上下文的 `$el` 即表单项根节点。
 *
 * @param formRef el-form 实例
 * @param field   字段名
 */
export function findFormFieldElement(formRef: any, field: string): HTMLElement | null {
  if (!formRef || typeof HTMLElement === "undefined") return null;
  let context: any;
  if (typeof formRef.getField === "function") {
    try {
      context = formRef.getField(field);
    } catch {
      context = undefined;
    }
  }
  if (!context && Array.isArray(formRef.fields)) {
    context = formRef.fields.find((item: any) => item?.prop === field || item?.propString === field);
  }
  const el = context?.$el;
  return el instanceof HTMLElement ? el : null;
}

/**
 * 按字段名从 DOM 中定位字段宿主元素（移动端页面顶层字段没有 van-form 包裹，el-form 也取不到）。
 *
 * 渲染器普遍把 schema.field 绑到 name 属性上，这里取该节点最近的单元格容器用于滚动。
 *
 * @param field 字段名
 */
export function findFieldElementByName(field: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return findFieldElementWithin(document.documentElement, field);
}
