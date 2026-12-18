<template>
  <div class="outline-panel">
    <!-- 面板头部 -->
    <div class="panel-header">
      <span class="panel-title">组件大纲</span>
      <span class="panel-count">共 {{ totalCount }} 个组件</span>
    </div>

    <!-- 大纲树 -->
    <div class="outline-tree">
      <el-tree
        ref="treeRef"
        :data="treeData"
        node-key="id"
        :props="treeProps"
        draggable
        :allow-drag="allowDrag"
        :allow-drop="allowDrop"
        highlight-current
        default-expand-all
        :expand-on-click-node="false"
        @node-click="handleNodeClick"
        @node-drop="handleDrop"
        @node-drag-end="handleDragEnd"
      >
        <template #default="{ node, data }">
          <span class="tree-node">
            <Icon class="node-icon" :icon="data.icon" width="16" />
            <span class="node-label" :class="{ 'is-hidden': data.hidden }" :title="node.label">{{ node.label }}</span>
            <span v-if="data.isLabelChild" class="node-label-child-tag">标签</span>
            <span v-if="data.isHeaderChild" class="node-label-child-tag">头部</span>
            <span v-if="data.isHeaderRightChild" class="node-label-child-tag">右部</span>
            <span v-if="data.isFooterChild" class="node-label-child-tag">底部</span>
            <span v-if="data.isSlotChild" class="node-label-child-tag">{{ data.slotLabel || "插槽" }}</span>
            <span v-if="data.field" class="node-field">{{ data.field }}</span>
            <span v-if="data.id !== PAGE_NODE_ID" class="node-actions">
              <el-icon
                class="action-icon"
                :class="{ 'is-active': data.locked }"
                :title="data.locked ? '解锁' : '锁定'"
                @click.stop="handleToggleLock(data)"
              >
                <Unlock v-if="data.locked" />
                <Lock v-else />
              </el-icon>
              <el-icon
                class="action-icon"
                :class="{ 'is-active': data.hidden }"
                :title="data.hidden ? '显示' : '隐藏'"
                @click.stop="handleToggleHidden(data)"
              >
                <View v-if="data.hidden" />
                <Hide v-else />
              </el-icon>
              <el-icon class="action-icon" title="复制" @click.stop="handleCopy(data)">
                <CopyDocument />
              </el-icon>
              <el-icon class="action-icon" title="删除" @click.stop="handleDelete(data)">
                <Delete />
              </el-icon>
            </span>
          </span>
        </template>
      </el-tree>

      <!-- 空状态 -->
      <el-empty v-if="treeData.length === 0" description="暂无组件，从组件面板拖入" :image-size="60" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { Lock, Unlock, View, Hide, CopyDocument, Delete } from "@element-plus/icons-vue";
import { useDesigner, PAGE_NODE_ID } from "../hooks/useDesigner";
import { componentRegistry, getComponentDisplayName } from "../components";
import { isDropAllowed, markDropBlocked, markDropAllowed, handleDragEnd } from "../components/dragRules";
import type { ComponentSchema } from "../types";
import { collectChildArrays, type LegacyChildKey } from "../utils/componentSlots";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "OutlinePanel" });

const designerStore = useDesigner();

// el-tree 实例引用
const treeRef = ref<any>();

// el-tree 属性映射
const treeProps = {
  label: "label",
  children: "children"
};

/** 树节点数据结构 */
interface TreeNode {
  id: string;
  label: string;
  type: string;
  field?: string;
  locked?: boolean;
  hidden?: boolean;
  icon: string;
  children?: TreeNode[];
  isLabelChild?: boolean;
  isHeaderChild?: boolean;
  isHeaderRightChild?: boolean;
  isFooterChild?: boolean;
  /** 通用插槽子组件标记（在线组件等 slots 容器） */
  isSlotChild?: boolean;
  /** 通用插槽键（展示在节点标签上） */
  slotLabel?: string;
}

