import { computed, reactive, ref, watch } from "vue";

export type MenuPlatformKey = SimpleMenu["platform"];

interface MenuIdPartition {
  PC: string[];
  MOBILE: string[];
  /** 树中已不存在的历史菜单 id，提交时原样带回 */
  orphan: string[];
}

/** 菜单树扁平化（返回原节点引用，不复制 children） */
function flattenMenus(tree: SimpleMenu[] | undefined): SimpleMenu[] {
  return (tree ?? []).flatMap(menu => [menu, ...flattenMenus(menu.children as SimpleMenu[] | undefined)]);
}

/** 按平台过滤后以 parentId 重建树；父节点不在同平台集合中的节点提升为根，避免丢节点 */
function buildPlatformTree(tree: SimpleMenu[] | undefined, platform: MenuPlatformKey): SimpleMenu[] {
  const flat = flattenMenus(tree).filter(menu => menu.platform === platform);
  const nodes = new Map<string, SimpleMenu>();
  flat.forEach(menu => nodes.set(String(menu.id), { ...menu, children: [] } as SimpleMenu));
  const roots: SimpleMenu[] = [];
  flat.forEach(menu => {
    const node = nodes.get(String(menu.id))!;
    const parent = menu.parentId == null ? undefined : nodes.get(String(menu.parentId));
    if (parent) (parent.children as SimpleMenu[]).push(node);
    else roots.push(node);
  });
  return roots;
}

/**
 * 菜单授权按平台分类：把全量菜单树拆成 PC/移动端两棵子树展示；
 * 已选 id 按平台分区保存（树中不存在的历史 id 进 orphan），提交前合并回原字段。
 * 支持多个 id 集合（部门需要 menuList 与 menuInheritList 两套）。
 */
export function usePlatformMenuSelection(menuTree: () => SimpleMenu[] | undefined) {
  const platform = ref<MenuPlatformKey>("PC");
  const partitions = reactive<Record<string, MenuIdPartition>>({});
  const pendingIds = new Map<string, string[]>();

  const flatMenus = computed(() => flattenMenus(menuTree()));
  const platformById = computed(() => new Map(flatMenus.value.map(menu => [String(menu.id), menu.platform])));
  const platformTree = computed(() => buildPlatformTree(menuTree(), platform.value));

  function ensurePartition(key: string): MenuIdPartition {
    if (!partitions[key]) partitions[key] = { PC: [], MOBILE: [], orphan: [] };
    return partitions[key];
  }

  function split(key: string, ids: string[] | undefined) {
    const partition = ensurePartition(key);
    partition.PC = [];
    partition.MOBILE = [];
    partition.orphan = [];
    (ids ?? []).forEach(id => {
      const owner = platformById.value.get(String(id));
      if (owner === "MOBILE") partition.MOBILE.push(id);
      else if (owner === "PC") partition.PC.push(id);
      else partition.orphan.push(id);
    });
  }

  /** 打开弹窗时装载已选 id；树尚未就绪则暂存，树到达后补拆 */
  function load(key: string, ids: string[] | undefined) {
    if (flatMenus.value.length) {
      split(key, ids);
      pendingIds.delete(key);
    } else {
      pendingIds.set(key, [...(ids ?? [])]);
    }
  }

  watch(flatMenus, () => {
    if (!flatMenus.value.length || !pendingIds.size) return;
    pendingIds.forEach((ids, key) => split(key, ids));
    pendingIds.clear();
  });

  /** 当前平台的可写已选数组，供树选择器 v-model 绑定 */
  function current(key: string) {
    const partition = ensurePartition(key);
    return computed<string[]>({
      get: () => partition[platform.value],
      set: value => {
        partition[platform.value] = value ?? [];
      }
    });
  }

  /** 提交前合并两平台与历史 id，去重 */
  function merge(key: string): string[] {
    const partition = ensurePartition(key);
    return [...new Set([...partition.PC, ...partition.MOBILE, ...partition.orphan])];
  }

  /** 指定平台已选数量 */
  function count(key: string, target: MenuPlatformKey): number {
    return ensurePartition(key)[target].length;
  }

  return {
    platform,
    platformTree,
    flatMenus,
    load,
    current,
    merge,
    count
  };
}