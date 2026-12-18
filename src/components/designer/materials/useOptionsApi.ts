import { computed, ref, watch, inject } from "vue";
import type { Ref } from "vue";
import http from "@/api/index";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../types";
import { executeApi } from "../hooks/useApiExecutor";
import { createComponentAPI } from "../hooks/useComponentAPI";
import { useCurrentDevice } from "../hooks/useDesigner";
import { dictRuntimeOptions, dictRuntimeTreeOptions } from "@/components/ConditionGroupEditor/dictOptions";
import { bizDataApi } from "@/api/modules/system/bizData";
import { normalizePlanShape } from "../utils/planShape";
import { LOOKUP_OPTION_PAGE_SIZE, resolveLookupHasMore } from "./biz/bizQueryPlan";
import { mergePlanChildren, normalizePlanRows } from "./biz/planOptions";

/**
 * 根据点号路径从对象中提取数据
 */
function extractByPath(obj: any, path: string): any {
  if (!path) return obj;
  return path.split(".").reduce((acc, key) => acc?.[key], obj);
}

/**
 * 表单组件选项数据源管理
 * 支持静态数据/接口/数据字典/查询方案四种来源
 * @param schemaGetter 获取当前组件 schema 的函数
 * @param componentName 组件名称（用于日志）
 * @param optionsPropName 静态数据属性名（默认 "options"）
 * @param dictTreeShape 数据字典按树形层级输出（treeSelect/cascader 等层级组件传 true，默认平面）
 * @param planFormat 查询方案期望的选项数据格式（缺省随 dictTreeShape：层级组件按 TREE）
 * @param currentValueGetter 取当前值（字典模式下用于补回停用项，保证历史数据回显）
 */
