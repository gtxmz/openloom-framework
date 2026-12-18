<template>
  <div
    class="page-renderer-wrapper"
    :class="{
      'page-renderer-wrapper--mobile': device !== 'pc',
      'page-renderer-wrapper--fill-height': mobileFillHeight
    }"
    :style="wrapperStyle"
  >
    <div class="page-renderer" :style="pageStyle">
      <!-- PC：使用 Element Plus -->
      <template v-if="device === 'pc'">
        <component
          :is="'el-watermark'"
          :content="watermarkContent"
          :font="watermarkFont"
          :rotate="watermarkRotate"
          style="height: 100%"
        >
          <component
            :is="'el-form'"
            v-if="hasFormFields"
            ref="formRef"
            :model="formData"
            :label-width="labelWidth"
            :label-position="labelPosition"
            @submit.prevent="handleSubmit"
          >
            <template v-for="component in schema.components" :key="component.id">
              <ComponentRenderer
                :schema="component"
                :mode="props.mode"
                :model-value="getFieldValue(component)"
                @update:model-value="setFieldValue(component, $event)"
              />
            </template>
          </component>
          <template v-else>
            <template v-for="component in schema.components" :key="component.id">
              <ComponentRenderer :schema="component" :mode="props.mode" />
            </template>
          </template>
        </component>
      </template>

      <!-- 移动端：不使用 Element Plus 组件 -->
      <!-- 外层包裹下拉刷新（仅移动端生效，可通过 pageProps.pullRefresh 配置开关，默认开启） -->
      <!-- pullLocked：触摸起点落在内部可滚动容器内时锁定本次手势，避免内部滚动/手势误触发整页下拉 -->
      <template v-else>
        <van-pull-refresh
          v-model="refreshing"
          :disabled="!pullRefreshEnabled || pullLocked"
          @refresh="onPullRefresh"
          @touchstart="lockIfInsideScrollArea"
          @touchend="unlockPull"
          @touchcancel="unlockPull"
        >
          <template v-for="component in schema.components" :key="component.id">
            <ComponentRenderer
              :schema="component"
              :mode="props.mode"
              :model-value="getFieldValue(component)"
              @update:model-value="setFieldValue(component, $event)"
            />
          </template>
        </van-pull-refresh>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  reactive,
  computed,
  watch,
  provide,
  inject,
  toRef,
  onMounted,
  onBeforeUnmount,
  onUnmounted,
  nextTick
} from "vue";
import type { PageSchema, ComponentSchema, DeviceType } from "../types";
import ComponentRenderer from "../materials/ComponentRenderer.vue";
import { executeLifecycleEvent } from "../hooks/useEventHandlers";
import { createPageEventContext, type EventContext } from "../hooks/eventContext";
import { createComponentAPI, type ComponentAPI } from "../hooks/useComponentAPI";
import { executeApi } from "../hooks/useApiExecutor";
import http from "@/api/index";
import { RENDER_DEVICE_KEY } from "../hooks/useDesigner";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "../hooks/useRuntimeState";
import { createFileRegistry, provideFileRegistry } from "../hooks/useFileRegistry";
import { isFieldOwnedContainer } from "../constants/container";
import { collectChildArrays } from "../utils/componentSlots";
import {
  composePageErrors,
  collectMissingRequiredFields,
  findFieldElementByName,
  findFormFieldElement,
  pickInvalidMessages,
  providePageValidation,
  revealFieldError,
  type PageValidationEntry
} from "./pageValidation";

const props = withDefaults(
  defineProps<{
    schema: PageSchema;
    initialData?: Record<string, any>;
    labelWidth?: string;
    labelPosition?: "left" | "right" | "top";
    /** 渲染设备（决定 ComponentRenderer 选择 PC/Mobile 渲染器，无设计器上下文的独立渲染场景使用） */
    device?: DeviceType;
    /** 下拉刷新时重新加载页面 schema 的回调（动态页面场景重新拉取最新页面配置并触发重新渲染；不传则仅刷新数据） */
    reloadSchema?: () => Promise<void>;
    /**
     * 渲染模式：render=正式页面（在线组件只读已发布产物），preview=预览（在线组件读最新草稿）
     * 缺省 render，保持正式页面行为不变
     */
    mode?: "preview" | "render";
  }>(),
  {
    labelWidth: "100px",
    labelPosition: "right",
    device: "pc",
    mode: "render"
  }
);

const emit = defineEmits<{
  submit: [data: Record<string, any>];
  change: [field: string, value: any, data: Record<string, any>];
}>();

// 表单引用
const formRef = ref<any>();

// 表单数据（响应式）
const formData = reactive<Record<string, any>>({});

