<template>
  <!--
    皮肤外壳：只读/禁用皮肤类挂在渲染器外层容器上（display:contents 不生成布局盒子），
    不下传给渲染器本身——部分渲染器模板是多根（上传、AI 对话、移动端弹层类），class 落到
    fragment 根会同时触发 Vue 的 extraneous attrs 告警并让皮肤失效。皮肤规则都是后代/继承形式，
    挂外壳与挂控件根等价；渲染器自身的尺寸样式仍经 :style 透传。
  -->
  <div
    v-if="!isHidden"
    class="openloom-renderer-shell"
    :class="{ 'openloom-perm-readonly': readonlySkin, 'openloom-field-disabled': fieldDisabledSkin }"
    style="display: contents"
  >
    <component
      ref="rendererRef"
      :is="rendererComponent"
      v-bind="$attrs"
      :schema="renderSchema"
      :mode="mode"
      :style="rendererStyle"
      :model-value="effectiveModelValue"
      :event-handlers="eventHandlers"
      @update:model-value="handleModelUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  inject,
  provide,
  onBeforeMount,
  onMounted,
  onBeforeUpdate,
  onUpdated,
  onBeforeUnmount,
  onUnmounted,
  type Component
} from "vue";
import type { ApiDefinition, ComponentSchema } from "../types";
import { rendererMap } from "./rendererMap";
import { mobileRendererMap } from "./mobileRendererMap";
import { mobileSafePcRenderers } from "./mobileSafePcRenderers";
import { getCustomRenderer } from "../extension/customRenderers";
import { applyLockedPlaceholder, resolveReadonly, shouldSkinFieldDisabled } from "./permReadonlyPolicy";
import { FORM_DISABLED_KEY } from "./formContext";
import DefaultRenderer from "./DefaultRenderer.vue";
import FallbackRenderer from "./mobile/FallbackRenderer.vue";
import OnlineRenderer from "../online/OnlineRenderer.vue";
import { isOnlineComponentType } from "../online/constants";
import { useEventHandlers, executeLifecycleEvent } from "../hooks/useEventHandlers";
import type { EventContext } from "../hooks/eventContext";
import { DESIGNER_INJECTION_KEY, useCurrentDevice } from "../hooks/useDesigner";
import { createComponentAPI, chainWithToken, captureToken, COMPONENT_API_KEY } from "../hooks/useComponentAPI";
import { executeApi, resolveTemplateVars } from "../hooks/useApiExecutor";
import { useFileRegistry } from "../hooks/useFileRegistry";
import { maybeWarnDisabledEmit } from "./disabledEmitWarning";
import { normalizeComponentStyle } from "../utils/componentStyle";
import {
  RUNTIME_STATES_KEY,
  getRuntimeState,
  registerComponentInstance,
  unregisterComponentInstance
} from "../hooks/useRuntimeState";
import { DYNAMIC_ROWS_CELL_KEY } from "../hooks/useDynamicRowsContext";
import { LOOP_CELL_KEY } from "../hooks/useLoopContext";
import { CONTAINER_COMPONENT_ID_KEY } from "../hooks/useContainerContext";
import http from "@/api/index";

// 外壳 div 是模板根：关闭自动继承，外部 attrs 显式透传给内部渲染器（皮肤类由外壳自己承担）
defineOptions({ inheritAttrs: false });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: any];
}>();

// 组件实例引用（用于注册到组件实例表，供 api.callMethod 调用）
const rendererRef = ref(null);

// inject 表单数据（由 PageRenderer provide）
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
// inject 页面 Schema（由 PageRenderer provide，预览和渲染模式可用）
const injectedPageSchema = inject<import("vue").Ref<import("../types").PageSchema>>("designerPageSchema", undefined!);
// inject mountedAll 注册函数（由 PageRenderer provide，可选注入；默认值用于规避设计画布等无 provider 场景的 Vue injection 警告）
const registerMountedAll = inject<(cb: () => void) => number | undefined>("designerRegisterMountedAll", undefined!);
const notifyInnerMounted = inject<(key: number) => void>("designerNotifyInnerMounted", undefined!);

