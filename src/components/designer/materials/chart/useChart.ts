/**
 * ECharts 通用 composable
 * 封装 echarts 初始化、resize、dispose 等通用逻辑
 */
import { inject, nextTick, onBeforeUnmount, onMounted, ref, type Ref, watch } from "vue";
import * as echarts from "echarts";
import http from "@/api/index";
import type { ApiDefinition, PageSchema } from "../../types";
import { executeApi } from "../../hooks/useApiExecutor";
import { createComponentAPI } from "../../hooks/useComponentAPI";
import { useCurrentDevice } from "../../hooks/useDesigner";
import { isMobileBrowser } from "@/utils/browser";

/** 深度合并工具：将 source 合并到 target */
function deepMergeOption(target: any, source: any): any {
  if (!source || typeof source !== "object" || Object.keys(source).length === 0) return target;
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] === undefined || source[key] === null) continue;
    if (Array.isArray(source[key])) {
      result[key] = source[key];
    } else if (typeof source[key] === "object" && typeof target[key] === "object" && !Array.isArray(target[key])) {
      result[key] = deepMergeOption(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

/** ECharts 事件名 → eventConfigs 名称映射 */
const ECHARTS_EVENT_MAP: Record<string, string> = {
  click: "chartClick",
  legendselectchanged: "legendSelectChanged",
  datazoom: "dataZoom"
};

/**
 * 构建 ECharts title option
 * @param text 标题文字，为空时不显示标题
 * @param props 组件 props（读取 titleAlign / titlePositionMode / titleLeft / titleTop）
 */
export function buildTitleOption(text: string | undefined, props: Record<string, any>): Record<string, any> | undefined {
  if (!text || !text.trim()) return undefined;

  const align = props.titleAlign || "center";
  const mode = props.titlePositionMode || "align";

  if (mode === "custom") {
    return {
      text,
      left: `${props.titleLeft ?? 0}%`,
      top: `${props.titleTop ?? 0}%`
    };
  }

  return { text, left: align };
}

/**
 * 解析图表设备模式：设计器注入的 mobile 设备 或 真实移动端浏览器 均视为移动端
 * 覆盖两个场景：设计器/预览的手机框（device=mobile）与真机移动浏览器（isMobileBrowser）
 */
export function resolveChartDevice(device: string): "pc" | "mobile" {
  return device === "mobile" || isMobileBrowser() ? "mobile" : "pc";
}

/** 解析图表默认高度：用户显式配置优先；未配置时移动端用更矮的默认值，避免 400px 占满手机屏幕 */
export function resolveChartHeight(props: Record<string, any>, device: string): string {
  if (props.height) return props.height;
  return resolveChartDevice(device) === "mobile" ? "300px" : "400px";
}

/** 移动端图表体验增强：tooltip 防溢出 + 轴捕捉，dataZoom 补充双指缩放（inside） */
function applyMobileEnhancement(option: Record<string, any>): Record<string, any> {
  const enhanced: Record<string, any> = { ...option };
  if (enhanced.tooltip) {
    enhanced.tooltip = { ...enhanced.tooltip, confine: true };
    if (enhanced.tooltip.trigger === "axis") {
      enhanced.tooltip.axisPointer = { ...(enhanced.tooltip.axisPointer || {}), snap: true };
    }
  }
  if (enhanced.dataZoom) {
    const list = Array.isArray(enhanced.dataZoom) ? enhanced.dataZoom : [enhanced.dataZoom];
    const hasInside = list.some((d: any) => d?.type === "inside");
    if (!hasInside) {
      enhanced.dataZoom = [{ type: "inside" }, ...list];
    }
  }
  return enhanced;
}

export function useChart(
  chartRef: Ref<HTMLElement | null>,
  getOption: () => Record<string, any>,
  eventHandlers?: Record<string, Function>
): { chartInstance: Ref<echarts.EChartsType | null> } {
  // 断言而非泛型实参：ref() 的 UnwrapRef 推断会把 EChartsType 展开成匿名结构，与类类型的私有字段不兼容
  const chartInstance = ref() as Ref<echarts.EChartsType | null>;
  let resizeObserver: ResizeObserver | null = null;
  const currentDevice = useCurrentDevice();

  /** 初始化 ECharts 实例并设置 option */
  function initChart() {
    if (!chartRef.value || chartInstance.value) return;
    // 移动端（设计器 mobile 设备或真实移动端浏览器）启用 SVG 渲染：
    // 清晰度更高、适配高分屏，移动端数据量通常较小，性能可接受
    const renderer = resolveChartDevice(currentDevice.value) === "mobile" ? "svg" : "canvas";
    chartInstance.value = echarts.init(chartRef.value, undefined, { renderer });
    chartInstance.value.setOption(getOption());

    // 绑定 ECharts 事件
    if (eventHandlers) {
      for (const [echartsEvent, handlerName] of Object.entries(ECHARTS_EVENT_MAP)) {
        chartInstance.value.on(echartsEvent, (params: any) => {
          eventHandlers[handlerName]?.(params);
        });
      }
    }

    resizeObserver = new ResizeObserver(() => {
      chartInstance.value?.resize();
    });
    resizeObserver.observe(chartRef.value);
  }

  onMounted(() => {
    const el = chartRef.value;
    if (!el) return;

    // DOM 已有尺寸则直接初始化，否则通过 ResizeObserver 等待布局完成
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      initChart();
    } else {
      const waitObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
            waitObserver.disconnect();
            initChart();
            break;
          }
        }
      });
      waitObserver.observe(el);
      // 安全兜底：5 秒后仍未获取到尺寸则强制初始化
      setTimeout(() => {
        waitObserver.disconnect();
        initChart();
      }, 5000);
    }
  });

  // 设备变化时重建图表实例（切换 canvas/svg 渲染器，如预览中切换 pc/mobile）
  watch(currentDevice, () => {
    if (!chartInstance.value) return;
    resizeObserver?.disconnect();
    resizeObserver = null;
    chartInstance.value.dispose();
    chartInstance.value = null;
    initChart();
  });

  // 使用 nextTick 延迟 watch 设置，避免 TDZ 错误：
  // getOption 闭包可能引用尚未完成 const 赋值的 secondaryData/primaryData，
  // watch() 同步求值 source 时会触发 "Cannot access before initialization"。
  nextTick(() => {
    watch(
      () => {
        try {
          return getOption();
        } catch {
          return undefined;
        }
      },
      option => {
        if (option !== undefined) {
          chartInstance.value?.setOption(option, true);
        }
      },
      { deep: true }
    );
  });

  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
    chartInstance.value?.dispose();
    chartInstance.value = null;
  });

  return { chartInstance };
}