// 提供给嵌套子组件访问表单数据（解决容器内表单组件无法双向绑定的问题）
provide("designerFormData", formData);
// 整页校验注册表：form 容器/明细/卡片列表在 setup 中注册自身 validate，提交时统一调用
const pageValidators = providePageValidation();
provide("designerPageSchema", toRef(props, "schema"));
// 提供渲染设备，使 ComponentRenderer 在无设计器上下文时也能选择对应平台的渲染器
provide(
  RENDER_DEVICE_KEY,
  computed(() => props.device)
);
/**
 * 写入表单字段：组件事件（designerSetField）与页面级事件 api.setValue 共用。
 * 不在此处 emit change：由下方 watch(formData, { deep: true }) 统一同步，
 * 避免与 JS 事件代码直接修改 formData 属性的场景重复触发
 */
function setFormField(field: string, value: any) {
  formData[field] = value;
}
provide("designerSetField", setFormField);

// 运行时状态（api.setVisible/setDisabled/setReadonly/setLoading/setProp 的写入目标）：
// 上层预览/表单入口已 provide 则沿用（跨弹窗共享同一份，保持现有清空/联动语义）；
// 独立渲染入口（动态页面等）未 provide 时自建兜底，避免状态写入被静默丢弃导致 api.setXXX 全部无效果
const runtimeStates = inject(RUNTIME_STATES_KEY, null) ?? createRuntimeStates();
provide(RUNTIME_STATES_KEY, runtimeStates);

// 文件登记表（附件删除语义：删除只改表单值，保存/审批生效后才由后端清理真实文件）：
// 每个 PageRenderer 独立自建，不继承父级——嵌套弹窗表单的附件混入会互相污染移除清单
const fileRegistry = createFileRegistry();
provideFileRegistry(fileRegistry);

// 深度监听 formData 变化，统一触发 change 事件：
// - 组件交互（designerSetField / setFieldValue）修改 formData
// - 事件代码中直接修改 formData 属性（如 formData.xxx = ...）
// 两者都会同步到预览界面右侧的“实时表单数据”面板（PreviewDialog）
watch(formData, val => emit("change", "", val, { ...val }), { deep: true });

// ============================================================
// mountedAll 生命周期事件支持
// 收集注册了 mountedAll 事件的组件回调：页面挂载完成且所有已注册组件的
// 内部渲染器（defineAsyncComponent 异步加载）真正挂载后统一触发；
// mountedAll 已触发后新挂载的组件（弹窗内容等）立即触发其回调
// ============================================================
const mountedAllCallbacks = new Map<number, () => void>();
const pendingMountedAll = new Set<number>();
let mountedAllSeq = 0;
provide("designerRegisterMountedAll", (cb: () => void) => {
  const key = ++mountedAllSeq;
  mountedAllCallbacks.set(key, cb);
  if (pageMountedAllTriggered) {
    cb();
    return key;
  }
  pendingMountedAll.add(key);
  return key;
});
provide("designerNotifyInnerMounted", (key: number) => {
  if (!pendingMountedAll.delete(key)) return;
  triggerMountedAll();
});

// ============================================================
// 页面级生命周期事件触发
// ============================================================

// 跟踪 mounted/mountedAll 是否已触发，支持 schema 异步加载场景
let pageMountedTriggered = false;
let pageMountedAllTriggered = false;
/** 页面挂载流程就绪（onMounted 或 schema 异步加载完成），mountedAll 的前置条件之一 */
let pageReady = false;

/**
 * 页面级事件调用接口：与组件事件共用 executeApi。
 * 页面级不涉及表单写入端点的附件清单注入，因此不做文件登记表处理。
 *
 * @param componentAPI 页面级组件操作 API（与本次事件脚本共用同一实例）
 * @param apiId        接口 ID
 * @param params       额外参数
 * @return 接口执行结果
 */
async function callPageEventApi(componentAPI: ComponentAPI, apiId: string, params?: any): Promise<any> {
  if (!props.schema.apis?.length) {
    throw new Error(`接口管理中没有定义任何接口`);
  }
  const apiDef = props.schema.apis.find(api => api.id === apiId);
  if (!apiDef) {
    throw new Error(`未找到 ID 为 "${apiId}" 的接口定义`);
  }
  return executeApi(apiDef, {
    formData,
    api: componentAPI,
    http,
    globalApiCacheDuration: props.schema.globalApiCacheDuration,
    params
  });
}

/** 构建页面级事件执行上下文（api/callApi 与组件事件同一套，缺一不可） */
function buildPageEventContext(): EventContext {
  const componentAPI = createComponentAPI(props.schema, formData, runtimeStates, setFormField, () => props.device);
  return createPageEventContext({
    formData,
    componentAPI,
    callApi: (apiId: string, params?: any) => callPageEventApi(componentAPI, apiId, params)
  });
}

/** 触发页面级生命周期事件（args 为事件回调参数，无参数事件传空数组） */
function triggerPageLifecycle(eventName: string, args: any[] = []) {
  const action = props.schema.pageLifecycleEvents?.[eventName];
  if (action) {
    executeLifecycleEvent(action, buildPageEventContext(), args);
  }
}

/** 触发 mounted 事件（仅触发一次） */
function triggerMounted() {
  if (pageMountedTriggered) return;
  pageMountedTriggered = true;
  triggerPageLifecycle("mounted");
}