// inject 设计器上下文（可选，在设计器中可用，独立渲染时不可用）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// 当前生效的渲染设备：PageRenderer 注入优先（独立渲染/预览弹窗场景），其次设计器上下文（设计画布场景），默认 pc
const currentDevice = useCurrentDevice();

// inject 运行时状态（由预览/渲染入口 provide，设计模式下为 null）
const runtimeStates = inject(RUNTIME_STATES_KEY, null);

// inject 表单级禁用（PC/移动端表单容器 provide，无容器时默认 false）
const formDisabled = inject(FORM_DISABLED_KEY, computed(() => false));

// 表单级文件登记表（由 PageRenderer provide）：动态页保存端点自动携带附件移除清单
const fileRegistry = useFileRegistry();

/** 合并运行时状态覆盖后的 schema（只读折算之前） */
const mergedSchema = computed<ComponentSchema>(() => {
  const rs = runtimeState.value;
  if (!rs) return props.schema;
  const hasOverride =
    rs.readonly !== undefined ||
    rs.disabled !== undefined ||
    rs.hidden !== undefined ||
    rs.loading !== undefined ||
    (rs.propOverrides && Object.keys(rs.propOverrides).length > 0);
  if (!hasOverride) return props.schema;
  return {
    ...props.schema,
    hidden: rs.hidden ?? props.schema.hidden,
    props: {
      ...(props.schema.props || {}),
      // 通用属性覆盖（propOverrides，由 api.setProp 设置）
      ...(rs.propOverrides || {}),
      // 专用方法（readonly/disabled/loading，与 setProp 同层覆盖，后执行者生效）
      ...(rs.readonly !== undefined ? { readonly: rs.readonly } : {}),
      ...(rs.disabled !== undefined ? { disabled: rs.disabled } : {}),
      ...(rs.loading !== undefined ? { loading: rs.loading } : {})
    }
  };
});

/**
 * 只读语义的折算结果：`readonly=true` 且未硬禁用的表单字段按控件能力决定「原生只读」或「回退禁用」。
 *
 * 承载「可读不可改」语义（节点字段权限 READONLY、详情查看态、明细列只读、设计期 readonly）；
 * 显式禁用（api.setDisabled、表单级禁用）仍是 disabled，优先灰化。容器组件不参与折算——
 * 明细容器的 readonly 要传给单元格（见 buildCellSchema 的 columnLocked）。
 */
const readonlyResolution = computed(() =>
  resolveReadonly(
    props.schema.type,
    currentDevice.value,
    props.schema.input,
    Array.isArray(props.schema.children),
    mergedSchema.value.props
  )
);

/**
 * 传给渲染器的 schema：不支持只读语义的控件折回 disabled。
 *
 * 兜底价值：任何未适配 readonly 的内置物料、未声明 respondsTo: ["readonly"] 的自定义组件，
 * 其 disabled 内核语义不变（仍不可写），只读外观由 `.openloom-perm-readonly` 皮肤还原。
 */
const renderSchema = computed<ComponentSchema>(() => {
  const merged = mergedSchema.value;
  const resolved = readonlyResolution.value.intent ? { ...merged, props: readonlyResolution.value.props } : merged;
  // 锁定态（禁用/只读/表单级禁用）不显示占位提示，避免"请输入"却无法输入
  return applyLockedPlaceholder(resolved, formDisabled.value);
});

/**
 * 是否给渲染器挂只读皮肤。
 *
 * class 挂在模板根的外壳容器上（见模板注释），不再依赖渲染器根节点单根——
 * 上传、AI 对话、移动端弹层类渲染器的模板天然多根，attr fallthrough 落不下去。
 * 移动端只读皮肤由各物料自行绑定同名 class（见 mobile/*Renderer.vue），此处 skin 恒为 false。
 */
const readonlySkin = computed(() => readonlyResolution.value.skin);

/**
 * 是否给渲染器根元素挂「禁用」皮肤（标签灰化）。
 *
 * EP 的表单项标签不随控件 disabled 变灰，需由入口统一挂 class。
 * 只看真禁用：显式 disabled（属性面板 / api.setDisabled）与表单级禁用；
 * 只读（含权限只读折回 disabled）不挂，标签保持正常色，由 `.openloom-perm-readonly` 还原。
 */
