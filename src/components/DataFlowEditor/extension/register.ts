/**
 * 数据处理流节点扩展注册入口
 * 由 createOpenloomApp 在根组件装配前同步调用，全部校验 fail-fast：不通过直接抛错阻断启动
 * 校验规则：节点渲染键强制 "df-x-" 前缀且对应后端 "biz:" 分段、禁止重复注册、
 * 属性控件 type 强制 "x-" 前缀且禁与内置控件类型撞名
 *
 * 图数据（definition JSON）中的 node.type 保存后端节点类型（builtin:* / biz:*），
 * 画布渲染时经 toDataFlowRenderType 映射到渲染键，再拼 LogicFlow 注册类型。
 */

import { defineAsyncComponent, type Component } from "vue";
import type {
  DataFlowExtensions,
  DataFlowNodeExtension,
  DataFlowNodeGroup,
  DataFlowRendererInput
} from "../types/extension";

/** 业务自定义节点渲染键强制前缀 */
export const DATA_FLOW_CUSTOM_PREFIX = "df-x-";

/** 内置节点渲染键前缀（builtin:dbRead → df-dbRead） */
export const DATA_FLOW_BUILTIN_RENDER_PREFIX = "df-";

/** LogicFlow 注册类型前缀（渲染键 → dataflow-{渲染键}） */
export const DATA_FLOW_LF_PREFIX = "dataflow-";

/** 未注册 renderer 的业务节点与未知节点共用的通用渲染键 */
export const DATA_FLOW_GENERIC_RENDER_TYPE = "df-generic";

/** 后端节点类型分段前缀 */
const BUILTIN_NODE_PREFIX = "builtin:";
const BIZ_NODE_PREFIX = "biz:";

/** 内置节点 key 全集：与后端 NodeHandler.type（builtin:{key}）一一对应 */
export const BUILTIN_DATA_FLOW_NODE_KEYS: readonly string[] = [
  "dbRead",
  "const",
  "apiRead",
  "mapping",
  "script",
  "filter",
  "sort",
  "dedupe",
  "limit",
  "aggregate",
  "join",
  "pivot",
  "unpivot",
  "branch",
  "conditionBranch",
  "loop",
  "delay",
  "notify",
  "virtual",
  "dbWrite",
  "apiWrite",
  "setVar",
  "apiOut",
  "note"
];

/** 内置节点渲染键全集 */
const BUILTIN_RENDER_TYPES: ReadonlySet<string> = new Set(
  BUILTIN_DATA_FLOW_NODE_KEYS.map(key => `${DATA_FLOW_BUILTIN_RENDER_PREFIX}${key}`)
);

/** 内置属性控件类型全集：与后端 PropertyField.type 注释保持同口径 */
export const BUILTIN_PROPERTY_EDITOR_TYPES: readonly string[] = [
  "string",
  "number",
  "boolean",
  "select",
  "textarea",
  "sql",
  "json",
  "expr",
  "condition",
  "mapping",
  "column-list",
  "var-list",
  "kv-list",
  "json-template",
  "field-mapping",
  "typed-value",
  "setvar-assignments",
  "multiline",
  "richtext",
  "record-list",
  "db-column-mapping",
  "ds-ref",
  "table",
  "assignee-list",
  "channel-select",
  "subflow",
  "java-script"
];

const BUILTIN_PROPERTY_EDITOR_TYPE_SET: ReadonlySet<string> = new Set(BUILTIN_PROPERTY_EDITOR_TYPES);

/** 合法分组全集 */
const NODE_GROUPS: readonly DataFlowNodeGroup[] = ["read", "process", "script", "flow", "write", "var", "output", "other"];

/** 已注册业务节点：渲染键 → 扩展项 */
const customNodes = new Map<string, DataFlowNodeExtension>();

/** 已注册业务节点：后端 nodeType → 扩展项（图数据渲染时按此索引） */
const customNodesByNodeType = new Map<string, DataFlowNodeExtension>();

/** 已注册业务属性控件：控件 type → 组件 */
const customPropertyEditors = new Map<string, Component>();

