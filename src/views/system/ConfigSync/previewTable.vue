<!-- 配置同步预检/执行结果的逐行展示：在线同步与离线导入共用 -->
<template>
  <div class="preview-table">
    <div class="preview-summary">
      <el-tag v-for="item in summary" :key="item.status" :type="item.type" effect="plain">
        {{ item.label }} {{ item.count }}
      </el-tag>
      <span class="preview-total">{{ totalText }}</span>
    </div>
    <ProTable
      :columns="columns"
      :data="visibleItems"
      :max-height="maxHeight"
      :pagination="false"
      :request-auto="false"
      :show-search="false"
      :tool-button="false"
      size="small"
    >
      <template #status="{ row }">
        <el-tag :type="tagType(row.status)" effect="light">{{ row.statusLabel }}</el-tag>
      </template>
      <template #empty>
        <div class="preview-empty">{{ emptyText }}</div>
      </template>
    </ProTable>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps } from "@/components/ProTable/interface";

const props = withDefaults(
  defineProps<{
    items: ConfigSyncPreviewItem[];
    /** 预检阻断提示（用于把提示点名的对象行一并算作未通过项） */
    errors?: string[];
    /** 是否只显示未通过项 */
    failedOnly?: boolean;
    maxHeight?: number;
  }>(),
  {
    items: () => [],
    errors: () => [],
    failedOnly: false,
    maxHeight: 400
  }
);

const columns: ColumnProps<ConfigSyncPreviewItem>[] = [
  { prop: "status", label: "状态", width: 100 },
  { prop: "kindLabel", label: "对象类型", width: 110 },
  { prop: "name", label: "名称", minWidth: 160 },
  { prop: "id", label: "源ID", minWidth: 170 },
  { prop: "businessKey", label: "业务键", minWidth: 150 },
  { prop: "message", label: "说明", minWidth: 180 }
];

/** 阻断类状态：这些行不处理完不允许执行同步 */
const BLOCKING_STATUS: ConfigSyncPreviewStatus[] = ["CONFLICT", "MISSING_DEPENDENCY", "MISSING_DICT"];

/**
 * 未通过项：阻断状态行 + 阻断提示中点名的对象行
 * <p>
 * 钉版本缺失、缺少源侧清单等阻断只体现在提示文案里，对应行状态可能是新增/更新，
 * 因此再按业务键从提示中认领，保证“只看未通过项”能落到真实行。
 */
const failedItems = computed(() => {
  const hit = new Set<string>();
  const identity = (item: ConfigSyncPreviewItem) => `${item.kind}:${item.id}`;
  props.items.forEach(item => {
    if (BLOCKING_STATUS.includes(item.status)) {
      hit.add(identity(item));
    }
  });
  props.errors.forEach(msg => {
    props.items.forEach(item => {
      if (item.businessKey && msg.includes(item.businessKey)) {
        hit.add(identity(item));
      }
    });
  });
  return props.items.filter(item => hit.has(identity(item)));
});

const visibleItems = computed(() => (props.failedOnly ? failedItems.value : props.items));

const totalText = computed(() =>
  props.failedOnly ? `已筛选 ${visibleItems.value.length} / 共 ${props.items.length} 行` : `共 ${props.items.length} 行`
);

const emptyText = computed(() =>
  props.failedOnly ? "表格内无可定位的未通过行，阻断原因见上方提示" : "暂无数据"
);

/** 状态标签配色：阻断类与删除为危险色，其余按新增/更新/跳过区分 */
const tagType = (status: ConfigSyncPreviewStatus): "success" | "warning" | "info" | "danger" => {
  switch (status) {
    case "CREATE":
      return "success";
    case "UPDATE":
      return "warning";
    case "SAME":
      return "info";
    default:
      return "danger";
  }
};

const summary = computed(() => {
  const order: ConfigSyncPreviewStatus[] = [
    "CREATE",
    "UPDATE",
    "DELETE",
    "SAME",
    "CONFLICT",
    "MISSING_DEPENDENCY",
    "MISSING_DICT"
  ];
  const map = new Map<ConfigSyncPreviewStatus, { label: string; count: number }>();
  props.items.forEach(item => {
    const key = item.status;
    const current = map.get(key);
    if (current) {
      current.count += 1;
    } else {
      map.set(key, { label: item.statusLabel || key, count: 1 });
    }
  });
  return order
    .filter(status => map.has(status))
    .map(status => ({ status, label: map.get(status)!.label, count: map.get(status)!.count, type: tagType(status) }));
});
</script>

<style lang="scss" scoped>
.preview-table {
  display: flex;
  flex-direction: column;
  gap: 8px;

  /* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }

  .preview-summary {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .preview-total {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .preview-empty {
    color: var(--el-text-color-secondary);
  }
}
</style>