const fieldDisabledSkin = computed(() => shouldSkinFieldDisabled(mergedSchema.value, formDisabled.value));

/** 组件根节点样式：统一 border-box，避免宽高与内边距叠加撑破父容器 */
const rendererStyle = computed(() => normalizeComponentStyle(props.schema.style));

// 渲染/预览模式下，运行时或 schema 标记隐藏的组件不渲染
// 运行时 hidden 优先于 schema.hidden（与 renderSchema 逻辑一致，后执行者覆盖先前的）
// 对话框组件（dialog / mobileDialog）自行管理显隐（v-model / van-popup），不受 isHidden 控制
const isHidden = computed(() => {
  if (props.mode !== "render" && props.mode !== "preview") return false;
  if (props.schema.type === "dialog" || props.schema.type === "mobileDialog") return false;
  const rs = runtimeState.value;
  return (rs?.hidden ?? props.schema.hidden) === true;
});

// 优先使用运行时状态中 api.setValue 设置的值，其次 prop 传入的 modelValue，再从 formData 读取，最后回退到 defaultValue
const effectiveModelValue = computed(() => {
  const rs = runtimeState.value;
  if (rs?.hasValue) return rs.value;
  if (props.modelValue !== undefined) return props.modelValue;
  if (formData && props.schema.field) return formData[props.schema.field];
  return props.schema.props?.defaultValue;
});

// 值上报计数：仅在告警模块内用于跳过实例首次 emit（初始化规范化上报属正常行为，见 disabledEmitWarning.ts）
let emitSeq = 0;

function handleModelUpdate(value: any) {
  emitSeq += 1;
  maybeWarnDisabledEmit({
    mode: props.mode,
    type: props.schema.type,
    id: props.schema.id,
    label: props.schema.label,
    device: currentDevice.value,
    mergedProps: renderSchema.value.props,
    emitSeq
  });
  emit("update:modelValue", value);
  // 嵌套在容器中时通过 inject 的 setter 更新 formData
  // DynamicRows 单元格内的组件由 CellFormWrapper + onCellUpdate 管理行数据同步，
  // 循环容器单元格内的组件由 LoopCellWrapper + onCellUpdate 管理行数据同步，
  // 均不应调用 setField，否则会将单元格字段名（如 f1）写入顶层 formData
  if (setField && props.schema.field && !dynamicRowsCell && !loopCell) {
    setField(props.schema.field, value);
  }
  // 组件自身触发的变化 → 清除 api.setValue 的运行时值标记
  // 后续 effectiveModelValue 回落为从 formData 读取，保持数据一致性
  if (runtimeStates && props.schema.id && runtimeStates[props.schema.id]?.hasValue) {
    runtimeStates[props.schema.id] = { ...runtimeStates[props.schema.id], hasValue: false };
  }
}

// 根据设备类型选择渲染器：mobile 使用 Vant 渲染器，否则使用 Element Plus 渲染器
// 移动端 App 不注册 Element Plus，因此不再回退任意 PC 渲染器（会渲染成 EP 空壳）：
// 移动渲染器 → 自定义移动渲染器 → 无 EP 依赖的 PC 渲染器白名单 → 只读兜底 → 未知组件提示。
// 例外：带 children 的容器（card/space/dialog 等）保留 PC 渲染器——换成只读兜底会连子组件一起丢失，
// 而 PC 容器在未注册 EP 时降级为原生元素，子组件仍可见（即改造前的既有表现）。
// 内置表优先、自定义表兜底（x- 前缀规则保证二者不会撞名，先后顺序仅为性能）；两表均为非响应式 Map，注册仅发生在启动期
const rendererComponent = computed(() => {
  const type = props.schema.type;
  if (currentDevice.value === "mobile") {
    const mobileRenderer = (mobileRendererMap as Record<string, Component>)[type] || getCustomRenderer(type, "mobile");
    if (mobileRenderer) return mobileRenderer;
    if (isOnlineComponentType(type)) return OnlineRenderer;
    if (mobileSafePcRenderers[type]) return mobileSafePcRenderers[type];
    const pcRenderer = (rendererMap as Record<string, Component>)[type] || getCustomRenderer(type, "pc");
    if (props.schema.children?.length && pcRenderer) return pcRenderer;
    return pcRenderer ? FallbackRenderer : DefaultRenderer;
  }
  return (
    (rendererMap as Record<string, Component>)[type] ||
    getCustomRenderer(type, "pc") ||
    (isOnlineComponentType(type) ? OnlineRenderer : DefaultRenderer)
  );
});

