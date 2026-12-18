<template>
  <div class="df-field-mapping">
    <div v-if="!rows.length" class="df-field-mapping__empty">尚未配置，按源字段→输出列名逐行添加；为空时按响应对象键序取列</div>
    <div v-for="(row, index) in rows" :key="index" class="df-field-mapping__row">
      <el-input
        :model-value="row.source"
        placeholder="源字段"
        :disabled="disabled"
        class="df-field-mapping__item"
        @update:model-value="value => updateRow(index, 'source', value)"
      />
      <Icon icon="carbon:arrow-right" width="14" height="14" class="df-field-mapping__arrow" />
      <el-input
        :model-value="row.target"
        placeholder="输出列名"
        :disabled="disabled"
        class="df-field-mapping__item"
        @update:model-value="value => updateRow(index, 'target', value)"
      />
      <div class="df-field-mapping__ops">
        <el-tooltip content="上移" placement="top">
          <el-button text class="df-field-mapping__op" :disabled="disabled || index === 0" @click="moveRow(index, -1)">
            <Icon icon="carbon:arrow-up" width="14" height="14" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="下移" placement="top">
          <el-button
            text
            class="df-field-mapping__op"
            :disabled="disabled || index === rows.length - 1"
            @click="moveRow(index, 1)"
          >
            <Icon icon="carbon:arrow-down" width="14" height="14" />
          </el-button>
        </el-tooltip>
        <el-tooltip content="删除该行" placement="top">
          <el-button text class="df-field-mapping__op" :disabled="disabled" @click="removeRow(index)">
            <Icon icon="ep:delete" width="14" height="14" />
          </el-button>
        </el-tooltip>
      </div>
    </div>
    <div class="df-field-mapping__actions">
      <el-button text type="primary" size="small" :disabled="disabled" @click="addRow">
        <Icon icon="ep:plus" width="14" height="14" />
        添加映射
      </el-button>
      <el-button text size="small" :disabled="disabled" @click="openEdit">JSON 编辑</el-button>
    </div>

    <el-dialog
      v-model="editVisible"
      title="编辑字段映射 JSON"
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
 * 字段映射属性控件：源字段→输出列名的行编辑，行序即输出列序；
 * 存储为 [{source,target}] JSON 文本，支持切换 JSON 编辑。
 */
defineOptions({ name: "FieldMappingControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（[{source,target}] 文本或数组） */
    modelValue?: any;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

interface Row {
  source: string;
  target: string;
}

const rows = ref<Row[]>([]);
const editVisible = ref(false);
const editText = ref("");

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
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(item => item && typeof item === "object")
    .map(item => ({ source: item.source ? String(item.source) : "", target: item.target ? String(item.target) : "" }));
};

/** 行 → JSON 文本（两列都为空的行忽略） */
const build = (): string => {
  const result = rows.value
    .filter(row => row.source.trim() || row.target.trim())
    .map(row => ({ source: row.source.trim(), target: row.target.trim() }));
  return result.length ? JSON.stringify(result, null, 2) : "";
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

const updateRow = (index: number, key: "source" | "target", value: string) => {
  rows.value[index][key] = value;
  commit();
};

const addRow = () => {
  rows.value.push({ source: "", target: "" });
};

const removeRow = (index: number) => {
  rows.value.splice(index, 1);
  commit();
};

const moveRow = (index: number, offset: number) => {
  const target = index + offset;
  if (target < 0 || target >= rows.value.length) return;
  const [row] = rows.value.splice(index, 1);
  rows.value.splice(target, 0, row);
  commit();
};

const openEdit = () => {
  editText.value = build() || (props.modelValue ? String(props.modelValue) : "");
  editVisible.value = true;
};

const applyEdit = () => {
  let parsed: any;
  try {
    parsed = editText.value.trim() ? JSON.parse(editText.value) : [];
  } catch (error) {
    ElMessage.error(`JSON 解析失败：${(error as Error).message}`);
    return;
  }
  if (!Array.isArray(parsed)) {
    ElMessage.error("字段映射必须是数组（[{source,target}]）");
    return;
  }
  rows.value = parseRows(parsed);
  commit();
  editVisible.value = false;
};
</script>

<style scoped lang="scss">
.df-field-mapping {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-field-mapping__empty {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 6px;
}

.df-field-mapping__row {
  display: flex;
  gap: 4px;
  align-items: center;
  min-width: 0;
}

.df-field-mapping__item {
  flex: 1 1 0;
  min-width: 0;
}

.df-field-mapping__arrow {
  flex: none;
  color: var(--el-text-color-secondary);
}

.df-field-mapping__ops {
  display: flex;
  flex: none;
  align-items: center;
}

.df-field-mapping__op {
  padding: 0 2px;
  color: var(--el-text-color-secondary);
}

.df-field-mapping__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
