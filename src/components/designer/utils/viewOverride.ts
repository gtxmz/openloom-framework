/**
 * 视图覆盖（overrides）工具模块
 *
 * 视图分层设计：
 * - 基础视图（base_pc / base_mobile）：schema 存完整页面结构（PageSchema）。
 * - 普通视图（pc / mobile）：baseViewId 指向基础视图，overrides 存"相对基础视图的完整差异"。
 *
 * 打开普通视图 = applyViewOverrides(基础schema, overrides) 得到合并结果交给设计器；
 * 保存普通视图 = extractViewOverrides(基础schema, 编辑结果) 自动 diff 出差异写回 overrides。
 * 普通视图允许增删/移动组件，所有差异（增/删/移动/属性修改/页面级设置）均由 diff 自动提取。
 */
import type { ComponentSchema, PageSchema } from "../types";
import { deepClone } from "@/utils/dataUtil";

/** 根容器标识（order 中代表页面根组件列表） */
export const OVERRIDE_ROOT_ID = "__root__";

/**
 * 视图覆盖配置（普通视图相对基础视图的差异）
 * 序列化为 JSON 字符串存储在 BizView.overrides 字段。
 */
export interface BizViewOverrides {
  /** 页面级覆盖（pageName/pageProps/apis/生命周期事件等，不含 components） */
  page?: Partial<Omit<PageSchema, "components">>;
  /** 删除的基础组件（仅记顶层被删 ID，其子树隐含） */
  removed?: string[];
  /** 属性覆盖：componentId → 组件属性的部分覆盖 */
  modified?: Record<string, Partial<ComponentSchema>>;
  /** 新增组件（完整子树；精确位置由 order 决定） */
  added?: { component: ComponentSchema; parentId: string | null }[];
  /** 子级顺序快照：containerId（根为 OVERRIDE_ROOT_ID）→ 有序子组件 ID 数组 */
  order?: Record<string, string[]>;
}

/** 组件引用（组件对象 + 其父组件 ID，根级父为 null） */
interface ComponentRef {
  comp: ComponentSchema;
  parentId: string | null;
}

// ===================== 内部辅助函数 =====================

/** 是否为普通对象（非 null、非数组） */
function isPlainObject(v: any): v is Record<string, any> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** 递归深比较（对象键顺序无关） */
function isEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return a === b;
  if (typeof a !== typeof b) return false;
  if (typeof a !== "object") return false;
  const aIsArr = Array.isArray(a);
  if (aIsArr !== Array.isArray(b)) return false;
  if (aIsArr) {
    if (a.length !== b.length) return false;
    return a.every((item: any, i: number) => isEqual(item, b[i]));
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(k => Object.prototype.hasOwnProperty.call(b, k) && isEqual(a[k], b[k]));
}

/** 构建组件 ID → 引用 的映射（仅遍历主 children 树，不含 labelChildren 等插槽数组） */
function buildComponentMap(schema: PageSchema): Map<string, ComponentRef> {
  const map = new Map<string, ComponentRef>();
  const walk = (list: ComponentSchema[], parentId: string | null) => {
    list.forEach(comp => {
      map.set(comp.id, { comp, parentId });
      if (comp.children?.length) walk(comp.children, comp.id);
    });
  };
  walk(schema.components ?? [], null);
  return map;
}

/** 在页面组件树中按 ID 查找组件 */
function findComponentById(schema: PageSchema, id: string): ComponentSchema | null {
  const search = (list: ComponentSchema[]): ComponentSchema | null => {
    for (const comp of list) {
      if (comp.id === id) return comp;
      if (comp.children?.length) {
        const found = search(comp.children);
        if (found) return found;
      }
    }
    return null;
  };
  return search(schema.components ?? []);
}

/** 从页面组件树中按 ID 删除组件（连同其子树） */
function removeComponentById(schema: PageSchema, id: string): void {
  const removeFrom = (list: ComponentSchema[]): boolean => {
    const idx = list.findIndex(c => c.id === id);
    if (idx > -1) {
      list.splice(idx, 1);
      return true;
    }
    for (const comp of list) {
      if (comp.children?.length && removeFrom(comp.children)) return true;
    }
    return false;
  };
  removeFrom(schema.components ?? []);
}

/**
 * 组件属性 diff（比较两个同名组件，返回部分覆盖补丁）
 * - 跳过 children（结构差异由 removed/added/order 处理）。
 * - props/style 仅记录变化的子键（保证基础视图后续新增的属性能透传）。
 * - 其余键（含 labelChildren/headerChildren/footerChildren 整体、rules、events 等）不同则记录新值。
 */
