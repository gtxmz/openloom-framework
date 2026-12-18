import type { OnlineCompExample } from "./types";

const DETAIL_GRID_SOURCE = `<template>
  <div class="detail-grid">
    <div class="detail-grid__bar">
      <span class="detail-grid__title">{{ title }}</span>
      <div class="detail-grid__actions">
        <span class="detail-grid__perm">行权限：新增 {{ rowPerm.create ? "是" : "否" }} / 修改 {{ rowPerm.update ? "是" : "否" }} / 删除 {{ rowPerm.delete ? "是" : "否" }}</span>
        <el-button size="small" :disabled="disabled || !rowPerm.create" @click="addRow">新增行</el-button>
      </div>
    </div>
    <el-table :data="rows" border size="small" row-key="id">
      <el-table-column type="index" width="50" label="#" />
      <el-table-column v-for="col in visibleColumns" :key="col.field" :width="col.width || ''">
        <template #header>
          <span v-if="isRequired(col.field)" class="detail-grid__required">*</span>
          {{ col.label }}
        </template>
        <template #default="{ row }">
          <el-input
            v-model="row[col.field]"
            size="small"
            :disabled="isCellDisabled(row, col.field)"
            @change="emitChange"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="80">
        <template #default="{ $index }">
          <el-button link type="danger" size="small" :disabled="!rowPerm.delete" @click="removeRow($index)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <div v-if="!visibleColumns.length" class="detail-grid__empty">请先在元数据中配置列</div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  title: { type: String, default: "明细" },
  columns: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
  readonly: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  __rowPerm: { type: Object, default: null },
  __columnPerms: { type: Object, default: null }
});

const emit = defineEmits(["update:modelValue", "change"]);

const rows = ref((props.modelValue || []).map(item => ({ ...item })));
let seq = rows.value.length;

watch(
  () => props.modelValue,
  value => {
    if (value === rows.value) return;
    rows.value = (value || []).map(item => ({ ...item }));
  }
);

const rowPerm = computed(() => sdk.perm.row(props));

const visibleColumns = computed(() =>
  (props.columns || []).filter(col => col && col.field && !sdk.perm.isColumnHidden(props, col.field))
);

const locked = computed(() => props.disabled || props.readonly || props.loading);

function isRequired(field) {
  return props.__columnPerms && props.__columnPerms[field] && props.__columnPerms[field].required === true;
}

function isCellDisabled(row, field) {
  return locked.value || sdk.perm.isRowLocked(props, row) || !sdk.perm.isColumnWritable(props, field);
}

function emitChange() {
  emit("update:modelValue", rows.value);
  emit("change", rows.value);
}

function addRow() {
  if (locked.value || !rowPerm.value.create) return;
  seq += 1;
  const row = { id: "new_" + seq };
  visibleColumns.value.forEach(col => {
    row[col.field] = "";
  });
  rows.value = rows.value.concat(row);
  emitChange();
}

function removeRow(index) {
  if (!rowPerm.value.delete) return;
  rows.value = rows.value.filter((item, i) => i !== index);
  emitChange();
}
<\/script>

<style scoped>
.detail-grid__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.detail-grid__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.detail-grid__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.detail-grid__perm {
  font-size: 12px;
  color: #909399;
}
.detail-grid__required {
  margin-right: 2px;
  color: #f56c6c;
}
.detail-grid__empty {
  padding: 16px;
  font-size: 12px;
  color: #a8abb2;
  text-align: center;
}
</style>
`;

const DETAIL_GRID_META = JSON.stringify(
  {
    platform: ["pc"],
    ownedTable: true,
    respondsTo: ["disabled", "readonly", "loading"],
    defaultSchema: {
      props: {
        title: "费用明细",
        columns: [
          { field: "item", label: "费用项目", width: 160 },
          { field: "amount", label: "金额", width: 120 },
          { field: "remark", label: "备注", width: "" }
        ],
        modelValue: [
          { id: "row_1", item: "差旅费", amount: "1200", remark: "" },
          { id: "row_2", item: "餐饮费", amount: "360", remark: "客户招待" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "明细标题", type: "input", defaultValue: "费用明细" },
      {
        name: "columns",
        label: "列定义",
        type: "column-config",
        defaultValue: [
          { field: "item", label: "费用项目", width: 160 },
          { field: "amount", label: "金额", width: 120 },
          { field: "remark", label: "备注", width: "" }
        ],
        tips: "列字段会同时用于 props.__columnPerms 的四档权限匹配"
      }
    ],
    eventConfigs: [
      {
        name: "update:modelValue",
        label: "值更新",
        description: "行数据变化（v-model）",
        params: [{ name: "rows", type: "array", description: "全部行数据" }]
      },
      {
        name: "change",
        label: "行变化",
        description: "行增删改后触发",
        params: [{ name: "rows", type: "array", description: "全部行数据" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "detail-grid",
  name: "明细表格容器",
  code: "detail-grid",
  description: "ownedTable 明细容器：columns 列定义 + props.__rowPerm / __columnPerms 行列权限。",
  meta: DETAIL_GRID_META,
  sourcePc: DETAIL_GRID_SOURCE,
  sourceMobile: ""
};

export default example;
