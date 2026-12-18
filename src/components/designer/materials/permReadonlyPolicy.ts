/**
 * 只读语义的能力折算策略（渲染入口与单测共用）。
 *
 * 字段权限 READONLY 落成 props.readonly（不是禁用），但并非所有物料都能按只读语义渲染：
 * 清单内的内置类型与声明了 respondsTo: ["readonly"] 的自定义组件保留 readonly，
 * 其余一律折回 disabled —— 保证只读换档位不会让未适配的组件变可写，外观再由只读皮肤还原。
 */
import { getCustomRespondsTo } from "../extension/customRuntimeStates";
import type { ComponentSchema } from "../types";

/** 原生/自研只读分支（PC）：可读不可改，且不呈现禁用灰化 */
export const PC_READONLY_NATIVE_TYPES: ReadonlySet<string> = new Set([
  "input",
  "textarea",
  "inputNumber",
  "datePicker",
  "timePicker",
  // 自研只读分支：物料内部已按 readonly / disabled 分样式
  "upload",
  "imageUpload",
  "richText",
  "signature",
  // 自研只读分支：只读层正常视觉、可选中可复制，不置灰
  "codeBlock"
]);

/**
 * 原生/自研只读分支（移动端）：
 * van-field 系（readonly 由物料阻断弹层/清除交互）、无原生 readonly 但已按「只读/禁用」拆分的控件，
 * 以及自研只读分支的上传/富文本/签名。
 */
export const MOBILE_READONLY_NATIVE_TYPES: ReadonlySet<string> = new Set([
  "input",
  "textarea",
  "inputNumber",
  "select",
  "cascader",
  "datePicker",
  "timePicker",
  "treeSelect",
  "area",
  "categorySelect",
  "selectUser",
  "selectDept",
  "selectPost",
  "remoteSelect",
  "search",
  "numberKeyboard",
  "switch",
  "checkbox",
  "radio",
  "rate",
  "slider",
  "colorPicker",
  "transfer",
  "inputOtp",
  "upload",
  "imageUpload",
  "richText",
  "signature",
  // 自研只读分支：只读层正常视觉、可选中可复制，不置灰
  "codeBlock"
]);

/** 当前设备下该类型能否按只读语义渲染 */
export function supportsNativeReadonly(type: string, device: "pc" | "mobile"): boolean {
  const nativeTypes = device === "mobile" ? MOBILE_READONLY_NATIVE_TYPES : PC_READONLY_NATIVE_TYPES;
  if (nativeTypes.has(type)) return true;
  return type.startsWith("x-") && getCustomRespondsTo(type).has("readonly");
}

export interface ReadonlyResolution {
  /** 实际传给渲染器的 props */
  props: Record<string, any> | undefined;
  /** 是否只读意图（readonly=true 且未硬禁用） */
  intent: boolean;
  /** 是否给渲染器根元素挂只读皮肤（PC 单根物料可经 attr fallthrough 落到根元素） */
  skin: boolean;
}

/**
 * 解析只读折算结果。
 *
 * @param type 组件 type
 * @param device 当前渲染设备
 * @param isInput schema.input 是否为表单字段
 * @param isContainer 是否为容器（明细/卡片列表/循环）：容器自行把只读传播到单元格，不折算也不挂皮肤
 * @param props 合并运行时状态后的 props
 */
export function resolveReadonly(
  type: string,
  device: "pc" | "mobile",
  isInput: boolean | undefined,
  isContainer: boolean,
  props: Record<string, any> | undefined
): ReadonlyResolution {
  const intent = isInput === true && !isContainer && props?.readonly === true && props?.disabled !== true;
  if (!intent) return { props, intent: false, skin: false };
  if (supportsNativeReadonly(type, device)) return { props, intent: true, skin: device === "pc" };
  const { readonly: _readonly, ...rest } = props || {};
  return { props: { ...rest, disabled: true }, intent: true, skin: device === "pc" };
}

/**
 * 锁定态（禁用 / 只读 / 表单级禁用）的表单字段不显示占位提示。
 *
 * 「请输入 / 请选择」只对可编辑字段有意义，锁定后照常渲染会与「不可输入」矛盾；
 * 置空串而非删除，才能压住渲染器里 `placeholder ?? "默认文案"` 的兜底。
 * 容器（明细 / 卡片列表）自带空态，不参与。
 */
export function applyLockedPlaceholder(schema: ComponentSchema, formDisabled: boolean): ComponentSchema {
  if (schema.input !== true) return schema;
  if (Array.isArray(schema.children) && schema.children.length > 0) return schema;
  const props = schema.props;
  const locked = formDisabled || props?.disabled === true || props?.readonly === true;
  if (!locked || props?.placeholder === "") return schema;
  return { ...schema, props: { ...(props || {}), placeholder: "" } };
}

/**
 * 是否给表单字段挂「禁用」皮肤（标签灰化）。
 *
 * 只看真禁用（显式 disabled / 表单级禁用）：EP 的标签不随控件 disabled 变灰，需入口统一标记；
 * 只读（含权限只读折回 disabled）不灰化，标签保持正常色，由只读皮肤还原外观。
 */
export function shouldSkinFieldDisabled(schema: ComponentSchema, formDisabled: boolean): boolean {
  if (schema.input !== true) return false;
  return formDisabled || schema.props?.disabled === true;
}