function diffComponent(base: ComponentSchema, edited: ComponentSchema): Partial<ComponentSchema> | null {
  const patch: Record<string, any> = {};
  const keys = new Set<string>([...Object.keys(base), ...Object.keys(edited)]);
  keys.forEach(key => {
    if (key === "children") return;
    const bv = (base as any)[key];
    const ev = (edited as any)[key];
    if (isEqual(bv, ev)) return;
    if ((key === "props" || key === "style") && isPlainObject(bv) && isPlainObject(ev)) {
      const subPatch: Record<string, any> = {};
      const subKeys = new Set<string>([...Object.keys(bv), ...Object.keys(ev)]);
      subKeys.forEach(sk => {
        if (!isEqual(bv[sk], ev[sk])) subPatch[sk] = deepClone(ev[sk]);
      });
      if (Object.keys(subPatch).length) patch[key] = subPatch;
    } else {
      patch[key] = deepClone(ev);
    }
  });
  return Object.keys(patch).length ? (patch as Partial<ComponentSchema>) : null;
}

/** 页面级 diff（pageName/pageProps/apis/生命周期事件等，不含 components） */
function diffPage(base: PageSchema, edited: PageSchema): Partial<Omit<PageSchema, "components">> | null {
  const patch: Record<string, any> = {};
  const keys: (keyof Omit<PageSchema, "components">)[] = [
    "pageName",
    "pageProps",
    "apis",
    "globalApiCacheDuration",
    "pageLifecycleEvents"
  ];
  keys.forEach(key => {
    const bv = (base as any)[key];
    const ev = (edited as any)[key];
    if (isEqual(bv, ev)) return;
    if (key === "pageProps" && isPlainObject(bv) && isPlainObject(ev)) {
      const subPatch: Record<string, any> = {};
      const subKeys = new Set<string>([...Object.keys(bv), ...Object.keys(ev)]);
      subKeys.forEach(sk => {
        if (!isEqual(bv[sk], ev[sk])) subPatch[sk] = deepClone(ev[sk]);
      });
      if (Object.keys(subPatch).length) patch[key] = subPatch;
    } else {
      patch[key] = deepClone(ev);
    }
  });
  return Object.keys(patch).length ? (patch as Partial<Omit<PageSchema, "components">>) : null;
}

// ===================== 对外核心函数 =====================

/**
 * 合并：基础 schema + 覆盖配置 → 最终 PageSchema
 * 步骤：clone → 删 removed → 应用 page → 应用 modified → 追加 added → 应用 order。
 */
export function applyViewOverrides(base: PageSchema, overrides?: BizViewOverrides): PageSchema {
  const result = deepClone(base);
  if (!overrides) return result;

  // 1. 删除 removed
  (overrides.removed ?? []).forEach(id => removeComponentById(result, id));

  // 2. 应用页面级覆盖（pageProps 浅合并，其余键替换）
  if (overrides.page) {
    Object.entries(overrides.page).forEach(([key, value]) => {
      if (key === "pageProps" && isPlainObject(value) && isPlainObject((result as any).pageProps)) {
        (result as any).pageProps = { ...(result as any).pageProps, ...deepClone(value) };
      } else {
        (result as any)[key] = deepClone(value);
      }
    });
  }

  // 3. 应用属性覆盖（props/style 浅合并，其余键替换）
  if (overrides.modified) {
    Object.entries(overrides.modified).forEach(([id, patch]) => {
      const comp = findComponentById(result, id);
      if (!comp) return;
      Object.entries(patch).forEach(([key, value]) => {
        if ((key === "props" || key === "style") && isPlainObject(value) && isPlainObject((comp as any)[key])) {
          (comp as any)[key] = { ...(comp as any)[key], ...deepClone(value) };
        } else {
          (comp as any)[key] = deepClone(value);
        }
      });
    });
  }

  // 4. 追加新增组件（放入父容器 children 或根列表，精确位置由 order 决定）
  (overrides.added ?? []).forEach(({ component, parentId }) => {
    const clone = deepClone(component);
    if (parentId) {
      const parent = findComponentById(result, parentId);
      if (parent) (parent.children ??= []).push(clone);
    } else {
      result.components.push(clone);
    }
  });

  // 5. 应用顺序快照
  // 先一次性从当前树解析所有目标组件引用，再逐个容器重建 children，
  // 避免跨容器移动时组件被提前从原容器移除而丢失。
  if (overrides.order && Object.keys(overrides.order).length) {
    const idMap = buildComponentMap(result);
    Object.entries(overrides.order).forEach(([containerId, childIds]) => {
      const children = childIds.map(id => idMap.get(id)?.comp).filter((c): c is ComponentSchema => !!c);
      if (containerId === OVERRIDE_ROOT_ID) {
        result.components = children;
      } else {
        const container = idMap.get(containerId)?.comp;
        if (container) container.children = children;
      }
    });
  }

  return result;
}