export function useOptionsApi(
  schemaGetter: () => ComponentSchema,
  componentName: string,
  optionsPropName: string = "options",
  dictTreeShape: boolean = false,
  planFormat: BizQueryOptionFormat = dictTreeShape ? "TREE" : "FLAT",
  currentValueGetter?: () => any
) {
  const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
  // 注入真实表单数据（由 PageRenderer provide），使 code 类型接口能访问 formData
  const formData = inject<Record<string, any>>("designerFormData", undefined!);
  const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
  // 当前渲染设备（mobile 时 api.message/dialog/notify 使用 Vant）
  const currentDevice = useCurrentDevice();

  /** 接口获取的选项数据 */
  const apiOptions = ref<any[]>([]);

  /** 查找接口定义 */
  function findApiDef(apiId: string): ApiDefinition | null {
    if (!apiId) return null;
    const apis = pageSchema?.value?.apis || [];
    return apis.find(a => a.id === apiId) || null;
  }

  /** 从接口获取选项数据 */
  async function fetchOptions() {
    const p = schemaGetter().props || {};
    if (p.optionsDataSource !== "api" || !p.optionsApiId) {
      apiOptions.value = [];
      return;
    }
    const apiDef = findApiDef(p.optionsApiId);
    if (!apiDef) {
      apiOptions.value = [];
      return;
    }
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
      const dataField = p.optionsDataField?.trim() || "";
      if (dataField) {
        const extracted = extractByPath(res, dataField);
        apiOptions.value = Array.isArray(extracted) ? extracted : [];
      } else {
        const data = (res as any).data ?? res;
        apiOptions.value = Array.isArray(data) ? data : [];
      }
    } catch (e) {
      console.error(`[${componentName}] 接口获取选项失败 (${p.optionsApiId}):`, e);
      apiOptions.value = [];
    }
  }

  // 静态选项
  const staticOptions = computed(() => schemaGetter().props?.[optionsPropName] || []);

  // ==================== 查询方案来源 ====================
  /** 方案返回的选项行（平面为列表，层级为根节点树） */
  const planRows = ref<BizDataLookupItem[]>([]);
  /** 方案取数中 */
  const planLoading = ref(false);
  /** 分页加载是否还有下一页 */
  const planHasMore = ref(false);
  /** 最近一次远程关键字（加载更多时复用，避免条件漂移） */
  const planKeyword = ref("");
  /** 已加载到第几页（0=尚未查询） */
  const planPageNum = ref(0);
  /** 响应元数据：以方案当前声明为准，不在组件配置里快照 */
  const planMeta = ref<{ format: BizQueryOptionFormat; loadMode: BizQueryOptionLoadMode; keywordEnabled: boolean }>({
    format: planFormat,
    loadMode: "PAGED",
    keywordEnabled: false
  });

  /** 取数请求序号：并发下只允许最后一次请求的结果落库，避免乱序覆盖 */
  let planRequestSeq = 0;

  /** 方案取数参数（避免多处重复取值） */
  function planProps() {
    const p = schemaGetter().props || {};
    return {
      planId: String(p.queryPlanId ?? ""),
      modelId: String(p.queryPlanModelId ?? "") || undefined
    };
  }

  /**
   * 按方案取数：形状与加载方式由响应元数据决定（FULL/LAZY 一次到位，PAGED 分页累加）
   *
   * @param keyword 关键字（PAGED 为空时后端返回空集；LAZY 为空表示取根层）
   * @param pageNum 页码（从 1 开始）
   * @param parentValue 逐级加载的父节点取值（空表示根层）
   * @param mergeParent 逐级加载时把结果挂到该父节点上（不传则整体替换）
   * @returns 本次返回的选项行
   */
  async function fetchPlan(keyword: string, pageNum: number, parentValue?: string, mergeParent?: string | number) {
    const { planId, modelId } = planProps();
    if (!planId) {
      planRows.value = [];
      planHasMore.value = false;
      return [];
    }
    const seq = ++planRequestSeq;
    planLoading.value = true;
    try {
      const { data } = await bizDataApi().lookup({
        modelId,
        planId,
        keyword,
        parentValue,
        pageNum,
        pageSize: LOOKUP_OPTION_PAGE_SIZE
      });
      if (seq !== planRequestSeq) return [];
      const shape = normalizePlanShape({
        optionFormat: data?.optionFormat,
        optionLoadMode: data?.loadMode
      });
      planMeta.value = { ...shape, keywordEnabled: data?.keywordEnabled === true };
      if (shape.format !== planFormat) {
        // 形状与组件期望不符时不抛错：按响应原样渲染，由设计态内联提示引导改配置
        console.warn(
          `[${componentName}] 查询方案形状为 ${shape.format}/${shape.loadMode}，与组件的 ${planFormat} 声明不一致，按响应原样渲染`
        );
      }
      const rows = normalizePlanRows(data?.data ?? []);
      if (shape.loadMode === "PAGED") {
        planRows.value = pageNum === 1 ? rows : [...planRows.value, ...rows];
        planPageNum.value = pageNum;
        planHasMore.value = resolveLookupHasMore(
          data?.totalMode,
          data?.total,
          planRows.value.length,
          rows.length,
          LOOKUP_OPTION_PAGE_SIZE
        );
      } else if (mergeParent !== undefined) {
        // 逐级：把本层子节点挂到父节点上，其余层级保持不动
        planRows.value = mergePlanChildren(planRows.value, mergeParent, rows);
        planHasMore.value = false;
      } else {
        planRows.value = rows;
        planHasMore.value = false;
      }
      return rows;
    } catch (e) {
      if (seq !== planRequestSeq) return [];
      console.error(`[${componentName}] 查询方案取数失败 (${planId}):`, e);
      planRows.value = [];
      planHasMore.value = false;
      return [];
    } finally {
      if (seq === planRequestSeq) planLoading.value = false;
    }
  }

  /** 首拉：不带关键字（PAGED 只拿元数据与空集，FULL/LAZY 直接取根数据） */
  function loadPlanFirst() {
    planKeyword.value = "";
    planPageNum.value = 0;
    planHasMore.value = false;
    return fetchPlan("", 1);
  }

  /**
   * 远程关键字搜索（FULL 由组件本地过滤，不发起请求）
   *
   * @param keyword 关键字（空串回到初始状态：PAGED 回到待输入、LAZY 回到根层）
   */
  function searchPlan(keyword: string) {
    const text = String(keyword ?? "").trim();
    if (planMeta.value.loadMode === "FULL") return Promise.resolve([]);
    planKeyword.value = text;
    return fetchPlan(text, 1);
  }

  /** 加载下一页（仅分页加载；关键字沿用最近一次远程查询） */
  function loadMorePlan() {
    if (planLoading.value || !planHasMore.value || planMeta.value.loadMode !== "PAGED") return Promise.resolve([]);
    return fetchPlan(planKeyword.value, planPageNum.value + 1);
  }

  /**
   * 逐级加载：取指定父节点下的一层子节点并挂到树上
   *
   * @param parentValue 父节点取值（空表示根层，等同首拉）
   */
  function loadPlanChildren(parentValue: string | number) {
    if (planLoading.value || planMeta.value.loadMode !== "LAZY") return Promise.resolve([]);
    return fetchPlan("", 1, String(parentValue), parentValue);
  }

  // 最终选项：接口模式用 apiOptions；数据字典模式从字典工具取（reactive 缓存驱动）；
  // 查询方案模式用方案返回行；否则用静态 options
  const options = computed(() => {
    const p = schemaGetter().props || {};
    if (p.optionsDataSource === "api") return apiOptions.value;
    if (p.optionsDataSource === "dict") {
      const current = currentValueGetter?.();
      return dictTreeShape ? dictRuntimeTreeOptions(p.dictId, current) : dictRuntimeOptions(p.dictId, current);
    }
    if (p.optionsDataSource === "queryPlan") return planRows.value;
    return staticOptions.value;
  });

  // 接口配置变化时重新获取
  watch(
    () => [schemaGetter().props?.optionsDataSource, schemaGetter().props?.optionsApiId, schemaGetter().props?.optionsDataField],
    () => fetchOptions(),
    { immediate: true }
  );

  // 方案变化（来源切换/换方案/换模型）重新首拉
  watch(
    () => [
      schemaGetter().props?.optionsDataSource,
      schemaGetter().props?.queryPlanId,
      schemaGetter().props?.queryPlanModelId
    ],
    () => {
      if (schemaGetter().props?.optionsDataSource === "queryPlan") loadPlanFirst();
      else planRows.value = [];
    },
    { immediate: true }
  );

  return {
    options,
    apiOptions,
    planRows,
    planLoading,
    planHasMore,
    planMeta,
    searchPlan,
    loadMorePlan,
    loadPlanChildren
  };
}
