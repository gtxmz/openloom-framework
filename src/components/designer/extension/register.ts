/**
 * 业务自定义设计器扩展注册入口
 * 由 createOpenloomApp 在根组件装配前同步调用，全部校验 fail-fast：不通过直接抛错阻断启动
 * 校验规则：强制 "x-" 前缀、禁止覆盖内置与已注册项、禁止半注册（有物料无渲染器）、
 * 运行时状态响应契约（表单类必声明 respondsTo 且含 "disabled"）
 */

import { defineAsyncComponent, type Component } from "vue";
import { componentRegistry } from "../components/registry";
import { rendererMap } from "../materials/rendererMap";
import { mobileRendererMap } from "../materials/mobileRendererMap";
import { setCustomRenderer } from "./customRenderers";
import { setCustomRespondsTo } from "./customRuntimeStates";
import { setCustomModelBinding } from "./customModelBindings";
import { propEditorRegistry } from "../panels/propEditors/registry";
// 顶层副作用：内置属性控件先入表，下方 propConfigs 校验依赖其已就绪（依赖包 package.json 无 sideEffects 字段）
import "../panels/propEditors/builtin";
import type {
  DesignerComponentExtension,
  DesignerExtensions,
  DesignerRendererInput,
  RuntimeStateName
} from "../types/extension";

/** 业务自定义 type 强制前缀（组件 type 与属性编辑控件 type 共用） */
export const CUSTOM_TYPE_PREFIX = "x-";

/** respondsTo 合法取值全集（与 RuntimeStateName 类型同步维护） */
const RESPONDS_TO_VALUES: readonly RuntimeStateName[] = ["disabled", "readonly", "loading"];

/** 内置组件 type 全集：两张渲染器表的 key（移动端专用组件也注册在 mobileRendererMap） */
const BUILTIN_COMPONENT_TYPES: ReadonlySet<string> = new Set([
  ...Object.keys(rendererMap),
  ...Object.keys(mobileRendererMap)
]);

const registeredCustomTypes = new Set<string>();

/** 懒加载函数包装为异步组件；组件本体原样返回 */
function toComponent(input: DesignerRendererInput): Component {
  if (typeof input === "function") {
    // Component 联合含函数型组件（FunctionalComponent），typeof 无法自动收窄，显式断言懒加载函数形态
    return defineAsyncComponent(input as () => Promise<Component | { default: Component }>);
  }
  return input;
}

function assertPrefixed(type: string, kind: string): void {
  if (!type.startsWith(CUSTOM_TYPE_PREFIX) || type.length <= CUSTOM_TYPE_PREFIX.length) {
    throw new Error(
      `[Openloom] 自定义${kind} type "${type}" 不合法：必须以 "${CUSTOM_TYPE_PREFIX}" 为前缀且前缀后有名称` +
        `（如 "${CUSTOM_TYPE_PREFIX}myWidget"），以避免与框架内置类型冲突`
    );
  }
}

/**
 * 校验运行时状态响应声明（respondsTo）。
 * 任何组件只要声明就必须为合法数组；表单类组件（defaultSchema.input 为 true）必须声明且包含 "disabled"：
 * 节点字段权限与 api.setDisabled 把禁用状态合并进 schema.props，渲染器不消费则失效（提交侧仅静默过滤，
 * 缺陷不可见）。注册期强制表态，运行期由 ComponentRenderer 对违约行为输出开发告警。
 *
 * 额外声明 "readonly" 表示渲染器能按只读语义渲染（正常外观、仅阻断编辑）：字段权限 READONLY 落成
 * schema.props.readonly；未声明时渲染入口会把它折回 disabled 并套用只读皮肤，保证不会变可写。
 */