/** 触发 mountedAll 事件（仅触发一次；前置：页面就绪且无未就绪的已注册组件） */
function triggerMountedAll() {
  if (pageMountedAllTriggered || !pageReady) return;
  if (pendingMountedAll.size > 0) return;
  pageMountedAllTriggered = true;
  mountedAllCallbacks.forEach(cb => cb());
  mountedAllCallbacks.clear();
  triggerPageLifecycle("mountedAll");
}

onMounted(() => {
  pageReady = true;
  // 如果 schema 已包含 pageLifecycleEvents，立即触发
  if (props.schema.pageLifecycleEvents) {
    triggerMounted();
  }
  // 使用 setTimeout(0) 而非 nextTick，确保所有子组件的 onMounted 同步执行链完全结束后再触发
  setTimeout(() => {
    triggerMountedAll();
  }, 0);
});

// 监听 schema 异步加载完成（支持 DynamicPage 等异步场景）
watch(
  () => props.schema.pageLifecycleEvents,
  events => {
    if (events) {
      pageReady = true;
      // schema 异步加载完成，触发尚未触发的生命周期事件
      triggerMounted();
      // mountedAll 延迟触发，确保组件回调已注册
      setTimeout(() => triggerMountedAll(), 0);
    }
  }
);

onBeforeUnmount(() => {
  // 触发页面 beforeUnmount 事件
  triggerPageLifecycle("beforeUnmount");
});

onUnmounted(() => {
  // 触发页面 unmounted 事件
  triggerPageLifecycle("unmounted");
});

// 初始化表单数据（仅初始化尚未赋值的字段，避免 API 操作或结构变更时覆盖已有数据）
function initFormData() {
  // 递归遍历所有组件，收集有 field 的输入组件的默认值
  const collectFields = (components: ComponentSchema[]) => {
    components.forEach(comp => {
      if (comp.field && comp.input && formData[comp.field] === undefined) {
        let def = getDefaultByType(comp.type);
        const isDateComponent = DATE_COMPONENT_TYPES.has(comp.type);
        // 数组类型的组件（checkbox/upload/imageUpload）忽略字符串 defaultValue，
        // 避免 commonPropDefaults 注入的 "" 覆盖数组默认值（会导致 Vant 校验 prop 类型报错）
        if (!Array.isArray(def)) {
          const propDefault = comp.props?.defaultValue;
          // 日期/时间的空串默认值是「未配置」，不能覆盖 null（否则空串会落库）
          if (!(isDateComponent && (propDefault === undefined || propDefault === null || propDefault === ""))) {
            def = propDefault ?? def;
          }
        }
        const initial = props.initialData?.[comp.field];
        formData[comp.field] = isDateComponent && initial === "" ? null : (initial ?? def);
      }
      // 跳过“字段归父组件所有”的容器（如 dynamicRows 的子组件是列定义）
      if (!isFieldOwnedContainer(comp)) {
        for (const { children } of collectChildArrays(comp)) collectFields(children);
      }
    });
  };
  collectFields(props.schema.components);
}

// 日期/时间组件未填的语义是 null：空串交给 JDBC 会被数据库判为非法日期
const DATE_COMPONENT_TYPES = new Set(["datePicker", "timePicker"]);

// 根据组件类型获取默认值
function getDefaultByType(type: string): any {
  switch (type) {
    case "checkbox":
    case "upload":
    case "imageUpload":
    case "cardList":
    case "dynamicRows":
      return [];
    case "loopContainer":
      return [];
    case "switch":
      return false;
    // 日期/时间未填必须是 null，不能落空串
    case "datePicker":
    case "timePicker":
      return null;
    case "inputNumber":
    case "slider":
    case "rate":
      return 0;
    default:
      return "";
  }
}

// 是否包含表单字段（排除 form 容器内部的字段，因为 form 容器自身会渲染 el-form）
const hasFormFields = computed(() => {
  const check = (components: ComponentSchema[]): boolean => {
    return components.some(c => {
      // form 容器自行管理表单渲染，不纳入页面级 el-form 判断
      if (c.type === "form") return false;
      // dynamicRows 等容器的子组件是列定义，不作为独立表单字段
      if (c.input && c.field) return true;
      if (isFieldOwnedContainer(c)) return false;
      return collectChildArrays(c).some(({ children }) => check(children));
    });
  };
  return check(props.schema.components);
});

// 获取字段值
function getFieldValue(component: ComponentSchema): any {
  if (component.field) {
    return formData[component.field];
  }
  return undefined;
}

// 设置字段值
function setFieldValue(component: ComponentSchema, value: any) {
  if (component.field) {
    formData[component.field] = value;
    // 不在此处 emit change：由 watch(formData, { deep: true }) 统一同步
  }
}

