import type { ComponentSchema } from "../types";
import { getComponentDisplayName } from "../components/registry";
import { collectChildArrays } from "./componentSlots";

/** 组件基础信息（供补全、高亮、树显示共用） */
export interface ComponentInfo {
  id: string;
  label: string;
  type: string;
  field?: string;
  hidden?: boolean;
}

/** 组件树节点（el-tree 数据） */
export interface ComponentTreeNode extends ComponentInfo {
  children?: ComponentTreeNode[];
}

/**
 * 递归扁平化组件列表
 * @param includeExtraChildren 是否同时收集插槽子组件（旧版四个具名插槽与通用 slots），默认收集；
 *   仅需主 children 树时显式传 false
 */
export function flattenComponentList(components: ComponentSchema[], includeExtraChildren = true): ComponentInfo[] {
  const result: ComponentInfo[] = [];
  const walk = (comps: ComponentSchema[]) => {
    for (const comp of comps) {
      result.push({
        id: comp.id,
        label: getComponentDisplayName(comp),
        type: comp.type,
        field: comp.field,
        hidden: comp.hidden
      });
      if (comp.children?.length) walk(comp.children);
      if (includeExtraChildren) {
        collectChildArrays(comp)
          .filter(({ key }) => key !== "children")
          .forEach(({ children }) => walk(children));
      }
    }
  };
  walk(components);
  return result;
}

/**
 * 构建 el-tree 组件树数据
 * @param options.recurseExtraChildren 插槽子组件是否保留自身子树；
 *   false 时它们作为叶子节点显示（带 [标签]/[头部]/[右部]/[底部] 前缀），true 时保留完整子树
 */
export function buildComponentTreeData(
  components: ComponentSchema[],
  options?: { recurseExtraChildren?: boolean }
): ComponentTreeNode[] {
  const recurseExtra = options?.recurseExtraChildren ?? false;

  function toNode(comp: ComponentSchema, labelPrefix?: string): ComponentTreeNode {
    const node: ComponentTreeNode = {
      id: comp.id,
      label: `${labelPrefix || ""}${getComponentDisplayName(comp)}`,
      type: comp.type,
      field: comp.field,
      hidden: comp.hidden
    };
    const children: ComponentTreeNode[] = [];
    if (comp.children?.length) {
      children.push(...comp.children.map(c => toNode(c)));
    }
    const extraGroups: Array<[ComponentSchema[] | undefined, string]> = [
      [comp.labelChildren, "[标签] "],
      [comp.headerChildren, "[头部] "],
      [comp.headerRightChildren, "[右部] "],
      [comp.footerChildren, "[底部] "]
    ];
    if (comp.slots) {
      for (const [key, list] of Object.entries(comp.slots)) {
        extraGroups.push([list, `[${key}] `]);
      }
    }
    for (const [group, prefix] of extraGroups) {
      if (!group?.length) continue;
      if (recurseExtra) {
        children.push(...group.map(c => toNode(c, prefix)));
      } else {
        children.push(
          ...group.map(c => ({
            id: c.id,
            label: `${prefix}${getComponentDisplayName(c)}`,
            type: c.type,
            field: c.field,
            hidden: c.hidden
          }))
        );
      }
    }
    if (children.length) {
      node.children = children;
    }
    return node;
  }

  return components.map(c => toNode(c));
}
