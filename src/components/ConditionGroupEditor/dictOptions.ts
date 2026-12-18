import { reactive } from "vue";
import { dyDictApi } from "@/api/modules/system/dict";

/** 字典下拉选项（树形字典的选项含 children） */
export interface DictOption {
  label: string;
  value: string;
  /** 停用项：仅用于历史数据回显，不可选择 */
  disabled?: boolean;
  children?: DictOption[];
}

/** 字典项原始列表缓存（reactive：加载完成后消费方自动重渲染） */
const itemCache = reactive<Record<string, DictItemVO[]>>({});
const itemPending = new Map<string, Promise<void>>();

/** 字典元数据缓存（null 表示加载失败，避免重复请求） */
const metaCache = reactive<Record<string, DictVO | null>>({});
const metaPending = new Map<string, Promise<DictVO | null>>();

/** 发起字典项加载（同一 dictId 并发合流）；失败缓存空数组避免重复请求 */
function loadItems(dictId: string): Promise<void> {
  if (itemCache[dictId]) return Promise.resolve();
  const existing = itemPending.get(dictId);
  if (existing) return existing;
  const request = dyDictApi()
    .getItemListById(dictId)
    .then(({ data }) => {
      itemCache[dictId] = data ?? [];
    })
    .catch(() => {
      itemCache[dictId] = [];
    })
    .finally(() => {
      itemPending.delete(dictId);
    });
  itemPending.set(dictId, request);
  return request;
}

/**
 * 取字典项原始列表（含未启用项）。
 * 命中缓存直接返回；未命中发起一次异步加载（防重入），加载完成前返回空数组。
 */
export function dictItems(dictId?: string): DictItemVO[] {
  if (!dictId) return [];
  if (itemCache[dictId]) return itemCache[dictId];
  loadItems(dictId);
  return [];
}

/**
 * 预载字典项：返回加载完成的 Promise，供调用方在加载完成后刷新界面；
 * 命中缓存返回 null（调用方无需等待）。
 */
export function loadDictItems(dictId?: string): Promise<void> | null {
  if (!dictId || itemCache[dictId]) return null;
  return loadItems(dictId);
}

/**
 * 取编码类型字段的字典下拉选项（平面，过滤未启用项）。
 * 命中缓存直接返回；未命中发起一次异步加载，加载完成前返回空数组——
 * 依赖 reactive 的新增键追踪，加载完成后调用方会自动重渲染。
 */
export function dictOptions(dictId?: string): DictOption[] {
  return dictItems(dictId)
    .filter(d => d.enable !== false)
    .map(d => ({ label: d.name, value: d.value }));
}