// 页面样式（应用页面宽度、高度、内边距、背景色）
// 注意：margin 不在此处设置，而是通过 wrapperStyle 转为外层 padding，
// 避免 overflow:auto 滚动容器裁剪右侧 margin（经典 CSS 问题）
const pageStyle = computed(() => {
  const pageProps = props.schema.pageProps || {};
  const height = pageProps.height || "auto";
  const style: Record<string, string> = {
    padding: pageProps.padding || "10px",
    margin: "0",
    background: pageProps.background || "#ffffff",
    height,
    width: pageProps.width || "auto"
  };
  // 页面高度为固定值（非 auto）时内容超出后在页面内部垂直滚动，
  // 配合底部固定标签栏等“内容区滚动 + 底部固定栏”场景；打印时会展开为可见内容
  if (height && height !== "auto") {
    style.overflowY = "auto";
  }
  return style;
});

/** 自动补充 !important（若值中未包含则添加） */
function addImportant(value: string): string {
  if (!value) return value;
  return value.includes("!important") ? value : value.replace(/;?\s*$/, " !important");
}

/** 页面宽度、高度应用到 wrapper，并将 margin 转为外层 padding，防止滚动容器裁剪右侧边距 */
const wrapperStyle = computed(() => {
  const pageProps = props.schema.pageProps || {};
  const style: Record<string, string> = {};

  // 页面宽度、高度（自动补充 !important）
  if (pageProps.width) {
    style.width = addImportant(pageProps.width);
  }
  if (pageProps.height) {
    style.height = addImportant(pageProps.height);
  }

  // 将页面 margin 转为外层 wrapper 的 padding，防止滚动容器裁剪右侧边距
  const margin = pageProps.margin;
  if (margin) {
    const parts = margin.trim().split(/\s+/);
    let top = "0px",
      right = "0px",
      bottom = "0px",
      left = "0px";
    if (parts.length === 1) {
      top = right = bottom = left = parts[0] === "auto" ? "0px" : parts[0];
    } else if (parts.length === 2) {
      top = bottom = parts[0] === "auto" ? "0px" : parts[0];
      right = left = parts[1] === "auto" ? "0px" : parts[1];
    } else if (parts.length === 3) {
      top = parts[0] === "auto" ? "0px" : parts[0];
      right = left = parts[1] === "auto" ? "0px" : parts[1];
      bottom = parts[2] === "auto" ? "0px" : parts[2];
    } else if (parts.length >= 4) {
      top = parts[0] === "auto" ? "0px" : parts[0];
      right = parts[1] === "auto" ? "0px" : parts[1];
      bottom = parts[2] === "auto" ? "0px" : parts[2];
      left = parts[3] === "auto" ? "0px" : parts[3];
    }
    style.padding = `${top} ${right} ${bottom} ${left}`;
  }

  return style;
});

/**
 * 移动端：页面高度固定且存在声明高度 100% 的顶层组件时，启用确定高度链路。
 * flex-grow 拉伸出的高度对子级不是确定尺寸（子级 height:100% 仍按 auto 解析），
 * 必须逐级用 flex:1 1 0 传递，撑满组件才能拿到确定高度并在内部滚动。
 */
const mobileFillHeight = computed(() => {
  if (props.device === "pc") return false;
  const pageHeight = String(props.schema.pageProps?.height ?? "").trim();
  if (!pageHeight || pageHeight === "auto") return false;
  return (props.schema.components || []).some(component => {
    if (component.hidden) return false;
    const height = component.style?.height;
    return typeof height === "string" && height.trim() === "100%";
  });
});

// --- 水印配置 ---
const watermarkConfig = computed(() => props.schema.pageProps?.watermark);

const watermarkContent = computed(() => {
  const wm = watermarkConfig.value;
  if (wm?.enabled && wm.text) {
    return [wm.text];
  }
  return [];
});

const watermarkFont = computed(() => {
  const wm = watermarkConfig.value;
  if (!wm) return undefined;
  return {
    color: hexToRgba(wm.color || "#000000", wm.opacity ?? 0.15),
    fontSize: wm.fontSize ?? 16
  };
});

const watermarkRotate = computed(() => watermarkConfig.value?.rotate ?? -22);

/** 将十六进制颜色 + 透明度转换为 rgba 字符串 */
function hexToRgba(hex: string, opacity: number): string {
  let r = 0,
    g = 0,
    b = 0;
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else if (hex.length === 7) {
    r = parseInt(hex.substring(1, 3), 16);
    g = parseInt(hex.substring(3, 5), 16);
    b = parseInt(hex.substring(5, 7), 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * 定位并高亮第一个未填必填字段：页面 el-form → 容器注册的字段定位 → DOM name 兜底。
 * 必填遍历实现见 pageValidation.ts（与容器注册共用同一份口径）。
 *
 * @param field 字段名
 * @returns 是否找到了可滚动元素
 */
function locateMissingField(field: string): boolean {
  const inPageForm = findFormFieldElement(formRef.value, field);
  if (inPageForm) return revealFieldError(inPageForm);
  for (const entry of pageValidators) {
    if (entry.scrollToField?.(field)) return true;
  }
  const byName = findFieldElementByName(field);
  return byName ? revealFieldError(byName) : false;
}

/**
 * 取校验失败对象中的首个字段名（Element Plus invalidFields / Vant reject 都以字段名为键）。
 *
 * @param error 捕获到的校验失败值
 */
function firstErrorField(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || error instanceof Error || Array.isArray(error)) return undefined;
  return Object.keys(error as Record<string, unknown>)[0];
}

/**
 * 校验失败后的滚动：延后到页签切换等 DOM 更新完成后再执行。
 *
 * @param field      首个未填必填字段（无顶层缺失字段时传首个报错字段）
 * @param failed     校验失败的容器（找不到字段时滚动到该容器）
 */
function scheduleScrollToError(field: string | undefined, failed: PageValidationEntry[]) {
  if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (field && locateMissingField(field)) return;
      failed[0]?.scrollContainerIntoView?.();
    });
  });
}

