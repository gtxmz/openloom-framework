<template>
  <div class="model-panel">
    <div class="panel-header">
      <span class="panel-title">数据模型</span>
    </div>

    <!-- 模型字段树 -->
    <div v-if="dataModel && dataModel.length" class="model-tree-wrapper">
      <el-tree
        :data="treeData"
        :props="treeProps"
        node-key="id"
        default-expand-all
        :expand-on-click-node="false"
        class="model-tree"
      >
        <template #default="{ data }">
          <div class="tree-node">
            <span class="node-label">{{ data.label }}</span>
            <span class="node-key">{{ data.fieldKey }}</span>
            <span class="node-type" :class="'type-' + data.rawType">{{ data.rawType }}</span>
          </div>
        </template>
      </el-tree>
    </div>

    <!-- 空状态 -->
    <div v-else class="model-empty">
      <el-empty description="暂无数据模型" :image-size="60" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import type { DataModel } from "@/components/WorkflowEditor/types";
import { DESIGNER_DATA_MODEL_KEY } from "../types";

defineOptions({ name: "ModelPanel" });

const dataModel = inject(DESIGNER_DATA_MODEL_KEY, undefined);

interface TreeNode {
  id: string;
  label: string;
  fieldKey: string;
  rawType: string;
  children?: TreeNode[];
}

const treeProps = {
  children: "children",
  label: "label"
};

/** 将 DataModel 转为树节点（附加类型显示信息） */
function toTreeNodes(models: DataModel[]): TreeNode[] {
  return models.map(m => ({
    id: m.id,
    label: m.label,
    fieldKey: m.fieldKey,
    rawType: m.type,
    children: m.children?.length ? toTreeNodes(m.children) : undefined
  }));
}

const treeData = computed<TreeNode[]>(() => {
  if (!dataModel?.value) return [];
  return toTreeNodes(dataModel.value);
});
</script>

<style scoped lang="scss">
.model-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;

    .panel-title {
      font-size: 14px;
      font-weight: 600;
      color: #303133;
    }
  }

  .model-tree-wrapper {
    flex: 1;
    overflow-y: auto;
    padding: 8px 0;
  }

  .model-tree {
    background: transparent;

    :deep(.el-tree-node__content) {
      height: 32px;
      padding-right: 12px;
    }
  }

  .tree-node {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-width: 0;
    font-size: 13px;

    .node-label {
      color: #303133;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .node-key {
      color: #909399;
      font-size: 11px;
      font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
      white-space: nowrap;
    }

    .node-type {
      margin-left: auto;
      font-size: 10px;
      padding: 1px 5px;
      border-radius: 3px;
      white-space: nowrap;
      flex-shrink: 0;
      background: #f4f4f5;
      color: #909399;

      &.type-TEXT,
      &.type-LONG_TEXT {
        background: #ecf5ff;
        color: #409eff;
      }
      &.type-INTEGER,
      &.type-DECIMAL {
        background: #fdf6ec;
        color: #e6a23c;
      }
      &.type-DATE,
      &.type-TIME,
      &.type-DATETIME {
        background: #f0f9eb;
        color: #67c23a;
      }
      &.type-BOOLEAN {
        background: #fef0f0;
        color: #f56c6c;
      }
      &.type-ID,
      &.type-ARRAY_MAX,
      &.type-ARRAY_1000 {
        background: #f4f0fe;
        color: #7c5cfc;
      }
      &.type-OBJECT {
        background: #e8f7f7;
        color: #13c2c2;
      }
      &.type-CODE {
        background: #fff7e6;
        color: #d48806;
      }
    }
  }

  .model-empty {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }
}
</style>