/** 递归从 pageSchema.components 构建树数据 */
function buildTree(components: ComponentSchema[]): TreeNode[] {
  return components.map(comp => {
    const node: TreeNode = {
      id: comp.id,
      label: getComponentDisplayName(comp),
      type: comp.type,
      locked: comp.locked,
      hidden: comp.hidden,
      icon: comp.icon!
    };
    if (comp.field) {
      node.field = comp.field;
    }

    // 收集子节点：旧版具名插槽（带特殊标记的叶子节点）+ 通用 slots + 常规子组件
    const childNodes: TreeNode[] = [];
    const legacySlotFlags: Array<[LegacyChildKey, "isLabelChild" | "isHeaderChild" | "isHeaderRightChild" | "isFooterChild"]> = [
      ["labelChildren", "isLabelChild"],
      ["headerChildren", "isHeaderChild"],
      ["headerRightChildren", "isHeaderRightChild"],
      ["footerChildren", "isFooterChild"]
    ];
    for (const [key, flag] of legacySlotFlags) {
      const children = comp[key];
      if (!children?.length) continue;
      for (const child of children) {
        const slotNode: TreeNode = {
          id: child.id,
          label: getComponentDisplayName(child),
          type: child.type,
          locked: child.locked,
          hidden: child.hidden,
          icon: child.icon!,
          field: child.field
        };
        (slotNode as any)[flag] = true;
        childNodes.push(slotNode);
      }
    }

    // 通用插槽子组件（在线组件等声明 slots 的容器）
    if (comp.slots) {
      for (const [slotKey, slotChildren] of Object.entries(comp.slots)) {
        if (!Array.isArray(slotChildren)) continue;
        for (const child of slotChildren) {
          childNodes.push({
            id: child.id,
            label: getComponentDisplayName(child),
            type: child.type,
            locked: child.locked,
            hidden: child.hidden,
            icon: child.icon!,
            field: child.field,
            isSlotChild: true,
            slotLabel: slotKey
          });
        }
      }
    }

    // 常规子组件
    if (comp.children && comp.children.length > 0) {
      childNodes.push(...buildTree(comp.children));
    }

    if (childNodes.length > 0) {
      node.children = childNodes;
    }
    return node;
  });
}

/** 树数据（最外层为“页面”根节点，响应 pageSchema 变化） */
const treeData = computed<TreeNode[]>(() => {
  const pageNode: TreeNode = {
    id: PAGE_NODE_ID,
    label: "页面",
    type: "page",
    icon: "mdi:newspaper-variant-outline"
  };
  const children = buildTree(designerStore.pageSchema.components);
  if (children.length > 0) {
    pageNode.children = children;
  }
  return [pageNode];
});

/** 递归统计组件总数（含全部子数组：旧版具名插槽与通用 slots） */
function countComponents(components: ComponentSchema[]): number {
  return components.reduce((sum, comp) => {
    return sum + 1 + collectChildArrays(comp).reduce((inner, { children }) => inner + countComponents(children), 0);
  }, 0);
}

const totalCount = computed(() => countComponents(designerStore.pageSchema.components));

/** 点击节点选中对应组件（点击“页面”节点时选中页面本身） */
function handleNodeClick(data: TreeNode) {
  if (data.id === PAGE_NODE_ID) {
    designerStore.selectComponent(PAGE_NODE_ID);
    return;
  }
  designerStore.selectComponent(data.id);
  scrollToComponent(data.id);
}

/** 将画布滚动到指定组件可视范围内（仅滚动 .design-canvas-wrapper，不影响页面） */
function scrollToComponent(componentId: string) {
  const wrapper = document.querySelector(".design-canvas-wrapper");
  const target = document.querySelector(`[data-component-id="${componentId}"]`);
  if (!wrapper || !target) return;

  const targetRect = target.getBoundingClientRect();
  const wrapperRect = wrapper.getBoundingClientRect();

  // 判断目标是否在 wrapper 可视范围内
  const isVisible =
    targetRect.top >= wrapperRect.top &&
    targetRect.bottom <= wrapperRect.bottom &&
    targetRect.left >= wrapperRect.left &&
    targetRect.right <= wrapperRect.right;

  if (!isVisible) {
    // 计算需要滚动的距离，将目标滚动到 wrapper 可视区域中心附近
    const scrollTop = targetRect.top - wrapperRect.top + wrapper.scrollTop - (wrapperRect.height - targetRect.height) / 2;
    const scrollLeft = targetRect.left - wrapperRect.left + wrapper.scrollLeft - (wrapperRect.width - targetRect.width) / 2;

    wrapper.scrollTo({ top: scrollTop, left: scrollLeft, behavior: "smooth" });
  }
}

/** 切换锁定状态 */
function handleToggleLock(data: TreeNode) {
  designerStore.toggleLock(data.id);
}

/** 切换隐藏状态 */
function handleToggleHidden(data: TreeNode) {
  designerStore.toggleHidden(data.id);
}

/** 复制组件 */
function handleCopy(data: TreeNode) {
  designerStore.copyComponent(data.id);
}

/** 删除组件 */
function handleDelete(data: TreeNode) {
  designerStore.removeComponent(data.id);
}

/** 判断组件类型是否为容器（可接收子组件） */
function isContainerType(type: string): boolean {
  return componentRegistry.get(type)?.isContainer ?? false;
}

/** 拖拽允许判断：页面节点不可拖拽 */
function allowDrag(draggingNode: any): boolean {
  if (draggingNode.data.id === PAGE_NODE_ID) return false;
  // 表格头部子组件、头部右侧子组件、底部子组件与通用插槽子组件不可通过大纲拖拽移动（通过画布拖拽管理）
  return !draggingNode.data.isHeaderChild && !draggingNode.data.isHeaderRightChild && !draggingNode.data.isFooterChild && !draggingNode.data.isSlotChild;
}