/**
 * 整页校验：页面 el-form → 已注册容器（form 容器/明细/卡片列表）→ schema 必填位遍历。
 *
 * 必填类错误只保留汇总提示「以下必填项未填写：…」：el-form/容器抛出的逐字段必填文案
 * 与汇总重复（且默认文案取自组件名，如「请输入图片上传」），按字段名剔除；
 * 格式/自定义规则等非必填类错误仍原样保留。
 */
async function validatePage() {
  const missingFields = collectMissingRequiredFields(props.schema.components, formData);
  const missingKeys = new Set(missingFields.map(item => item.field));
  const messages: string[] = [];
  const failedEntries: PageValidationEntry[] = [];
  let errorField: string | undefined;
  if (formRef.value) {
    try {
      await formRef.value.validate();
    } catch (e) {
      errorField ??= firstErrorField(e);
      const text = pickInvalidMessages(e, missingKeys);
      if (text) messages.push(text);
    }
  }
  for (const entry of pageValidators) {
    try {
      const result = await entry.validate();
      if (result && result.valid === false) {
        failedEntries.push(entry);
        const detail = result.message ? `${entry.name}：${result.message}` : `${entry.name}校验未通过`;
        messages.push(detail);
      }
    } catch (e) {
      failedEntries.push(entry);
      errorField ??= firstErrorField(e);
      const text = pickInvalidMessages(e, missingKeys);
      if (text) messages.push(`${entry.name}：${text}`);
    }
  }
  if (missingFields.length) {
    messages.push(`以下必填项未填写：${missingFields.map(item => item.label).join("、")}`);
  }
  const text = composePageErrors(messages);
  if (!text) return;
  scheduleScrollToError(missingFields[0]?.field ?? errorField, failedEntries);
  throw new Error(text);
}

// 提交表单
async function handleSubmit() {
  try {
    await validatePage();
    emit("submit", { ...formData });
  } catch (e) {
    console.warn("表单验证失败", e);
  }
}

// ============================================================
// 所见即所得打印（modern-screenshot 浏览器原生渲染截图打印）
// ============================================================

/**
 * 将超长画布按 A4 页面比例切分为多页图片。
 * 这是“任意组件通用打印”的核心：无论页面里是表格、穿梭框还是图表，
 * 截图后按页面比例切片、每片独占一个打印页，浏览器无需对复杂 DOM 分页，
 * 从根本上避开 el-table sticky 固定列 / flex 嵌套 / overflow 裁剪等复杂结构导致的分页失效。
 */
function sliceCanvasToPages(canvas: HTMLCanvasElement, orientation: "landscape" | "portrait"): string[] {
  // A4 打印区域（10mm 页边距）：横向 277×190mm，纵向 190×277mm
  const printable = orientation === "landscape" ? { w: 277, h: 190 } : { w: 190, h: 277 };
  const sliceWidth = canvas.width;
  const sliceHeight = Math.floor(sliceWidth * (printable.h / printable.w));
  const totalPages = Math.max(1, Math.ceil(canvas.height / sliceHeight));

  const pages: string[] = [];
  for (let i = 0; i < totalPages; i++) {
    const pageCanvas = document.createElement("canvas");
    pageCanvas.width = sliceWidth;
    pageCanvas.height = sliceHeight;
    const ctx = pageCanvas.getContext("2d")!;
    // 白底（最后一页内容不足时下方留白）
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sliceWidth, sliceHeight);
    ctx.drawImage(canvas, 0, i * sliceHeight, sliceWidth, sliceHeight, 0, 0, sliceWidth, sliceHeight);
    pages.push(pageCanvas.toDataURL("image/png"));
  }
  return pages;
}

