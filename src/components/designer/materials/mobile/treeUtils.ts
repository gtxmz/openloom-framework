/**
 * 移动端部门/岗位树工具。
 *
 * 部门、岗位都没有「按 id 查名」的接口，统一用 getSimpleTree 一次性取树后本地解析；
 * 选择弹层按展开后的平面清单渲染，避免 Vant 树选择器只支持两级的限制。
 */

/** 展开后的树节点（保留层级用于缩进展示） */
export interface FlatTreeNode {
  id: string;
  name: string;
  level: number;
  disabled: boolean;
}

/**
 * 树 → 平面节点清单（深度优先，子节点紧跟父节点）
 *
 * @param list 树数据
 * @param level 当前层级（从 0 开始）
 * @param out 收集结果
 */
export function flattenSimpleTree(list?: SimpleTreeType[] | null, level = 0, out: FlatTreeNode[] = []): FlatTreeNode[] {
  for (const node of list || []) {
    if (!node) continue;
    out.push({ id: node.id, name: node.name, level, disabled: !!node.disabled });
    if (node.children?.length) flattenSimpleTree(node.children, level + 1, out);
  }
  return out;
}

/**
 * 在树中递归查找指定 id 的名称
 *
 * @param list 树数据
 * @param value 目标 id
 */
export function findSimpleTreeLabel(list: SimpleTreeType[] | null | undefined, value: any): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  for (const node of list || []) {
    if (!node) continue;
    if (node.id === value || String(node.id) === String(value)) return node.name;
    const childLabel = findSimpleTreeLabel(node.children, value);
    if (childLabel !== undefined) return childLabel;
  }
  return undefined;
}
