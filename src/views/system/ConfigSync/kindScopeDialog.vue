<!-- 可同步的配置与数据类型说明：入口类型与从属类型分组展示 -->
<template>
  <el-dialog v-model="visible" destroy-on-close draggable title="可同步的配置与数据类型" width="920px">
    <p class="scope-tip">
      同步以对象为入口：勾选入口后，从属对象与依赖项由后端自动带出；正式区会镜像测试区的对象、历史版本与模型字段，多出的项会被删除。
    </p>
    <div class="scope-group">
      <h4 class="scope-title">可单独选择的入口类型（{{ CONFIG_SYNC_ENTRY_KINDS.length }} 类）</h4>
      <ProTable
        :columns="entryColumns"
        :data="CONFIG_SYNC_ENTRY_KINDS"
        :max-height="260"
        :pagination="false"
        :request-auto="false"
        :show-search="false"
        :tool-button="false"
        size="small"
      >
        <template #dependsOn="{ row }">{{ dependenciesOf(row) }}</template>
        <template #versioned="{ row }">{{ row.versioned ? "含版本" : "无" }}</template>
      </ProTable>
    </div>
    <div class="scope-group">
      <h4 class="scope-title">随父对象整体同步的从属类型（{{ CONFIG_SYNC_OWNED_KINDS.length }} 类）</h4>
      <ProTable
        :columns="ownedColumns"
        :data="CONFIG_SYNC_OWNED_KINDS"
        :max-height="180"
        :pagination="false"
        :request-auto="false"
        :show-search="false"
        :tool-button="false"
        size="small"
      >
        <template #owner="{ row }">{{ row.owner ? configSyncKindLabel(row.owner) : "-" }}</template>
      </ProTable>
    </div>
    <template #footer>
      <el-button type="primary" @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps } from "@/components/ProTable/interface";
import {
  CONFIG_SYNC_ENTRY_KINDS,
  CONFIG_SYNC_OWNED_KINDS,
  ConfigSyncKindItem,
  configSyncKindLabel
} from "./kindCatalog";

const entryColumns: ColumnProps<ConfigSyncKindItem>[] = [
  { prop: "label", label: "对象类型", width: 110 },
  { prop: "kind", label: "类型编码", width: 150 },
  { prop: "dependsOn", label: "依赖对象", minWidth: 170 },
  { prop: "versioned", label: "版本链", width: 90 },
  { prop: "description", label: "说明", minWidth: 260 }
];

const ownedColumns: ColumnProps<ConfigSyncKindItem>[] = [
  { prop: "label", label: "对象类型", width: 110 },
  { prop: "kind", label: "类型编码", width: 150 },
  { prop: "owner", label: "随父对象同步", minWidth: 150 },
  { prop: "description", label: "说明", minWidth: 360 }
];

const visible = ref(false);

/** 依赖对象的中文名，无依赖显示「无」（入参只取依赖字段，兼容表格插槽的松散行类型） */
const dependenciesOf = (item: Pick<ConfigSyncKindItem, "dependsOn">) => {
  if (!item.dependsOn?.length) return "无";
  return item.dependsOn.map(configSyncKindLabel).join("、");
};

const open = () => {
  visible.value = true;
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.scope-tip {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-secondary);
}

.scope-group + .scope-group {
  margin-top: 16px;
}

/* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
.scope-group {
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }
}

.scope-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