async function printPage(orientation: "landscape" | "portrait" = "landscape") {
  const { domToCanvas } = await import("modern-screenshot");
  const target = document.querySelector(".page-renderer") as HTMLElement;
  if (!target) {
    console.warn("[printPage] 未找到 .page-renderer 元素");
    return;
  }

  // 1. 收集所有需要临时展开的元素，移除高度/溢出限制
  const expandSelectors = [
    ".el-table",
    ".el-table__body-wrapper",
    ".el-table__header-wrapper",
    ".el-table__footer-wrapper",
    ".el-table__fixed",
    ".el-table__fixed-right",
    ".el-scrollbar",
    ".el-scrollbar__wrap",
    ".table-main",
    ".table-box",
    ".pro-table-wrapper",
    ".el-watermark",
    ".page-renderer",
    ".page-renderer-wrapper"
  ];

  // 记录原始内联样式，以便恢复
  const styleBackups: Array<{ el: HTMLElement; style: string }> = [];
  expandSelectors.forEach(sel => {
    document.querySelectorAll<HTMLElement>(sel).forEach(el => {
      styleBackups.push({ el, style: el.getAttribute("style") || "" });
      el.style.height = "auto";
      el.style.maxHeight = "none";
      el.style.overflow = "visible";
      el.style.overflowX = "visible";
      el.style.overflowY = "visible";
    });
  });

  // 隐藏固定列（打印时不需要重复列）
  const fixedEls = document.querySelectorAll<HTMLElement>(".el-table__fixed, .el-table__fixed-right");
  const fixedBackups: Array<{ el: HTMLElement; display: string }> = [];
  fixedEls.forEach(el => {
    fixedBackups.push({ el, display: el.style.display });
    el.style.display = "none";
  });

  // 隐藏工具栏按钮、分页（打印不需要）。注意：不能隐藏 .table-search（查询栏），
  // 查询栏属于页面内容的一部分，打印时应保留展示
  const hideSelectors = ".table-header .header-button-ri, .el-pagination";
  const hideBackups: Array<{ el: HTMLElement; display: string }> = [];
  document.querySelectorAll<HTMLElement>(hideSelectors).forEach(el => {
    hideBackups.push({ el, display: el.style.display });
    el.style.display = "none";
  });

  await nextTick();

  try {
    // 2. modern-screenshot 截图（SVG foreignObject → 浏览器原生渲染，高分辨率）
    //    与 html2canvas 用 JS 引擎重新渲染不同，foreignObject 把 DOM 原样交给浏览器原生渲染
    //    引擎绘制，flex / inline-flex / CSS 变量 / 任意设计器组件均与屏幕显示完全一致，
    //    无需再为单个组件做兼容性补丁（颜色内联、el-tag 转 inline-block、表格扁平化等均已移除）。
    const canvas = await domToCanvas(target, {
      scale: 2, // 2x 分辨率，打印更清晰
      backgroundColor: "#ffffff",
      // 以展开后的完整内容尺寸为准，确保整个表格被完整截取
      width: target.scrollWidth,
      height: target.scrollHeight
    });

    // 3. 将长图按 A4 比例切分为多页（核心：把“一张超长图”变成“每页一张图”，实现真正的分页）
    const pageImages = sliceCanvasToPages(canvas, orientation);

    // 4. 创建 iframe 并用 DOM API 构建打印页面（不使用 document.write）
    const printIframe = document.createElement("iframe");
    printIframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(printIframe);

    const iframeWin = printIframe.contentWindow;
    const iframeDoc = printIframe.contentDocument;
    if (!iframeWin || !iframeDoc) {
      console.warn("[printPage] 无法创建打印 iframe");
      document.body.removeChild(printIframe);
      return;
    }

    // 用 DOM API 构建打印页面结构
    const doc = iframeDoc;
    doc.open();
    doc.close();

    const head = doc.head;
    const body = doc.body;

    // meta
    const meta = doc.createElement("meta");
    meta.setAttribute("charset", "utf-8");
    head.appendChild(meta);

    // title
    const title = doc.createElement("title");
    title.textContent = "\u6253\u5370\u9884\u89c8";
    head.appendChild(title);

    // style：@page 方向必须与切片方向一致，每张图独占一页
    const style = doc.createElement("style");
    style.textContent = `@page { size: A4 ${orientation}; margin: 10mm; } * { margin: 0; padding: 0; box-sizing: border-box; } body { background: #fff; } img { width: 100%; display: block; page-break-after: always; } img:last-child { page-break-after: auto; }`;
    head.appendChild(style);

    // 每页一张图
    const imgs = pageImages.map(src => {
      const img = doc.createElement("img");
      img.src = src;
      body.appendChild(img);
      return img;
    });

    // 使用 requestAnimationFrame 链式调用触发打印（避免 setTimeout handler 长时间阻塞警告）
    const triggerPrint = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          iframeWin.focus();
          iframeWin.print();
        });
      });
    };

    // 等所有页图加载完成再打印（data URL 通常同步加载，此处稳妥处理）
    Promise.all(
      imgs.map(
        img =>
          new Promise<void>(resolve => {
            if (img.complete) {
              resolve();
            } else {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }
          })
      )
    ).then(triggerPrint);

    // 打印完成后自动清理 iframe
    iframeWin.onafterprint = () => {
      if (printIframe.parentNode) {
        printIframe.parentNode.removeChild(printIframe);
      }
    };

    // 兜底清理（60 秒后如果还没关闭则自动移除）
    setTimeout(() => {
      if (printIframe.parentNode) {
        printIframe.parentNode.removeChild(printIframe);
      }
    }, 60000);
  } finally {
    // 5. 恢复所有原始样式
    styleBackups.forEach(({ el, style }) => {
      if (style) {
        el.setAttribute("style", style);
      } else {
        el.removeAttribute("style");
      }
    });
    fixedBackups.forEach(({ el, display }) => {
      el.style.display = display;
    });
    hideBackups.forEach(({ el, display }) => {
      el.style.display = display;
    });
  }
}