/** 懒加载函数包装为异步组件；组件本体原样返回 */
function toComponent(input: DataFlowRendererInput): Component {
  if (typeof input === "function") {
    return defineAsyncComponent(input as () => Promise<Component | { default: Component }>);
  }
  return input;
}

/**
 * 业务节点渲染键 → 异步组件；内置节点与通用节点由画布层内置组件表解析
 *
 * @param input 扩展注册项提供的渲染器形态
 * @returns 可直接用于组件渲染的组件
 */
export function toDataFlowComponent(input: DataFlowRendererInput): Component {
  return toComponent(input);
}

/** 校验单个节点扩展（渲染键前缀/重复注册/后端类型分段/展示配置完整性） */
function assertNodeValid(item: DataFlowNodeExtension): void {
  const { type, nodeType, config } = item;
  if (!type || !type.startsWith(DATA_FLOW_CUSTOM_PREFIX) || type.length <= DATA_FLOW_CUSTOM_PREFIX.length) {
    throw new Error(
      `[Openloom] 数据流自定义节点 type "${String(type)}" 不合法：必须以 "${DATA_FLOW_CUSTOM_PREFIX}" 为前缀且前缀后有名称` +
        `（如 "${DATA_FLOW_CUSTOM_PREFIX}hcmSample"），画布渲染键不得与内置节点冲突`
    );
  }
  if (BUILTIN_RENDER_TYPES.has(type)) {
    throw new Error(`[Openloom] 数据流自定义节点 "${type}" 与内置节点渲染键冲突，禁止覆盖内置节点`);
  }
  if (customNodes.has(type)) {
    throw new Error(`[Openloom] 数据流自定义节点 "${type}" 已被注册，禁止重复注册/覆盖`);
  }
  // 后端类型必须走 biz 分段：业务不得冒充 builtin，否则启动期与后端注册表产生语义歧义
  const expectedBizSegment = nodeType?.startsWith(BIZ_NODE_PREFIX) && nodeType.length > BIZ_NODE_PREFIX.length;
  if (!expectedBizSegment) {
    throw new Error(
      `[Openloom] 数据流自定义节点 "${type}" 的 nodeType "${String(nodeType)}" 不合法：` +
        `必须按 "biz:{模块}:{节点}" 分段声明（与后端 NodeHandler.type 对齐）`
    );
  }
  if (nodeType.startsWith(BUILTIN_NODE_PREFIX)) {
    throw new Error(`[Openloom] 数据流自定义节点 "${type}" 不得声明内置分段 "${BUILTIN_NODE_PREFIX}"`);
  }
  if (customNodesByNodeType.has(nodeType)) {
    throw new Error(`[Openloom] 数据流节点后端类型 "${nodeType}" 已被 "${customNodesByNodeType.get(nodeType)!.type}" 注册，禁止重复`);
  }
  if (!config || !config.label) {
    throw new Error(`[Openloom] 数据流自定义节点 "${type}" 缺少 config.label（节点库与画布显示名称）`);
  }
  if (!NODE_GROUPS.includes(config.group)) {
    throw new Error(
      `[Openloom] 数据流自定义节点 "${type}" 的 config.group "${String(config.group)}" 不合法：合法值为 read/process/script/flow/write/var/output/other`
    );
  }
}

/**
 * 注册业务自定义数据流扩展
 *
 * @param ext createOpenloomApp({ dataFlow }) 载荷，未传时不做任何事
 */
export function registerDataFlowExtensions(ext?: DataFlowExtensions): void {
  if (!ext) return;

  for (const { type, editor } of ext.propertyEditors ?? []) {
    if (!type || !type.startsWith("x-") || type.length <= 2) {
      throw new Error(
        `[Openloom] 数据流自定义属性控件 type "${String(type)}" 不合法：必须以 "x-" 为前缀且前缀后有名称`
      );
    }
    if (BUILTIN_PROPERTY_EDITOR_TYPE_SET.has(type)) {
      throw new Error(`[Openloom] 数据流自定义属性控件 "${type}" 与内置控件类型冲突，禁止覆盖`);
    }
    if (customPropertyEditors.has(type)) {
      throw new Error(`[Openloom] 数据流自定义属性控件 "${type}" 已被注册，禁止重复注册/覆盖`);
    }
    customPropertyEditors.set(type, toComponent(editor));
  }

  for (const item of ext.nodes ?? []) {
    assertNodeValid(item);
    const node: DataFlowNodeExtension = item.renderer
      ? { ...item, renderer: toComponent(item.renderer) }
      : { ...item };
    customNodes.set(node.type, node);
    customNodesByNodeType.set(node.nodeType, node);
  }
}