// 创建组件操作 API（优先使用设计器上下文的 pageSchema，回退到 inject 的 pageSchema）
const pageSchema = designerContext?.pageSchema ?? injectedPageSchema?.value;
const componentAPI =
  pageSchema && formData
    ? createComponentAPI(pageSchema, formData, runtimeStates, setField, () => currentDevice.value)
    : undefined;

/** 平台数据写入端点：命中时请求体自动携带附件移除清单，成功后收敛文件登记表 */
const FILE_CLEANUP_ENDPOINTS = [
  "/bizData/save",
  "/bizData/editSubmit",
  "/flow/approve",
  "/flow/submit",
  "/flow/save"
];

/** 是否为平台数据写入端点（去掉查询串与尾斜杠后按结尾匹配，兼容上下文前缀） */
function isFileCleanupEndpoint(url: string): boolean {
  const path = (url || "").split("?")[0].replace(/\/+$/, "");
  return FILE_CLEANUP_ENDPOINTS.some(endpoint => path === endpoint || path.endsWith(endpoint));
}

/**
 * 本次调用应携带的附件移除清单；无法安全注入时返回 null。
 *
 * 只有配置型接口且开启 paramsAsBody 时调用方参数才是请求体，其余模式（GET query、
 * 固定 JSON 模板、表单键值、代码型接口）注入不进去——这些端点需自行透传（明确限制）。
 */
function resolveRemovedFileIds(apiDef: ApiDefinition, params?: any): string[] | null {
  if (!fileRegistry || !componentAPI) return null;
  if (apiDef.type !== "config" || !apiDef.paramsAsBody) return null;
  const method = apiDef.method || "get";
  if (method !== "post" && method !== "put") return null;
  if (!isFileCleanupEndpoint(resolveTemplateVars(apiDef.url || "", componentAPI))) return null;
  const current = fileRegistry.getRemovedFileIds(formData || {});
  const provided: string[] = Array.isArray(params?.removedFileIds) ? params.removedFileIds.map(String) : [];
  return Array.from(new Set([...provided, ...current]));
}

/** 调用已定义的接口（通过接口 ID 查找 pageSchema.apis 并执行） */
async function callApi(apiId: string, params?: any): Promise<any> {
  const token = captureToken();
  if (!pageSchema?.apis?.length) {
    throw new Error(`接口管理中没有定义任何接口`);
  }
  const apiDef = pageSchema.apis.find(a => a.id === apiId);
  if (!apiDef) {
    throw new Error(`未找到 ID 为 "${apiId}" 的接口定义`);
  }
  if (!componentAPI) {
    throw new Error(`组件操作 API 不可用`);
  }
  const removedFileIds = resolveRemovedFileIds(apiDef, params);
  const body = removedFileIds ? { ...(params || {}), removedFileIds } : params;
  const result = await chainWithToken(
    executeApi(apiDef, {
      formData: formData || {},
      api: componentAPI,
      http,
      globalApiCacheDuration: pageSchema?.globalApiCacheDuration,
      params: body
    }),
    token
  );
  // 保存/审批成功：已落库的附件不再是「会话新上传」，移除清单也随之收敛
  if (removedFileIds) fileRegistry?.commit(formData || {});
  return result;
}

// DynamicRows 行上下文（仅在动态行单元格内有值）
const dynamicRowsCell = inject(DYNAMIC_ROWS_CELL_KEY, undefined);
// 循环容器行上下文（仅在循环容器单元格内有值）
const loopCell = inject(LOOP_CELL_KEY, undefined);
// 行单元格上下文（动态行优先，其次循环容器），用于事件处理器中注入当前行数据
const cellContext = dynamicRowsCell ?? loopCell;