// ============================================================
// 下拉刷新（仅移动端生效）
// 移动端分支外层包裹 van-pull-refresh，下拉释放后重新执行页面级
// mounted / mountedAll 生命周期事件以刷新数据。
// 通过 pageProps.pullRefresh 配置：false（或 { enabled: false }）关闭，默认开启。
// ============================================================
const refreshing = ref(false);
/** 下拉刷新最短展示时长（ms），避免无异步数据加载时指示器一闪而过 */
const MIN_REFRESH_DURATION = 500;

/** 本次触摸手势是否被锁定（触摸起点在内部可滚动容器内时置 true，下拉刷新临时禁用，松手恢复） */
const pullLocked = ref(false);

/**
 * 触摸起点检测：手指落在内部可滚动容器（overflow-y: auto/scroll 且内容可溢出）内时锁定本次下拉，
 * 避免签名画板、索引栏、内部滚动区域等向下手势误触发整页下拉刷新。
 * 向上遍历祖先直到 .van-pull-refresh 根元素为止（页面自身滚动容器不参与判定）。
 */
function lockIfInsideScrollArea(e: TouchEvent) {
  let el: Element | null = e.target instanceof Element ? e.target : null;
  while (el && !el.classList.contains("van-pull-refresh")) {
    const style = getComputedStyle(el);
    if ((style.overflowY === "auto" || style.overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
      pullLocked.value = true;
      return;
    }
    el = el.parentElement;
  }
  pullLocked.value = false;
}

/** 手势结束/取消：解除下拉锁定 */
function unlockPull() {
  pullLocked.value = false;
}

/** 是否启用下拉刷新（默认开启，仅移动端分支渲染） */
const pullRefreshEnabled = computed(() => {
  const pr = props.schema.pageProps?.pullRefresh;
  if (pr === false) return false;
  if (pr && typeof pr === "object") return pr.enabled !== false;
  return true;
});

/** 刷新页面数据：重新执行页面级 mounted / mountedAll 生命周期事件 */
async function refreshPageData() {
  // 刷新会重新执行页面生命周期事件、由脚本重新绑定数据；旧记录的附件不能参与新一轮移除差异计算
  fileRegistry.reset();
  const events = props.schema.pageLifecycleEvents;
  if (events?.mounted) {
    await executeLifecycleEvent(events.mounted, buildPageEventContext());
  }
  if (events?.mountedAll) {
    await executeLifecycleEvent(events.mountedAll, buildPageEventContext());
  }
}

/** 下拉刷新回调（van-pull-refresh 的 refresh 事件）：先重新加载页面 schema（若配置），再刷新数据并保证指示器最短展示时长 */
async function onPullRefresh() {
  const start = Date.now();
  try {
    // 重新加载页面 schema：DynamicPage 场景会重新拉取最新页面配置，schema 变化驱动组件树重新渲染
    if (props.reloadSchema) {
      await props.reloadSchema();
      // 等待 schema 变更 flush 到 props，确保后续生命周期事件基于最新 schema 执行
      await nextTick();
    }
    await refreshPageData();
  } catch (e) {
    console.warn("[下拉刷新] 刷新失败", e);
  } finally {
    const elapsed = Date.now() - start;
    if (elapsed < MIN_REFRESH_DURATION) {
      await new Promise(resolve => setTimeout(resolve, MIN_REFRESH_DURATION - elapsed));
    }
    refreshing.value = false;
  }
}

/** 程序化触发下拉刷新（供外部 / api.callMethod 调用，非移动端无下拉动画但同样刷新数据） */
function refreshPage() {
  refreshing.value = true;
  onPullRefresh();
}

// 暴露方法给父组件
defineExpose({
  /** 获取表单数据 */
  getData: () => ({ ...formData }),
  /** 设置表单数据 */
  setData: (data: Record<string, any>) => {
    // 切换记录/载入新数据：上一份记录的已知附件不能参与本次移除差异计算
    fileRegistry.reset();
    Object.assign(formData, data);
  },
  /** 就地写入部分字段值（计算字段回填用：不重建表单、不重置附件登记） */
  setFieldValues: (values: Record<string, any>) => {
    Object.assign(formData, values);
  },
  /** 验证表单（PC 走 el-form，移动端走 schema 必填遍历） */
  validate: validatePage,
  /** 重置表单 */
  resetFields: () => {
    formRef.value?.resetFields();
    fileRegistry.reset();
    // 显式清除所有字段值，使 initFormData 能够重新初始化默认值
    const clearFields = (components: ComponentSchema[]) => {
      components.forEach(comp => {
        if (comp.field && comp.input) {
          delete formData[comp.field];
        }
        if (comp.children) {
          clearFields(comp.children);
        }
      });
    };
    clearFields(props.schema.components);
    initFormData();
  },
  /** 获取表单引用 */
  getFormRef: () => formRef.value,
  /** 已知集合中已不被当前表单引用的附件 ID：保存/审批入口随请求提交，由后端在生效后清理 */
  getRemovedFileIds: (data?: Record<string, any>) => fileRegistry.getRemovedFileIds(data ?? formData),
  /** 保存成功后收敛登记表：已知集合改为当前引用集合，并清空会话上传标记 */
  commitFileRegistry: (data?: Record<string, any>) => fileRegistry.commit(data ?? formData),
  /** 清空登记表（动态页面每次装载/切换记录、绑定数据前调用，避免上一条记录的 id 残留） */
  resetFileRegistry: () => fileRegistry.reset(),
  /** 所见即所得打印（modern-screenshot 截图后按 A4 切页打印） */
  printPage,
  /** 触发页面刷新（下拉刷新同逻辑，重新执行页面级 mounted/mountedAll 生命周期事件） */
  refreshPage,
  /** 触发指定页面级事件（业务视图宿主在数据回填后调用；动态页面无调用方，因此即使配置了也不会执行） */
  triggerPageEvent: (name: string, args: any[] = []) => triggerPageLifecycle(name, args)
});

/**
 * 提取组件树的结构信息（ID、类型、字段绑定、子组件层级）
 * 仅当结构发生变化时（增删组件、移动组件、更改字段绑定）才触发 formData 重新初始化，
 * 避免 setReadonly / setDisabled 等运行时 props 修改触发不必要的重置
 */
function collectComponentStructure(components: ComponentSchema[]): string {
  return components
    .map(c => {
      const children = c.children?.length ? `[${collectComponentStructure(c.children)}]` : "";
      return `${c.id}:${c.type}:${c.field || ""}${children}`;
    })
    .join(",");
}

const componentStructure = computed(() => collectComponentStructure(props.schema.components));

// 监听组件树结构变化（增删组件、移动组件、更改字段绑定），不响应 props/style 等运行时修改
watch(
  componentStructure,
  () => {
    initFormData();
  },
  { immediate: true }
);

// 监听 initialData 变化
watch(
  () => props.initialData,
  (newData, oldData) => {
    if (newData) {
      // 引用替换代表切换到另一条记录；同一引用的深层变更（外部就地改写）不动登记表
      if (newData !== oldData) fileRegistry.reset();
      Object.assign(formData, newData);
    }
  },
  { deep: true }
);
</script>

<style scoped lang="scss">
.page-renderer-wrapper {
  width: 100%;
  box-sizing: border-box;
  overflow: visible;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-height: 100%;

  // 移动端：页面内容不足一屏时，让 wrapper → .page-renderer → van-pull-refresh 逐级 flex 撑满滚动可视区：
  // 1. 内容下方空白区域也属于下拉刷新的触摸区域（触摸事件绑定在 track 上），任意位置下拉均可触发；
  // 2. 下拉/刷新过程中 track 下移时底部内容不会被 overflow:hidden 裁剪隐藏
  // 撑满全部依赖 flex 伸展而非百分比高度解析，保证在各类移动端浏览器中可靠生效
  &--mobile {
    // 父级为 flex 列容器（移动布局 .mobile-content / 预览手机框）时以 flex 撑满可视区；
    // 块级父级上下文中 flex 属性不生效，由上方 min-height:100% 兑底
    flex: 1 0 auto;

    .page-renderer {
      flex: 1 0 auto;
      display: flex;
      flex-direction: column;

      :deep(.van-pull-refresh) {
        flex: 1 0 auto;
      }
    }

    // 页面高度固定且顶层组件声明 height:100% 时：页面高度逐级以 flex 传递给组件，
    // 由组件内部滚动吸收内容，页面容器不再撑高产生滚动条。
    // 注意 flex-grow 拉伸出的高度对子级不是确定尺寸，故 pull-refresh / track 必须
    // 用 flex:1 1 0（基数为 0）逐级传递，让每一级的拉伸高度对下一级成为确定尺寸。
    &.page-renderer-wrapper--fill-height {
      // 向声明 100% 高度的组件传递「高度已由页面撑满链路确定」的信号：
      // 组件以此决定是否建立内部滚动容器（默认 visible，避免不可滚动的容器截断 van-list 的滚动父级）
      --page-fill-content-overflow: auto;

      .page-renderer {
        :deep(.van-pull-refresh) {
          display: flex;
          flex-direction: column;
          flex: 1 1 0;
          min-height: 0;
        }

        :deep(.van-pull-refresh__track) {
          display: flex;
          flex-direction: column;
          flex: 1 1 0;
          min-height: 0;
        }
      }
    }
  }
}

.page-renderer {
  min-height: 100%;
  box-sizing: border-box;
  //box-shadow: 0 2px 8px rgb(0 0 0 / 10%);
  margin: 0 auto;
}
</style>