/**
 * 差异提取：对比基础 schema 与编辑后的 schema，得到覆盖配置。
 * 幂等：未改动直接保存时结果与既有 overrides 等价；全空返回 {}。
 */
export function extractViewOverrides(base: PageSchema, edited: PageSchema): BizViewOverrides {
  const overrides: BizViewOverrides = {};
  const baseMap = buildComponentMap(base);
  const editedMap = buildComponentMap(edited);

  // removed：base 有、edited 无，且其父节点为根或仍存在于 edited（仅记顶层删除）
  const removed: string[] = [];
  baseMap.forEach((ref, id) => {
    if (editedMap.has(id)) return;
    if (ref.parentId === null || editedMap.has(ref.parentId)) removed.push(id);
  });
  if (removed.length) overrides.removed = removed;

  // added：edited 有、base 无，且其父节点为根或存在于 base（仅记顶层新增）
  const added: { component: ComponentSchema; parentId: string | null }[] = [];
  editedMap.forEach((ref, id) => {
    if (baseMap.has(id)) return;
    if (ref.parentId === null || baseMap.has(ref.parentId)) {
      added.push({ component: deepClone(ref.comp), parentId: ref.parentId });
    }
  });
  if (added.length) overrides.added = added;

  // modified：两边都有的组件逐键 diff
  const modified: Record<string, Partial<ComponentSchema>> = {};
  editedMap.forEach((ref, id) => {
    const baseRef = baseMap.get(id);
    if (!baseRef) return;
    const patch = diffComponent(baseRef.comp, ref.comp);
    if (patch) modified[id] = patch;
  });
  if (Object.keys(modified).length) overrides.modified = modified;

  // order：根 + 两边都存在的组件，其 children ID 数组不同则记录 edited 的完整列表
  const order: Record<string, string[]> = {};
  const baseRootIds = (base.components ?? []).map(c => c.id);
  const editedRootIds = (edited.components ?? []).map(c => c.id);
  if (!isEqual(baseRootIds, editedRootIds)) order[OVERRIDE_ROOT_ID] = editedRootIds;
  editedMap.forEach((ref, id) => {
    const baseRef = baseMap.get(id);
    if (!baseRef) return;
    const baseChildIds = (baseRef.comp.children ?? []).map(c => c.id);
    const editedChildIds = (ref.comp.children ?? []).map(c => c.id);
    if (!isEqual(baseChildIds, editedChildIds)) order[id] = editedChildIds;
  });
  if (Object.keys(order).length) overrides.order = order;

  // page：页面级 diff
  const page = diffPage(base, edited);
  if (page) overrides.page = page;

  return overrides;
}

/**
 * 冲突检测：检查覆盖配置中是否有因基础视图变更而失效的引用。
 * 返回失效描述列表（空数组表示无冲突）。
 * - modified 引用的组件已从基础视图删除；
 * - added 的父容器非根、不在基础视图、也不是其他新增组件（孤儿新增）。
 */
export function detectOverrideConflicts(baseSchema: PageSchema, overrides?: BizViewOverrides): string[] {
  const conflicts: string[] = [];
  if (!overrides) return conflicts;
  const baseMap = buildComponentMap(baseSchema);
  const addedIds = new Set((overrides.added ?? []).map(a => a.component.id));

  if (overrides.modified) {
    Object.keys(overrides.modified).forEach(id => {
      if (!baseMap.has(id)) {
        conflicts.push(`覆盖的组件 [${id}] 已从基础视图删除，该覆盖配置已失效`);
      }
    });
  }

  (overrides.added ?? []).forEach(({ component, parentId }) => {
    if (parentId !== null && !baseMap.has(parentId) && !addedIds.has(parentId)) {
      conflicts.push(`新增组件 [${component.label || component.id}] 的父容器 [${parentId}] 已不存在`);
    }
  });

  return conflicts;
}