// 复合注册键：重复渲染上下文（动态行/卡片列表/循环容器）中各行复用同一 schema.id，
// 实例注册表单一 ID 只能保存一个实例，故额外以 `${容器ID}_${行索引}_${组件ID}` 注册，
// 供 api.scrollTo 定位具体某行的实例（嵌套时以最近一层上下文为准）。
// 循环容器内 schema.id 已被追加 __loop_${index} 后缀，复合键改用克隆前的原始 childId
const compositeInstanceId = computed<string | undefined>(() => {
  if (dynamicRowsCell) {
    return `${dynamicRowsCell.containerId}_${dynamicRowsCell.rowIndex}_${props.schema.id}`;
  }
  if (loopCell) {
    return `${loopCell.containerId}_${loopCell.rowIndex}_${loopCell.childId}`;
  }
  return undefined;
});

// 插槽宿主容器 ID（由在自身插槽中渲染子组件的容器渲染器 provide，如业务列表工具栏、表格头部）
const hostContainerId = inject(CONTAINER_COMPONENT_ID_KEY, undefined);

// 所属容器组件 ID：重复渲染上下文（动态行/卡片列表/循环容器）的容器 ID 更贴近当前组件，优先；
// 其次为插槽宿主容器 ID。供子组件事件代码 api.callMethod(containerComponentId, ...) 调用容器方法
const containerComponentId = computed<string | undefined>(() => cellContext?.containerId ?? hostContainerId?.value);

// 当前组件的运行时状态：单元格上下文（动态行/卡片列表/循环容器）中合并「复合键状态（api 按行操作）」与
// 「schema.id 状态（全行操作）」，复合键字段级覆盖 schema.id；propOverrides 深合并（避免全行设 icon 后
// 单行设 text 丢失 icon）；无复合键状态时回退 schema.id 状态（现有全行操作行为不变）。
// 当前行额外合并「负索引复合键状态（api 用 -N 定位倒数第 N 行）」，行数变化后自动跟随
const negativeIndexKey = computed<string | undefined>(() => {
  if (!cellContext || !cellContext.rows?.length) return undefined;
  // 行 i 的负索引 = i - 行数（最后一行 -1、倒数第二行 -2...），每行仅匹配一个负索引键
  const negativeIndex = cellContext.rowIndex - cellContext.rows.length;
  if (negativeIndex >= 0) return undefined;
  const childId = dynamicRowsCell ? props.schema.id : loopCell?.childId;
  if (!childId) return undefined;
  return `${cellContext.containerId}_${negativeIndex}_${childId}`;
});

const runtimeState = computed(() => {
  if (!runtimeStates) return undefined;
  const base = getRuntimeState(runtimeStates, props.schema.id) || {};
  const ownKey = compositeInstanceId.value;
  if (!ownKey) return Object.keys(base).length ? base : undefined;
  const own = getRuntimeState(runtimeStates, ownKey) || {};
  // 负索引复合键（倒数第 N 行通用操作）状态：仅对应行合并，优先级介于 schema.id 与精确行键之间
  const last = negativeIndexKey.value ? getRuntimeState(runtimeStates, negativeIndexKey.value) || {} : {};
  if (!Object.keys(own).length && !Object.keys(last).length) return Object.keys(base).length ? base : undefined;
  return {
    ...base,
    ...last,
    ...own,
    propOverrides: { ...(base.propOverrides || {}), ...(last.propOverrides || {}), ...(own.propOverrides || {}) }
  };
});

// provide API 上下文，供子组件（如 DynamicRowsRenderer）inject 使用
provide(COMPONENT_API_KEY, { componentAPI, callApi });

// 事件上下文
const eventContext = computed<EventContext>(() => ({
  formData: formData || {},
  componentId: props.schema.id,
  containerComponentId: containerComponentId.value,
  componentAPI,
  callApi,
  rows: cellContext?.rows,
  row: cellContext?.row,
  rowIndex: cellContext?.rowIndex,
  field: cellContext?.field
}));

// 根据 schema.events 生成事件处理器（仅预览/渲染模式生效）
const { eventHandlers } = useEventHandlers(
  () => props.schema,
  () => props.mode,
  () => eventContext.value
);