/**
 * 图表数据源 composable
 * 支持字段级数据源选择：每个数据字段可独立选择静态数据或接口数据
 * 通过接口管理（pageSchema.apis）选择接口，使用 executeApi 执行
 */
export function useChartData(props: any, defaultPrimaryData: any[], defaultSecondaryData?: any[]) {
  const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
  const formData = inject<Record<string, any>>("designerFormData", undefined!);
  const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
  // 当前渲染设备（mobile 时 api.message/dialog/notify 使用 Vant）
  const currentDevice = useCurrentDevice();

  const primaryData = ref<any[]>(defaultPrimaryData);
  const secondaryData = ref<any[]>(defaultSecondaryData || []);
  /** 加载状态（接口数据获取中为 true） */
  const loading = ref(false);
  /** 解析后的系列数据（每个系列独立的数据源） */
  // 同步初始化默认系列数据，确保首次 setOption 前数据已就绪
  const resolvedSeriesData = ref<any[]>(
    (() => {
      try {
        const raw = props.schema?.props?.seriesConfig;
        if (!raw || raw === "[]") return [];
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed.map((s: any) => (Array.isArray(s.data) ? s.data : [])) : [];
      } catch {
        return [];
      }
    })()
  );

  /** 从接口管理中查找接口定义 */
  function findApiDef(apiId: string): ApiDefinition | null {
    if (!apiId) return null;
    const apis = pageSchema?.value?.apis || [];
    return apis.find(a => a.id === apiId) || null;
  }

  /** 根据点号路径从对象中提取数据 */
  function extractByPath(obj: any, path: string): any {
    if (!path) return obj;
    return path.split(".").reduce((acc: any, key: string) => acc?.[key], obj);
  }

  /** 从接口获取数据（通过接口管理中的接口 ID） */
  async function fetchFromApi(apiId: string, field: string): Promise<any> {
    const apiDef = findApiDef(apiId);
    if (!apiDef) return null;
    try {
      const realFormData = formData || {};
      const componentAPI = createComponentAPI(
        pageSchema?.value ?? ({} as PageSchema),
        realFormData,
        null,
        setField,
        () => currentDevice.value
      );
      const res = await executeApi(apiDef, {
        formData: realFormData,
        api: componentAPI,
        http,
        globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration
      });
      // 字段为空时直接返回整个响应数据
      if (!field || !field.trim()) {
        return (res as any).data ?? res;
      }
      // 支持嵌套路径如 "data.list"
      return extractByPath(res, field);
    } catch (e) {
      console.error(`[Chart] 接口请求失败 (${apiId}):`, e);
      return null;
    }
  }

  /** 解析 seriesConfig JSON */
  function parseSeriesConfig(): any[] {
    try {
      const raw = props.schema?.props?.seriesConfig;
      if (!raw || raw === "[]") return [];
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** 判断是否有任意数据源配置为接口 */
  function hasAnyApiSource(): boolean {
    const p = props.schema?.props || {};
    if (p.seriesDataSource === "api") return true;
    if (p.xAxisDataSource === "api") return true;
    try {
      const raw = p.seriesConfig;
      if (raw && raw !== "[]") {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed) && parsed.some((s: any) => s.dataSource === "api")) return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  }

  async function fetchData() {
    const p = props.schema?.props || {};
    const isApi = hasAnyApiSource();
    if (isApi) loading.value = true;
    try {
      // 处理系列数据（primary）
      if (p.seriesDataSource === "api") {
        if (p.seriesDataApiId && p.seriesDataApiField) {
          const data = await fetchFromApi(p.seriesDataApiId, p.seriesDataApiField);
          primaryData.value = data !== null ? data : [];
        } else {
          primaryData.value = [];
        }
      } else {
        primaryData.value = p.seriesData ?? defaultPrimaryData;
      }

      // 处理X轴/次要数据（secondary）— 仅当提供了 defaultSecondaryData 时
      if (defaultSecondaryData) {
        if (p.xAxisDataSource === "api") {
          if (p.xAxisDataApiId && p.xAxisDataApiField) {
            const data = await fetchFromApi(p.xAxisDataApiId, p.xAxisDataApiField);
            secondaryData.value = data !== null ? data : [];
          } else {
            secondaryData.value = [];
          }
        } else {
          secondaryData.value = p.xAxisData ?? defaultSecondaryData;
        }
      }

      // 处理 seriesConfig 中每个系列的独立数据源
      const seriesConfigs = parseSeriesConfig();
      if (seriesConfigs.length > 0) {
        const hasApiSeries = seriesConfigs.some((s: any) => s.dataSource === "api");
        if (hasApiSeries) {
          resolvedSeriesData.value = await Promise.all(
            seriesConfigs.map(async (s: any) => {
              if (s.dataSource === "api") {
                if (s.apiId && s.apiField) {
                  const data = await fetchFromApi(s.apiId, s.apiField);
                  return data !== null ? data : [];
                }
                return [];
              }
              return Array.isArray(s.data) ? s.data : [];
            })
          );
        } else {
          resolvedSeriesData.value = seriesConfigs.map((s: any) => (Array.isArray(s.data) ? s.data : []));
        }
      } else {
        resolvedSeriesData.value = [];
      }
    } finally {
      if (isApi) loading.value = false;
    }
  }

  onMounted(() => fetchData());

  // 监听数据源配置变化
  watch(
    () => ({
      seriesDataSource: props.schema?.props?.seriesDataSource,
      seriesDataApiId: props.schema?.props?.seriesDataApiId,
      seriesDataApiField: props.schema?.props?.seriesDataApiField,
      xAxisDataSource: props.schema?.props?.xAxisDataSource,
      xAxisDataApiId: props.schema?.props?.xAxisDataApiId,
      xAxisDataApiField: props.schema?.props?.xAxisDataApiField,
      seriesData: props.schema?.props?.seriesData,
      xAxisData: props.schema?.props?.xAxisData,
      seriesConfig: props.schema?.props?.seriesConfig
    }),
    () => fetchData(),
    { deep: true }
  );

  return {
    primaryData,
    secondaryData,
    resolvedSeriesData,
    loading,
    fetchData,
    getData: () => ({ primaryData: primaryData.value, secondaryData: secondaryData.value }),
    setData: (data: { primaryData?: any[]; secondaryData?: any[] }) => {
      if (data.primaryData !== undefined) primaryData.value = data.primaryData;
      if (data.secondaryData !== undefined) secondaryData.value = data.secondaryData;
    },
    setLoading: (val: boolean) => {
      loading.value = val;
    },
    getLoading: () => loading.value
  };
}

/**
 * 解析 Y 轴界限配置
 * @param config Y轴界限配置 { type: 'auto'|'fixed'|'function', value: number|null, code: string }
 * @param ctx 图表上下文，传给函数的参数
 * @returns 解析后的数值，undefined 表示不限制（自动）
 */
export function resolveYAxisLimit(
  config: { type?: string; value?: number | null; code?: string } | undefined,
  ctx: {
    primaryData: any[];
    secondaryData: any[];
    resolvedSeriesData: any[][];
    props: Record<string, any>;
    axisIndex: number;
    seriesConfig: any[];
  }
): number | undefined {
  if (!config || config.type === "auto") return undefined;
  if (config.type === "fixed") {
    return typeof config.value === "number" ? config.value : undefined;
  }
  if (config.type === "function" && config.code) {
    try {
      const fn = new Function("ctx", config.code);
      const result = fn(ctx);
      return typeof result === "number" ? result : undefined;
    } catch (e) {
      console.error("[Chart] Y轴界限函数执行失败:", e);
      return undefined;
    }
  }
  return undefined;
}

/**
 * 图表初始化包装器
 * 设计模式和预览模式均正常初始化 ECharts 并渲染图表（静态数据不发起 API 请求）。
 * 同时监听 primaryData/secondaryData 变化，确保 setData 后图表自动重新渲染。
 */
export function useChartInit(
  chartRef: Ref<HTMLElement | null>,
  getOption: () => Record<string, any>,
  _isDesign: () => boolean,
  dataOptions: {
    props: any;
    defaultPrimaryData: any[];
    defaultSecondaryData?: any[];
  },
  eventHandlers?: Record<string, Function>
) {
  const { primaryData, secondaryData, resolvedSeriesData, loading, fetchData, getData, setData, setLoading, getLoading } =
    useChartData(dataOptions.props, dataOptions.defaultPrimaryData, dataOptions.defaultSecondaryData);

  // 当前渲染设备（设计器注入优先，真机无注入时默认 pc；移动端增强同时考虑真实浏览器环境）
  const currentDevice = useCurrentDevice();

  // 包装 getOption 以支持 customOption 深度合并 + 移动端体验增强
  const wrappedGetOption = () => {
    const baseOption = getOption();
    const customRaw = dataOptions.props.schema?.props?.customOption;
    let option = baseOption;
    if (customRaw) {
      try {
        const customOption = typeof customRaw === "string" ? JSON.parse(customRaw) : customRaw;
        option = deepMergeOption(baseOption, customOption);
      } catch {
        /* 保留 baseOption */
      }
    }
    // 移动端（设计器 mobile 设备或真实移动端浏览器）注入触摸交互优化
    if (resolveChartDevice(currentDevice.value) === "mobile") {
      option = applyMobileEnhancement(option);
    }
    return option;
  };

  useChart(chartRef, wrappedGetOption, eventHandlers);

  return { primaryData, secondaryData, resolvedSeriesData, loading, fetchData, getData, setData, setLoading, getLoading };
}
