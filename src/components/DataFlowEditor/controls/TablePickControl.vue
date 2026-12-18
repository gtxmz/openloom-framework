<template>
  <div class="df-table-pick">
    <div class="df-table-pick__toolbar">
      <el-select
        v-model="namespaceKey"
        class="df-table-pick__ns"
        :disabled="disabled || loadingNamespaces"
        placeholder="命名空间"
        @change="onNamespaceChange"
      >
        <el-option v-for="item in namespaceOptions" :key="item.key" :label="item.label" :value="item.key" />
      </el-select>
      <el-input v-model="keyword" class="df-table-pick__search" placeholder="搜索表/视图" clearable :disabled="disabled">
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
    </div>

    <div class="df-table-pick__selected">
      <span class="df-table-pick__selected-label">当前选择</span>
      <el-tag v-if="selectedLabel" type="primary" size="small" closable :disable-transitions="true" @close="clear">
        {{ selectedLabel }}
      </el-tag>
      <span v-else class="df-table-pick__muted">未选择</span>
    </div>

    <div v-loading="loadingTables" class="df-table-pick__list">
      <div
        v-for="table in tables"
        :key="table.name"
        class="df-table-pick__row"
        :class="{ 'is-active': isSelected(table.name) }"
        @click="pick(table.name)"
      >
        <Icon :icon="table.tableType === 'VIEW' ? 'carbon:view' : 'carbon:table'" width="14" height="14" class="df-table-pick__icon" />
        <span class="df-table-pick__name" :title="table.name">{{ table.name }}</span>
        <span class="df-table-pick__comment" :title="table.comment || ''">{{ table.comment || "" }}</span>
      </div>
      <div v-if="!loadingTables && !tables.length" class="df-table-pick__empty">
        {{ loadError || "暂无表/视图" }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Icon } from "@iconify/vue/offline";
import { Search } from "@element-plus/icons-vue";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 选表控件：命名空间（目录+模式）→ 表/视图清单 → 点选一张表。
 * <p>表名 100% 来自 JDBC 元数据，用户只能点选不能手输；值形如 `{ catalog, schema, table }`，
 * 由后端按方言引用拼接（见 DbReadSqlBuilder）。</p>
 */
defineOptions({ name: "TablePickControl" });

const props = withDefaults(
  defineProps<{
    /** 当前选择 `{ catalog, schema, table }`，空=未选 */
    modelValue?: { catalog?: string | null; schema?: string | null; table: string } | null;
    /** 数据源名称（空=默认数据源） */
    dsRef?: string;
    /** 只读 */
    disabled?: boolean;
  }>(),
  { modelValue: null, dsRef: "", disabled: false }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: { catalog: string | null; schema: string | null; table: string } | null): void;
}>();

const namespaceKey = ref("");
const namespaces = ref<DataFlowNamespace[]>([]);
const loadingNamespaces = ref(false);
const keyword = ref("");
const tables = ref<DataFlowTableMeta[]>([]);
const loadingTables = ref(false);
const loadError = ref("");

const nsKey = (item: DataFlowNamespace) => `${item.catalog ?? ""}\u0001${item.schema ?? ""}`;

const namespaceOptions = computed(() => {
  const options = namespaces.value.map(item => ({ key: nsKey(item), label: item.label }));
  return [{ key: "", label: "默认命名空间" }, ...options];
});

const currentNamespace = computed(() => {
  const found = namespaces.value.find(item => nsKey(item) === namespaceKey.value);
  return found ? { catalog: found.catalog ?? "", schema: found.schema ?? "" } : { catalog: "", schema: "" };
});

const selectedLabel = computed(() => props.modelValue?.table ?? "");

const isSelected = (name: string) => props.modelValue?.table === name;

const loadNamespaces = async () => {
  loadingNamespaces.value = true;
  try {
    const res = await dataFlow().metaNamespaces(props.dsRef || undefined);
    namespaces.value = res.data || [];
    if (!namespaceKey.value && namespaces.value.length === 1) {
      namespaceKey.value = nsKey(namespaces.value[0]);
    }
  } catch {
    namespaces.value = [];
  } finally {
    loadingNamespaces.value = false;
  }
};

const loadTables = async () => {
  loadingTables.value = true;
  loadError.value = "";
  try {
    const ns = currentNamespace.value;
    const res = await dataFlow().metaTables({
      dsName: props.dsRef || undefined,
      catalog: ns.catalog || undefined,
      schema: ns.schema || undefined,
      keyword: keyword.value.trim() || undefined
    });
    tables.value = res.data || [];
  } catch (error: any) {
    tables.value = [];
    loadError.value = error?.msg || "表清单加载失败";
  } finally {
    loadingTables.value = false;
  }
};

let keywordTimer: ReturnType<typeof setTimeout> | null = null;
watch(
  () => keyword.value,
  () => {
    if (keywordTimer) clearTimeout(keywordTimer);
    keywordTimer = setTimeout(loadTables, 300);
  }
);

const onNamespaceChange = () => {
  loadTables();
};

const pick = (table: string) => {
  if (props.disabled) return;
  const ns = currentNamespace.value;
  emit("update:modelValue", { catalog: ns.catalog || null, schema: ns.schema || null, table });
};

const clear = () => {
  if (props.disabled) return;
  emit("update:modelValue", null);
};

onMounted(async () => {
  await loadNamespaces();
  const value = props.modelValue;
  if (value?.table) {
    const exact = namespaces.value.find(
      item => (item.catalog ?? "") === (value.catalog ?? "") && (item.schema ?? "") === (value.schema ?? "")
    );
    if (exact) {
      namespaceKey.value = nsKey(exact);
    }
  }
  loadTables();
});

watch(
  () => props.dsRef,
  () => {
    namespaceKey.value = "";
    tables.value = [];
    loadNamespaces();
    loadTables();
  }
);
</script>

<style scoped lang="scss">
.df-table-pick {
  width: 100%;
  min-width: 0;
}

.df-table-pick__toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.df-table-pick__ns {
  flex: none;
  width: 180px;
}

.df-table-pick__search {
  flex: 1;
  min-width: 0;
}

.df-table-pick__selected {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
  font-size: 12px;
}

.df-table-pick__selected-label {
  color: var(--el-text-color-secondary);
}

.df-table-pick__muted {
  color: var(--el-text-color-placeholder);
}

.df-table-pick__list {
  max-height: 220px;
  padding: 4px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-table-pick__row {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  font-size: 12px;
  cursor: pointer;
  border-radius: 4px;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-active {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9, #ecf5ff);
  }
}

.df-table-pick__icon {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-table-pick__name {
  flex: 0 1 auto;
  max-width: 60%;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-table-pick__comment {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-table-pick__empty {
  padding: 16px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