function assertRespondsToValid(item: DesignerComponentExtension, type: string): void {
  const { respondsTo } = item;
  if (respondsTo !== undefined) {
    if (!Array.isArray(respondsTo)) {
      throw new Error(`[Openloom] 自定义组件 "${type}" 的 respondsTo 必须为数组（如 ["disabled"]）`);
    }
    for (const state of respondsTo) {
      if (!RESPONDS_TO_VALUES.includes(state)) {
        throw new Error(
          `[Openloom] 自定义组件 "${type}" 的 respondsTo 含非法值 "${String(state)}"：` +
            `合法值为 "disabled" / "readonly" / "loading"`
        );
      }
    }
  }
  // 非表单类组件不参与字段权限通道，不声明即豁免
  if (item.config.defaultSchema?.input !== true) return;
  if (respondsTo === undefined) {
    throw new Error(
      `[Openloom] 自定义表单组件 "${type}" 缺少 respondsTo 声明：defaultSchema.input 为 true 的组件` +
        `必须在扩展顶层声明 respondsTo 且包含 "disabled"（运行时禁用状态合并在 schema.props 中，渲染器必须消费）`
    );
  }
  if (!respondsTo.includes("disabled")) {
    throw new Error(
      `[Openloom] 自定义表单组件 "${type}" 的 respondsTo 未包含 "disabled"：表单类组件必须响应禁用（只读）状态，` +
        `请补上 "disabled" 或移除 defaultSchema.input（不再作为表单类组件）`
    );
  }
}

/** 校验单个自定义组件的物料配置与渲染器完整性（type 合法性/覆盖/半注册/属性控件引用/运行时状态响应） */
function assertComponentValid(item: DesignerComponentExtension): void {
  const { config, renderer, mobileRenderer } = item;
  const type = config.type;
  assertPrefixed(type, "设计器组件");
  if (BUILTIN_COMPONENT_TYPES.has(type)) {
    throw new Error(`[Openloom] 自定义组件 "${type}" 与框架内置组件冲突，禁止覆盖，请更换名称`);
  }
  if (registeredCustomTypes.has(type) || componentRegistry.get(type)) {
    throw new Error(`[Openloom] 自定义组件 "${type}" 已被注册，禁止重复注册/覆盖`);
  }
  // 半注册检测：物料面板可拖入但画布只能渲染占位符，属配置错误，启动期直接报错
  const platforms = config.platform ?? ["pc"];
  if (platforms.includes("pc") && !renderer) {
    throw new Error(`[Openloom] 自定义组件 "${type}" 声明支持 pc 平台但未提供 renderer（半注册状态），请补齐 renderer`);
  }
  if (platforms.includes("mobile") && !mobileRenderer && !renderer) {
    throw new Error(`[Openloom] 自定义组件 "${type}" 声明支持 mobile 平台但 mobileRenderer 与 renderer 均未提供（半注册状态）`);
  }
  // 运行时状态响应契约：表单类组件必须声明消费 disabled（节点字段权限依赖）
  assertRespondsToValid(item, type);
  // propConfigs/styleConfigs 引用的属性编辑控件必须可解析（内置或已注册自定义）
  for (const item of [...config.propConfigs, ...(config.styleConfigs ?? [])]) {
    if (!propEditorRegistry.has(item.type)) {
      throw new Error(
        `[Openloom] 自定义组件 "${type}" 的属性 "${item.name}" 使用了未注册的属性编辑控件 "${item.type}"，` +
          `请在 designer.propEditors 中先行注册`
      );
    }
  }
}

/**
 * 注册业务自定义设计器扩展
 * @param ext createOpenloomApp({ designer }) 载荷，未传时不做任何事
 */
export function registerDesignerExtensions(ext?: DesignerExtensions): void {
  if (!ext) return;

  // 先注册属性编辑控件：下方组件的 propConfigs 校验依赖它已就绪
  for (const { type, editor } of ext.propEditors ?? []) {
    assertPrefixed(type, "属性编辑控件");
    if (propEditorRegistry.has(type)) {
      throw new Error(`[Openloom] 自定义属性编辑控件 "${type}" 已被注册，禁止覆盖（含与内置控件撞名）`);
    }
    propEditorRegistry.set(type, toComponent(editor));
  }

  for (const item of ext.components ?? []) {
    assertComponentValid(item);
    const { config, renderer, mobileRenderer, modelBinding } = item;
    const type = config.type;
    if (renderer) setCustomRenderer(type, "pc", toComponent(renderer));
    if (mobileRenderer) setCustomRenderer(type, "mobile", toComponent(mobileRenderer));
    // 响应状态声明留存给渲染入口：声明 "readonly" 表示组件能按只读语义渲染（否则只读折回禁用）
    setCustomRespondsTo(type, item.respondsTo);
    if (modelBinding) setCustomModelBinding(type, modelBinding);
    componentRegistry.register(config);
    registeredCustomTypes.add(type);
  }
}
