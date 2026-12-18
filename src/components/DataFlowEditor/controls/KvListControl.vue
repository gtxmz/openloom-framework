<template>
  <div class="df-kv-list">
    <div v-if="!rows.length" class="df-kv-list__empty">尚未配置，点击下方「添加」新增一项</div>
    <div v-for="(row, index) in rows" :key="index" class="df-kv-list__row">
      <el-input
        :model-value="row.key"
        placeholder="键"
        :disabled="disabled"
        class="df-kv-list__key"
        @update:model-value="value => updateRow(index, 'key', value)"
      />
      <el-input
        :model-value="row.value"
        :placeholder="valuePlaceholder"
        :disabled="disabled"
        class="df-kv-list__value"
        @update:model-value="value => updateRow(index, 'value', value)"
      />
      <el-tooltip content="删除该行" placement="top">
        <el-button text class="df-kv-list__remove" :disabled="disabled" @click="removeRow(index)">
          <Icon icon="ep:delete" width="14" height="14" />
        </el-button>
      </el-tooltip>
    </div>
    <div class="df-kv-list__actions">
      <el-button text type="primary" size="small" :disabled="disabled" @click="addRow">
        <Icon icon="ep:plus" width="14" height="14" />
        添加
      </el-button>
      <el-button text size="small" :disabled="disabled" @click="openEdit">JSON 编辑</el-button>
    </div>

    <el-dialog
      v-model="editVisible"
      :title="title"
      width="min(880px, 92vw)"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
    >
      <MonacoEditor
        :model-value="editText"
        language="json"
        :height="360"
        :disabled="disabled"
        @update:model-value="editText = $event"
      />
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" @click="applyEdit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import MonacoEditor from "@/components/MonacoEditor/index.vue";

/**
 * 键值对属性控件：图形化编辑 JSON 对象（如请求头），存储为 JSON 文本；
 * 支持切换到 JSON 编辑（弹窗内 Monaco），图形化与编辑模式可往返。
 */
defineOptions({ name: "KvListControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（JSON 对象文本或对象） */
    modelValue?: any;
    /** 只读 */
    disabled?: boolean;
    /** 编辑弹窗标题 */
    title?: string;
  }>(),
  {
    modelValue: "",
    disabled: false,
    title: "JSON 编辑"
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

interface Row {
  key: string;
  value: string;
}

const rows = ref<Row[]>([]);
const editVisible = ref(false);
const editText = ref("");
/** 值占位文案（模板内不能直接写 {{ }}，会被编译为插值） */
const valuePlaceholder = "值（支持 {{ 表达式 }}）";

/** 把字段值解析为键值行（非对象时返回空清单） */
const parseRows = (value: any): Row[] => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  return Object.entries(parsed as Record<string, any>).map(([key, val]) => ({
    key,
    value: val === null || val === undefined ? "" : typeof val === "string" ? val : JSON.stringify(val)
  }));
};

/** 键值行 → JSON 文本（空清单返回空串） */
const build = (): string => {
  const result: Record<string, string> = {};
  for (const row of rows.value) {
    const key = row.key.trim();
    if (key) result[key] = row.value;
  }
  return Object.keys(result).length ? JSON.stringify(result, null, 2) : "";
};

watch(
  () => props.modelValue,
  value => {
    const next = parseRows(value);
    if (JSON.stringify(next) === JSON.stringify(rows.value)) return;
    rows.value = next;
  },
  { immediate: true }
);

const commit = () => emit("update:modelValue", build());

const updateRow = (index: number, key: "key" | "value", value: string) => {
  rows.value[index][key] = value;
  commit();
};

const addRow = () => {
  rows.value.push({ key: "", value: "" });
};

const removeRow = (index: number) => {
  rows.value.splice(index, 1);
  commit();
};

const openEdit = () => {
  editText.value = build() || toSource();
  editVisible.value = true;
};

const toSource = (): string => {
  const value = props.modelValue;
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
};

const applyEdit = () => {
  let parsed: any;
  try {
    parsed = editText.value.trim() ? JSON.parse(editText.value) : {};
  } catch (error) {
    ElMessage.error(`JSON 解析失败：${(error as Error).message}`);
    return;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    ElMessage.error("请求头必须是 JSON 对象（键值对）");
    return;
  }
  rows.value = parseRows(parsed);
  commit();
  editVisible.value = false;
};
</script>

<style scoped lang="scss">
.df-kv-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-kv-list__empty {
  padding: 8px 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 6px;
}

.df-kv-list__row {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.df-kv-list__key {
  flex: 0 0 34%;
  min-width: 0;
}

.df-kv-list__value {
  flex: 1 1 auto;
  min-width: 0;
}

.df-kv-list__remove {
  flex: none;
  padding: 0 4px;
  color: var(--el-text-color-secondary);
}

.df-kv-list__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
