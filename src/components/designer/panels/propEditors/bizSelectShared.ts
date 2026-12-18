/**
 * biz-select / biz-model-select / biz-workflow-select 共享数据模块
 *
 * 背景：原 AttributePanel 以单个 watch 随选中组件的 businessId 同时加载 bizModelOptions + bizWorkflowOptions，
 * 拆分为独立控件后各控件实例化会重复请求同一数据，故收敛到本模块统一加载：
 * - 模块级持久缓存 Map：同 key 的数据加载一次后常驻，再次进入直接命中缓存（不再发请求）
 * - in-flight Promise 去重：同 key 并发只发一次请求，并发方共享同一 Promise
 * - 请求失败时不落缓存并清理 in-flight，允许后续重试
 *
 * 与原实现的唯一语义差异：同一 key（businessId / moduleId）再次进入不再重复请求。
 */

import { bizModuleApi } from "@/api/modules/system/bizModule";
import { bizDesignApi } from "@/api/modules/system/bizDesign";

/** 下拉选项（结构与原面板 bizModelOptions / bizWorkflowOptions / filteredBusinessOptions 的元素一致） */
export interface BizSelectOption {
  label: string;
  value: string;
}

/**
 * 单飞缓存加载器：同 key 并发复用同一 Promise（去重），成功后落缓存；
 * 请求失败（reject）时清理 in-flight 且不落缓存，使后续调用可重新发起请求
 */
function createSingleFlightLoader<D>() {
  const cache = new Map<string, D>();
  const inflight = new Map<string, Promise<D>>();

  function load(key: string, fetcher: () => Promise<D>): Promise<D> {
    const cached = cache.get(key);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = inflight.get(key);
    if (pending) return pending;

    const request = fetcher().then(
      data => {
        cache.set(key, data);
        inflight.delete(key);
        return data;
      },
      error => {
        // 请求失败：清理 in-flight 且不落缓存，允许后续重试
        inflight.delete(key);
        throw error;
      }
    );
    inflight.set(key, request);
    return request;
  }

  /** 同步读取已缓存数据（未命中返回 undefined）：控件挂载时立即回填，等价原面板级列表在组件切换间的常驻效果 */
  function getCached(key: string): D | undefined {
    return cache.get(key);
  }

  return { load, getCached };
}

/** 业务列表加载器（key = moduleId，空串表示全部业务） */
const businessListLoader = createSingleFlightLoader<Business[]>();

/** 查询业务列表（moduleId 为空时全量；对应原面板 onMounted 的 getBusinessList({}) 与模块筛选的 getBusinessList({ moduleId })） */
export function loadBusinessList(moduleId?: string): Promise<Business[]> {
  return businessListLoader.load(moduleId ?? "", async () => {
    const { data } = await bizModuleApi().getBusinessList(moduleId ? { moduleId } : {});
    return data ?? [];
  });
}

/** 同步读取已缓存的业务列表（同 key 口径；供业务选择器挂载时立即回填） */
export function getCachedBusinessList(moduleId?: string): Business[] | undefined {
  return businessListLoader.getCached(moduleId ?? "");
}

/** 模块列表加载器 */
const moduleListLoader = createSingleFlightLoader<BizModule[]>();

/** 查询模块列表（平铺，biz-select 两级选择的模块数据） */
export function loadModuleList(): Promise<BizModule[]> {
  return moduleListLoader.load("moduleList", async () => {
    const { data } = await bizModuleApi().getModuleList();
    return data ?? [];
  });
}

/** 同步读取已缓存的模块列表（供业务选择器挂载时立即回填） */
export function getCachedModuleList(): BizModule[] | undefined {
  return moduleListLoader.getCached("moduleList");
}

/** biz-select 初始化数据（全量业务列表 + 模块列表；对应原面板 onMounted 的 Promise.all 加载） */
export async function loadBizSelectInitData(): Promise<{ allBusinesses: Business[]; moduleList: BizModule[] }> {
  const [allBusinesses, moduleList] = await Promise.all([loadBusinessList(), loadModuleList()]);
  return { allBusinesses, moduleList };
}

/** 数据模型选项加载器（key = businessId） */
const modelOptionsLoader = createSingleFlightLoader<BizSelectOption[]>();

/** 查询业务下数据模型选项（映射照抄原面板 watch：label = 名称 (编码)） */
export function loadBizModelOptions(businessId: string): Promise<BizSelectOption[]> {
  return modelOptionsLoader.load(businessId, async () => {
    const { data } = await bizDesignApi().getDataModelList(businessId);
    return (data ?? []).map(m => ({ label: `${m.name} (${m.code})`, value: m.id }));
  });
}

/** 工作流选项加载器（key = businessId） */
const workflowOptionsLoader = createSingleFlightLoader<BizSelectOption[]>();

/** 查询业务下工作流选项（映射照抄原面板 watch：label = 名称） */
export function loadBizWorkflowOptions(businessId: string): Promise<BizSelectOption[]> {
  return workflowOptionsLoader.load(businessId, async () => {
    const { data } = await bizDesignApi().getWorkflowList(businessId);
    return (data ?? []).map(w => ({ label: w.name, value: w.id }));
  });
}
