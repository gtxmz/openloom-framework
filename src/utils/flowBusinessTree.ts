/**
 * 流程干预/待办管理的业务筛选树：模块 → 业务两级。
 * 只保留有业务的模块（空模块不出现），无归属模块的孤儿业务丢弃。
 * 模块节点可勾选（树为非严格模式，勾模块=全选其下业务），提交前须按 moduleIds 剔除模块节点自身的值。
 */

/** 树节点：SearchFormItem 的 tree-select 分支固定按 label/children 取节点字段，value 由 nodeKey 取 */
export interface FlowBusinessTreeNode {
  label: string;
  value: string;
  children?: FlowBusinessTreeNode[];
}

/** 参与组装的模块（只用到 id/name，避免依赖模块接口完整类型） */
export interface FlowBusinessTreeModule {
  id: string;
  name: string;
}

/** 参与组装的业务（moduleId 决定挂到哪个模块下） */
export interface FlowBusinessTreeBusiness {
  id: string;
  moduleId: string;
  name: string;
}

/**
 * 组装「模块 → 业务」两级树
 *
 * @param modules 模块列表（顺序沿用后端返回）
 * @param businesses 全部业务（顺序沿用后端返回）
 * @returns 两级树；没有业务的模块与无归属的孤儿业务都不会出现
 */
export function buildFlowBusinessTree(
  modules: FlowBusinessTreeModule[],
  businesses: FlowBusinessTreeBusiness[]
): FlowBusinessTreeNode[] {
  const businessByModule = new Map<string, FlowBusinessTreeNode[]>();
  businesses.forEach(business => {
    if (!business?.moduleId) return;
    const children = businessByModule.get(business.moduleId) ?? [];
    children.push({ label: business.name, value: business.id });
    businessByModule.set(business.moduleId, children);
  });
  return modules
    .filter(module => (businessByModule.get(module.id)?.length ?? 0) > 0)
    .map(module => ({ label: module.name, value: module.id, children: businessByModule.get(module.id)! }));
}

/**
 * 把树选择器的值收敛成纯业务 id：勾中的模块展开为其下全部业务，模块节点自身的值不进请求。
 * 不依赖「勾父节点是否连带 emit 子节点」这一上游行为，两种情形都得到同一结果。
 *
 * @param selectedIds 树选择器的值（可能同时含模块节点与业务节点）
 * @param tree 业务树
 * @returns 去重后的业务 id；未选中任何节点时返回空数组
 */
export function pickBusinessIds(selectedIds: string[] | undefined, tree: FlowBusinessTreeNode[]): string[] {
  const selected = new Set((selectedIds ?? []).map(String));
  const businessIds = new Set<string>();
  tree.forEach(module => {
    const moduleChecked = selected.has(module.value);
    module.children?.forEach(business => {
      if (moduleChecked || selected.has(business.value)) businessIds.add(business.value);
    });
  });
  return [...businessIds];
}