// ============================================================
// 生命周期事件触发（仅预览/渲染模式生效）
// ============================================================
const isRuntimeMode = () => props.mode === "preview" || props.mode === "render";

/** 执行指定生命周期事件的辅助函数 */
function fireLifecycle(lcName: string) {
  if (!isRuntimeMode()) return;
  const action = props.schema.lifecycleEvents?.[lcName];
  if (action) executeLifecycleEvent(action, eventContext.value);
}

// beforeCreate / created：setup 阶段触发
fireLifecycle("beforeCreate");
fireLifecycle("created");

// beforeMount / mounted
onBeforeMount(() => fireLifecycle("beforeMount"));

// 实例注册 + mounted 生命周期的统一入口（rendererRef 绑定后调用）。
// rendererMap 全部为 defineAsyncComponent 异步渲染器：模板 ref 由 Vue 转移到内部组件
// vnode，在异步 chunk 加载完成、内部渲染器真正挂载后才绑定（晚于本组件的 onMounted），
// 因此注册与 mounted 必须响应式跟随 ref 绑定，而非挂载时一次性判断——否则注册永久缺失、
// mounted 事件早于渲染器就绪，api.callMethod 报"组件ID 未找到"
let mountedFired = false;
let mountedAllKey: number | null | undefined = null;

function syncInstance() {
  const inst = rendererRef.value;
  if (!inst) return;
  registerComponentInstance(props.schema.id, inst);
  // 重复渲染上下文内额外以复合键注册，供 api.scrollTo 定位具体某行
  if (compositeInstanceId.value) {
    registerComponentInstance(compositeInstanceId.value, inst);
  }
  if (!mountedFired) {
    mountedFired = true;
    fireLifecycle("mounted");
  }
  if (mountedAllKey != null) {
    notifyInnerMounted?.(mountedAllKey);
    mountedAllKey = null;
  }
}

// flush: "post" 确保在设置 ref 的 post 渲染 effect 之后执行
watch(rendererRef, () => syncInstance(), { flush: "post" });

onMounted(() => {
  // 同步渲染器（DefaultRenderer 静态导入）的 ref 在 onMounted 前已绑定，watch 不会触发，此处兜底
  syncInstance();
  // 注册 mountedAll 回调（由 PageRenderer 在页面挂载完成且所有已注册组件就绪后统一触发）
  if (isRuntimeMode() && props.schema.lifecycleEvents?.mountedAll && registerMountedAll) {
    mountedAllKey = registerMountedAll(() => fireLifecycle("mountedAll"));
    // ref 已绑定的（同步渲染器/注册晚于挂载），直接上报就绪
    if (rendererRef.value && mountedAllKey != null) {
      notifyInnerMounted?.(mountedAllKey);
      mountedAllKey = null;
    }
  }
});

// schema.id 变化时更新注册表
watch(
  () => props.schema.id,
  (newId, oldId) => {
    if (oldId) unregisterComponentInstance(oldId);
    if (newId && rendererRef.value) {
      registerComponentInstance(newId, rendererRef.value);
    }
  }
);

// 复合注册键变化（容器 ID/行索引/组件 ID 变化）时重新注册
watch(compositeInstanceId, (newKey, oldKey) => {
  if (oldKey) unregisterComponentInstance(oldKey);
  if (newKey && rendererRef.value) {
    registerComponentInstance(newKey, rendererRef.value);
  }
});

// beforeUpdate / updated
onBeforeUpdate(() => fireLifecycle("beforeUpdate"));
onUpdated(() => fireLifecycle("updated"));

// beforeUnmount / unmounted
onBeforeUnmount(() => {
  if (props.schema.id) unregisterComponentInstance(props.schema.id);
  if (compositeInstanceId.value) unregisterComponentInstance(compositeInstanceId.value);
  // 内部渲染器尚未挂载即卸载（如快速隐藏切换）：上报就绪避免永久阻塞页面 mountedAll
  if (mountedAllKey != null) {
    notifyInnerMounted?.(mountedAllKey);
    mountedAllKey = null;
  }
  fireLifecycle("beforeUnmount");
});
onUnmounted(() => fireLifecycle("unmounted"));
</script>