/**
 * 放置允许判断
 * - 不能拖到页面节点（根节点不可作为放置目标）
 * - type 为 inner 时，目标必须是容器组件
 * - 不能拖到自己的子孙节点中（避免循环引用）
 */
function allowDrop(draggingNode: any, dropNode: any, type: "prev" | "inner" | "next"): boolean {
  const draggingId = draggingNode.data.id;
  const dropId = dropNode.data.id;

  // 页面节点不可作为放置目标
  if (dropId === PAGE_NODE_ID) return false;

  // 不能拖放到表格头部子组件、头部右侧子组件、底部子组件或通用插槽子组件位置（通过画布拖拽管理）
  if (dropNode.data.isHeaderChild || dropNode.data.isHeaderRightChild || dropNode.data.isFooterChild || dropNode.data.isSlotChild) return false;

  // 不能拖到自己的子孙节点中（避免循环引用）
  if (designerStore.isDescendant(draggingId, dropId)) return false;

  // inner 时目标必须是容器组件
  if (type === "inner" && !isContainerType(dropNode.data.type)) return false;

  // 父子容器约束：tabPane 只能放入 tabs，collapseItem 只能放入 collapse
  // inner 放入 dropNode；prev/next 放入 dropNode 的父容器
  const draggedType = draggingNode.data.type;
  const targetContainerType = type === "inner" ? dropNode.data.type : dropNode.parent?.data?.type;
  if (!isDropAllowed(draggedType, targetContainerType)) {
    // 仅记录被阻止，提示延迟到松手时（node-drag-end）触发
    markDropBlocked(draggedType);
    return false;
  }
  // 校验通过，清除阻止标志（避免拖拽途中经过禁止区域后最终落在合法区域仍误提示）
  markDropAllowed();
  return true;
}

/**
 * 拖拽完成处理：将 el-tree 的拖拽结果同步到 pageSchema
 * el-tree node-drop 的 dropType: "before" | "after" | "inner"
 */
function handleDrop(draggingNode: any, dropNode: any, dropType: string): void {
  const sourceId = draggingNode.data.id;
  const targetId = dropNode.data.id;

  let position: "before" | "after" | "inside";
  if (dropType === "before") {
    position = "before";
  } else if (dropType === "after") {
    position = "after";
  } else {
    position = "inside";
  }

  designerStore.moveComponent(sourceId, targetId, position);
}

/**
 * 同步选中状态到树高亮：
 * 当 selectedComponentId 变化（如画布点击、属性面板操作）时，
 * 更新树的当前节点高亮。
 */
watch(
  () => designerStore.selectedComponentId,
  id => {
    nextTick(() => {
      if (id) {
        treeRef.value?.setCurrentKey(id);
      } else {
        treeRef.value?.setCurrentKey(null);
      }
    });
  }
);
</script>

<style scoped lang="scss">
.outline-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #fff;

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 12px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;

    .panel-title {
      font-size: 13px;
      font-weight: 600;
      color: #303133;
    }

    .panel-count {
      font-size: 12px;
      color: #909399;
    }
  }

  .outline-tree {
    flex: 1;
    overflow: auto;
    padding: 4px 0;

    :deep(.el-tree) {
      background: transparent;
      min-width: 100%;
      display: inline-block;

      .el-tree-node__content {
        height: 32px;
        padding-left: 8px;

        &:hover {
          background: #f5f7fa;
        }
      }

      .el-tree-node.is-current > .el-tree-node__content {
        background: var(--el-color-primary-light-9);
      }
    }
  }

  .tree-node {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-right: 8px;

    .node-icon {
      flex-shrink: 0;
      font-size: 14px;
      color: #606266;
    }

    .node-label {
      flex-shrink: 0;
      font-size: 12px;
      color: #303133;
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      &.is-hidden {
        opacity: 0.45;
        text-decoration: line-through;
      }
    }

    .node-field {
      flex-shrink: 0;
      font-size: 11px;
      color: #909399;
      padding: 1px 4px;
      background: #f4f4f5;
      border-radius: 2px;
    }

    .node-label-child-tag {
      flex-shrink: 0;
      font-size: 10px;
      color: #67c23a;
      padding: 1px 4px;
      background: #f0f9eb;
      border-radius: 2px;
      border: 1px solid #e1f3d8;
    }

    .node-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;

      .action-icon {
        font-size: 13px;
        color: #909399;
        cursor: pointer;
        opacity: 0;
        transition:
          opacity 0.15s,
          color 0.15s;

        &:hover {
          color: var(--el-color-primary);
        }

        &.is-active {
          opacity: 1;
          color: #e6a23c;
        }
      }
    }
  }

  // hover 时显示操作图标
  :deep(.el-tree-node__content:hover) {
    .action-icon {
      opacity: 1;
    }
  }

  :deep(.el-empty) {
    padding: 24px 0;
  }
}
</style>
