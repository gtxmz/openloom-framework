<template>
  <el-dialog v-model="visible" title="数据变更详情" width="900px" top="8vh" draggable destroy-on-close>
    <div class="change-body">
      <!-- 变更上下文：变更人 / 时间 / IP -->
      <div class="change-meta">
        <span class="meta-label">变更人：</span><span class="meta-value">{{ operatorName }}</span>
        <span class="meta-label">变更时间：</span><span class="meta-value">{{ change?.createTime || "-" }}</span>
        <span class="meta-label">IP：</span><span class="meta-value">{{ change?.ip || "-" }}</span>
      </div>

      <!-- 主表字段变更：字段名 / 原值 / 新值 -->
      <template v-if="fieldItems.length">
        <div class="section-title">字段变更</div>
        <el-table :data="fieldItems" border size="small">
          <el-table-column prop="fieldName" label="字段名" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.fieldName || row.fieldKey }}</template>
          </el-table-column>
          <el-table-column label="原值" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ formatValue(row.oldValue) }}</template>
          </el-table-column>
          <el-table-column label="新值" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ formatValue(row.newValue) }}</template>
          </el-table-column>
        </el-table>
      </template>

      <!-- 子表明细变更：整体一条，变更前后对照 -->
      <div v-for="sub in subItems" :key="sub.fieldKey || sub.fieldName" class="sub-block">
        <div class="section-title">子表明细：{{ sub.fieldName || sub.fieldKey }}</div>
        <div class="sub-compare">
          <div class="sub-pane">
            <div class="sub-pane__label">变更前</div>
            <pre class="sub-json">{{ formatJson(sub.oldValue) }}</pre>
          </div>
          <div class="sub-pane">
            <div class="sub-pane__label">变更后</div>
            <pre class="sub-json">{{ formatJson(sub.newValue) }}</pre>
          </div>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

defineOptions({ name: "ChangeDetailDialog" });

const visible = ref(false);
const change = ref<FlowDataChange | null>(null);

const operatorName = computed(() => change.value?.operatorName || "系统");
const fieldItems = computed(() => (change.value?.items ?? []).filter(i => i.kind === "field"));
const subItems = computed(() => (change.value?.items ?? []).filter(i => i.kind === "sub"));

const acceptParams = (params: { change: FlowDataChange }) => {
  change.value = params.change;
  visible.value = true;
};

function formatValue(value: any): string {
  if (value === null || value === undefined || value === "") return "（空）";
  return String(value);
}

function formatJson(value: any): string {
  if (value === null || value === undefined) return "（空）";
  return JSON.stringify(value, null, 2);
}

defineExpose({ acceptParams });
</script>

<style scoped lang="scss">
.change-body {
  max-height: 65vh;
  overflow-y: auto;
}

.change-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 8px 12px;
  margin-bottom: 14px;
  background: #f5f7fa;
  border-radius: 4px;

  .meta-label {
    color: #909399;
  }

  .meta-value {
    color: #303133;
  }
}

.section-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.sub-block {
  margin-top: 14px;

  &:first-of-type {
    margin-top: 0;
  }
}

.sub-compare {
  display: flex;
  gap: 12px;
}

.sub-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid #ebeef5;
  border-radius: 4px;

  &__label {
    padding: 6px 10px;
    font-size: 13px;
    color: #606266;
    background: #f5f7fa;
    border-bottom: 1px solid #ebeef5;
  }
}

.sub-json {
  max-height: 300px;
  margin: 0;
  padding: 10px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