/** 取树形字典的层级选项（按 parentId 建树，过滤未启用项） */
export function dictTreeOptions(dictId?: string): DictOption[] {
  const list = dictItems(dictId).filter(d => d.enable !== false);
  const map = new Map<string, DictOption>();
  list.forEach(d => map.set(d.id, { label: d.name, value: d.value }));
  const roots: DictOption[] = [];
  list.forEach(d => {
    const node = map.get(d.id)!;
    const parent = d.parentId ? map.get(d.parentId) : undefined;
    if (parent) {
      (parent.children ??= []).push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

/** 按值取字典项名称（未命中返回 undefined，供查看态兜底与列表列翻译） */
export function dictLabel(dictId?: string, value?: string | number | null): string | undefined {
  if (!dictId || value === undefined || value === null || value === "") return undefined;
  const target = String(value);
  return dictItems(dictId).find(d => String(d.value) === target)?.name;
}

/** 当前值归一为字符串集合（兼容单值、多值数组与级联路径数组） */
function collectDictValues(value: any): string[] {
  if (value === undefined || value === null || value === "") return [];
  const list = Array.isArray(value) ? value.flat(Infinity) : [value];
  return list.filter(v => v !== undefined && v !== null && v !== "").map(v => String(v));
}

/**
 * 字典运行态平面选项：未启用的字典不提供任何可选项，未启用的字典项同样不可选；
 * 当前值命中的停用项以 disabled 形式补回，保证历史数据能回显名称。
 */
export function dictRuntimeOptions(dictId?: string, currentValue?: any): DictOption[] {
  if (!dictId) return [];
  const items = dictItems(dictId);
  if (!items.length) return [];
  const dictDisabled = dictMeta(dictId)?.enable === false;
  const options: DictOption[] = dictDisabled
    ? []
    : items.filter(d => d.enable !== false).map(d => ({ label: d.name, value: d.value }));
  const present = new Set(options.map(o => String(o.value)));
  collectDictValues(currentValue).forEach(v => {
    if (present.has(v)) return;
    const hit = items.find(d => String(d.value) === v);
    if (!hit) return;
    options.push({ label: hit.name, value: hit.value, disabled: true });
    present.add(v);
  });
  return options;
}

/**
 * 字典运行态树形选项：与平面口径一致；当前值命中的停用项及其祖先链保留为 disabled，
 * 保证历史数据能按完整路径回显。
 */
export function dictRuntimeTreeOptions(dictId?: string, currentValue?: any): DictOption[] {
  if (!dictId) return [];
  const items = dictItems(dictId);
  if (!items.length) return [];
  const dictDisabled = dictMeta(dictId)?.enable === false;
  const byId = new Map(items.map(d => [d.id, d] as const));
  const current = new Set(collectDictValues(currentValue));
  const keepIds = new Set<string>();
  items.forEach(d => {
    if (!current.has(String(d.value))) return;
    let cursor: DictItemVO | undefined = d;
    while (cursor) {
      keepIds.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
  });
  const visible = items.filter(d => (!dictDisabled && d.enable !== false) || keepIds.has(d.id));
  const nodes = new Map<string, DictOption>();
  visible.forEach(d => {
    nodes.set(d.id, {
      label: d.name,
      value: d.value,
      ...(dictDisabled || d.enable === false ? { disabled: true } : {})
    });
  });
  const roots: DictOption[] = [];
  visible.forEach(d => {
    const node = nodes.get(d.id)!;
    const parent = d.parentId ? nodes.get(d.parentId) : undefined;
    if (parent) (parent.children ??= []).push(node);
    else roots.push(node);
  });
  return roots;
}

/** 发起字典元数据加载（同一 dictId 并发合流）；失败缓存 null 避免重复请求 */
function loadMeta(dictId: string): Promise<DictVO | null> {
  if (dictId in metaCache) return Promise.resolve(metaCache[dictId]);
  const existing = metaPending.get(dictId);
  if (existing) return existing;
  const request = dyDictApi()
    .getById(dictId)
    .then(({ data }) => {
      metaCache[dictId] = data ?? null;
      return data ?? null;
    })
    .catch(() => {
      metaCache[dictId] = null;
      return null;
    })
    .finally(() => {
      metaPending.delete(dictId);
    });
  metaPending.set(dictId, request);
  return request;
}

/**
 * 预载字典元数据：返回加载完成的 Promise（失败返回 null），供调用方在加载完成后做形态校验；
 * 命中缓存立即返回（失败缓存同样返回 null）。
 */
export function loadDictMeta(dictId?: string): Promise<DictVO | null> {
  if (!dictId) return Promise.resolve(null);
  return loadMeta(dictId);
}

/**
 * 取字典元数据（含 tree 属性），用于判断字典是否为树形。
 * 命中缓存直接返回；加载失败返回 null；未命中发起一次异步加载，加载完成前返回 undefined。
 */
export function dictMeta(dictId?: string): DictVO | null | undefined {
  if (!dictId) return undefined;
  if (dictId in metaCache) return metaCache[dictId];
  loadMeta(dictId);
  return undefined;
}

/** 字典是否为树形（加载完成前返回 false，加载完成后 reactive 触发重渲染） */
export function dictIsTree(dictId?: string): boolean {
  return dictMeta(dictId)?.tree === true;
}
