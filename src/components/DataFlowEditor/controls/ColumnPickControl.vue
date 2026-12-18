<template>
  <div class="df-column-pick">
    <div class="df-column-pick__toolbar">
      <span class="df-column-pick__title" :title="tableName">{{ tableName || "未选择表" }}</span>
      <el-input v-model="keyword" class="df-column-pick__search" placeholder="搜索列" clearable size="small" :disabled="disabled" />
      <el-button text size="small" :disabled="disabled" @click="loadColumns">刷新</el-button>
    </div>
    <div class="df-column-pick__hint">不勾选表示返回全部列；勾选后仅返回所选列（按物理列序）</div>
    <div v-loading="loading" class="df-column-pick__list">
      <div class="df-column-pick__row df-column-pick__row--all" @click="toggleAll(!allChecked)">
        <el-checkbox
          :model-value="allChecked"
          :indeterminate="someChecked"
          :disabled="disabled || !filteredColumns.length"
          @click.stop
          @update:model-value="toggleAll"
        />
        <span class="df-column-pick__name">全选</span>
        <span class="df-column-pick__muted">{{ selected.length }} / {{ columns.length }}</span>
      </div>
      <div
        v-for="column in filteredColumns"
        :key="column.name"
        class="df-column-pick__row"
        :class="{ 'is-active': selected.includes(column.name) }"
        @click="toggle(column.name)"
      >
        <el-checkbox
          :model-value="selected.includes(column.name)"
          :disabled="disabled"
          @click.stop
          @update:model-value="toggle(column.name)"
        />
        <span class="df-column-pick__name" :title="column.name">{{ column.name }}</span>
        <span class="df-column-pick__type" :title="typeLabel(column)">{{ typeLabel(column) }}</span>
        <span class="df-column-pick__comment" :title="column.remarks || ''">{{ column.remarks || "" }}</span>
      </div>
      <div v-if="!loading && !filteredColumns.length" class="df-column-pick__empty">
        {{ loadError || (tableName ? "暂无可选列" : "请先在上方选择表") }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 列勾选控件：按已选表加载真实列清单，复选后输出列名数组（空数组=全部列）。
 * <p>列名 100% 来自 JDBC 元数据，用户只能勾选不能手输；顺序按物理列序输出。</p>
 */
defineOptions({ name: "ColumnPickControl" });

const props = withDefaults(
  defineProps<{
    /** 已选列名（空=全部列） */
    modelValue?: string[] | null;
    /** 数据源名称（空=默认数据源） */
    dsRef?: string;
    /** 已选表 `{ catalog, schema, table }` */
    tableRef?: { catalog?: string | null; schema?: string | null; table?: string } | null;
    /** 只读 */
    disabled?: boolean;
  }>(),
  { modelValue: () => [], dsRef: "", tableRef: null, disabled: false }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void;
}>();

const columns = ref<DataFlowColumnMeta[]>([]);
const loading = ref(false);
const loadError = ref("");
const keyword = ref("");

const selected = computed(() => props.modelValue ?? []);

const tableName = computed(() => props.tableRef?.table ?? "");

const filteredColumns = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  if (!text) return columns.value;
  return columns.value.filter(
    column => column.name.toLowerCase().includes(text) || (column.remarks || "").toLowerCase().includes(text)
  );
});

const allChecked = computed(
  () => filteredColumns.value.length > 0 && filteredColumns.value.every(column => selected.value.includes(column.name))
);

const someChecked = computed(
  () => !allChecked.value && filteredColumns.value.some(column => selected.value.includes(column.name))
);

const typeLabel = (column: DataFlowColumnMeta): string => {
  const type = column.typeName || "";
  if (column.size && /char|binary/i.test(type)) return `${type}(${column.size})`;
  if (column.size && /decimal|numeric/i.test(type)) return `${type}(${column.size},${column.scale ?? 0})`;
  return type;
};

const loadColumns = async () => {
  const table = props.tableRef?.table;
  if (!table) {
    columns.value = [];
    return;
  }
  loading.value = true;
  loadError.value = "";
  try {
    const res = await dataFlow().metaColumns({
      dsName: props.dsRef || undefined,
      catalog: props.tableRef?.catalog || undefined,
      schema: props.tableRef?.schema || undefined,
      table
    });
    columns.value = res.data || [];
  } catch (error: any) {
    columns.value = [];
    loadError.value = error?.msg || "列清单加载失败";
  } finally {
    loading.value = false;
  }
};

/** 按物理列序输出，忽略已不存在的列名 */
const emitSelected = (next: string[]) => {
  const ordered = columns.value.map(column => column.name).filter(name => next.includes(name));
  emit("update:modelValue", ordered);
};

const toggle = (name: string) => {
  if (props.disabled) return;
  const next = selected.value.includes(name) ? selected.value.filter(item => item !== name) : [...selected.value, name];
  emitSelected(next);
};

const toggleAll = (checked: boolean | string | number) => {
  if (props.disabled) return;
  const visible = filteredColumns.value.map(column => column.name);
  const next = checked
    ? Array.from(new Set([...selected.value, ...visible]))
    : selected.value.filter(name => !visible.includes(name));
  emitSelected(next);
};

watch(() => [props.tableRef?.table, props.tableRef?.catalog, props.tableRef?.schema], loadColumns, { immediate: true });
watch(
  () => props.dsRef,
  () => loadColumns()
);
</script>

<style scoped lang="scss">
.df-column-pick {
  width: 100%;
  min-width: 0;
}

.df-column-pick__toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 4px;
}

.df-column-pick__title {
  flex: 0 1 auto;
  max-width: 50%;
  overflow: hidden;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-column-pick__search {
  flex: 1;
  min-width: 0;
}

.df-column-pick__hint {
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-column-pick__list {
  max-height: 240px;
  padding: 4px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-column-pick__row {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 4px 8px;
  font-size: 12px;
  cursor: pointer;
  border-radius: 4px;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-active {
    background: var(--el-color-primary-light-9, #ecf5ff);
  }
}

.df-column-pick__row--all {
  color: var(--el-text-color-secondary);
  border-bottom: 1px dashed var(--el-border-color-lighter, #ebeef5);
  border-radius: 0;
}

.df-column-pick__name {
  flex: 0 1 auto;
  max-width: 45%;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-column-pick__type {
  flex: none;
  padding: 0 6px;
  font-family: Consolas, Monaco, monospace;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 3px;
}

.df-column-pick__comment {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-column-pick__muted {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-column-pick__empty {
  padding: 16px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