/**
 * 后端节点类型 → 画布渲染键
 * builtin:key → df-key；biz:* 且已注册 → 扩展项渲染键；否则 → 通用渲染键
 *
 * @param nodeType 后端节点类型（builtin:* / biz:*）
 * @returns 渲染键
 */
export function toDataFlowRenderType(nodeType: string): string {
  if (nodeType?.startsWith(BUILTIN_NODE_PREFIX)) {
    const renderType = `${DATA_FLOW_BUILTIN_RENDER_PREFIX}${nodeType.substring(BUILTIN_NODE_PREFIX.length)}`;
    return BUILTIN_RENDER_TYPES.has(renderType) ? renderType : DATA_FLOW_GENERIC_RENDER_TYPE;
  }
  return customNodesByNodeType.get(nodeType)?.type ?? DATA_FLOW_GENERIC_RENDER_TYPE;
}

/**
 * 画布渲染键 → LogicFlow 注册类型
 *
 * @param renderType 渲染键
 * @returns LogicFlow 节点类型
 */
export function toDataFlowLfType(renderType: string): string {
  return `${DATA_FLOW_LF_PREFIX}${renderType}`;
}

/**
 * 后端节点类型 → LogicFlow 注册类型（画布注册与节点创建共用）
 *
 * @param nodeType 后端节点类型（builtin:* / biz:*）
 * @returns LogicFlow 节点类型
 */
export function getDataFlowLfType(nodeType: string): string {
  return toDataFlowLfType(toDataFlowRenderType(nodeType));
}

/**
 * LogicFlow 节点类型 → 渲染键
 *
 * @param lfType LogicFlow 节点类型
 * @returns 渲染键；非数据流前缀返回 null
 */
export function parseDataFlowRenderType(lfType: string): string | null {
  return lfType?.startsWith(DATA_FLOW_LF_PREFIX) ? lfType.substring(DATA_FLOW_LF_PREFIX.length) : null;
}

/**
 * 渲染键 → 后端节点类型（保存图数据时回写 node.type）
 *
 * @param renderType 渲染键
 * @returns 后端节点类型；未知渲染键返回 null
 */
export function toDataFlowNodeType(renderType: string): string | null {
  // 业务前缀 df-x- 同样以 df- 开头，必须先判定，否则会被内置分支吞掉
  if (renderType.startsWith(DATA_FLOW_CUSTOM_PREFIX)) {
    return customNodes.get(renderType)?.nodeType ?? null;
  }
  if (renderType.startsWith(DATA_FLOW_BUILTIN_RENDER_PREFIX)) {
    const key = renderType.substring(DATA_FLOW_BUILTIN_RENDER_PREFIX.length);
    return BUILTIN_RENDER_TYPES.has(renderType) ? `${BUILTIN_NODE_PREFIX}${key}` : null;
  }
  return null;
}

/**
 * 按渲染键取业务节点扩展项
 *
 * @param renderType 渲染键
 * @returns 扩展项；内置/通用渲染键返回 undefined
 */
export function getDataFlowNodeExtension(renderType: string): DataFlowNodeExtension | undefined {
  return customNodes.get(renderType);
}

/**
 * 按控件类型取业务属性控件
 *
 * @param type 控件类型
 * @returns 组件；未注册返回 undefined（由属性面板回退只读展示）
 */
export function getDataFlowPropertyEditor(type: string): Component | undefined {
  return customPropertyEditors.get(type);
}

/**
 * 重置全部业务注册（仅测试使用：模块级注册表在用例间需要隔离）
 */
export function resetDataFlowExtensionsForTest(): void {
  customNodes.clear();
  customNodesByNodeType.clear();
  customPropertyEditors.clear();
}
