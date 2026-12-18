<template>
  <div class="df-record-list">
    <div v-if="locked" class="df-record-list__locked">
      <Icon icon="ep:warning" width="14" height="14" class="df-record-list__locked-icon" />
      <span class="df-record-list__locked-text">当前值不是合法的 JSON 对象数组，图形化编辑已锁定，避免覆盖原内容</span>
      <el-button text type="primary" size="small" :disabled="disabled" @click="openEditor">用 JSON 编辑器修正</el-button>
    </div>

    <template v-else>
      <div v-if="!rows.length" class="df-record-list__empty">{{ emptyText }}</div>
      <div v-for="(row, index) in rows" :key="index" class="df-record-list__card">
        <div class="df-record-list__head">
          <span class="df-record-list__index">{{ index + 1 }}</span>
          <span class="df-record-list__title">{{ rowTitle(row, index) }}</span>
          <div class="df-record-list__ops">
            <el-tooltip content="上移" placement="top">
              <el-button text class="df-record-list__op" :disabled="disabled || index === 0" @click="moveRow(index, -1)">
                <Icon icon="carbon:arrow-up" width="14" height="14" />
              </el-button>
            </el-tooltip>
            <el-tooltip content="下移" placement="top">
              <el-button
                text
                class="df-record-list__op"
                :disabled="disabled || index === rows.length - 1"
                @click="moveRow(index, 1)"
              >
                <Icon icon="carbon:arrow-down" width="14" height="14" />
              </el-button>
            </el-tooltip>
            <el-tooltip content="删除该行" placement="top">
              <el-button text class="df-record-list__op" :disabled="disabled" @click="removeRow(index)">
                <Icon icon="ep:delete" width="14" height="14" />
              </el-button>
            </el-tooltip>
          </div>
        </div>
        <div class="df-record-list__fields">
          <div v-for="field in visibleFieldsOf(row)" :key="field.name" class="df-record-list__field">
            <span class="df-record-list__label">
              <span :class="{ 'df-record-list__required': field.required }">{{ field.label }}</span>
            </span>
            <el-select
              v-if="field.type === 'string' && field.columnSource"
              :model-value="toText(row[field.name]) || undefined"
              :placeholder="field.placeholder || '选择或输入列名'"
              :disabled="disabled"
              filterable
              allow-create
              default-first-option
              clearable
              class="df-record-list__control"
              popper-class="df-column-select-popper"
              :filter-method="query => filterCandidates(query, index, field)"
              @update:model-value="value => setFieldValue(index, field.name, value)"
            >
              <el-option
                v-for="item in filteredCandidates(field, index)"
                :key="item.name"
                :label="item.name"
                :value="item.name"
              >
                <div class="df-column-option__main">
                  <span class="df-column-option__name">{{ item.name }}</span>
                  <span v-if="columnTypeLabel(item)" class="df-column-option__type">{{ columnTypeLabel(item) }}</span>
                  <span v-if="item.primaryKey" class="df-column-option__tag">PK</span>
                  <span v-if="item.nullable === false" class="df-column-option__tag">NOT NULL</span>
                </div>
                <div v-if="item.remarks" class="df-column-option__comment">{{ item.remarks }}</div>
              </el-option>
            </el-select>
            <el-select
              v-else-if="field.type === 'select'"
              :model-value="selectValueOf(row, field)"
              :placeholder="field.placeholder || '请选择'"
              :disabled="disabled"
              clearable
              class="df-record-list__control"
              @update:model-value="value => setFieldValue(index, field.name, value)"
            >
              <el-option
                v-for="option in field.options ?? []"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
            <el-switch
              v-else-if="field.type === 'boolean'"
              :model-value="toBoolean(row[field.name])"
              :disabled="disabled"
              @update:model-value="value => setFieldValue(index, field.name, value)"
            />
            <el-input-number
              v-else-if="field.type === 'number'"
              :model-value="toNumber(row[field.name])"
              :controls="false"
              :placeholder="field.placeholder"
              :disabled="disabled"
              class="df-record-list__control"
              @update:model-value="value => setFieldValue(index, field.name, value)"
            />
            <el-input
              v-else
              :model-value="toText(row[field.name])"
              :placeholder="field.placeholder"
              :disabled="disabled"
              class="df-record-list__control"
              @update:model-value="value => setFieldValue(index, field.name, value)"
            />
          </div>
        </div>
      </div>
    </template>

    <div class="df-record-list__actions">
      <el-button text type="primary" size="small" :disabled="disabled || locked" @click="addRow">
        <Icon icon="ep:plus" width="14" height="14" />
        添加一行
      </el-button>
      <el-button text size="small" :disabled="disabled" @click="openEditor">JSON 编辑</el-button>
    </div>

    <JsonPropEditor
      v-model:visible="editVisible"
      :title="title || '编辑 JSON'"
      :tips="tips"
      :initial-value="editValue"
      @confirm="applyEdit"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import JsonPropEditor from "@/components/designer/panels/JsonPropEditor.vue";
import { isPropertyVisible } from "../types/propertyVisible";
import { selectValueOf } from "../utils/recordListValue";
import { columnTypeLabel } from "../utils/columnSource";
import type { DfPropertyField } from "../types/meta";

/**
 * 通用行编辑控件（record-list）：按后端声明的行内子字段（itemFields）渲染行卡片，
 * 每行按子字段 type 复用属性面板同款控件（文本/数字/开关/下拉/列候选），支持上移/下移/删除与 JSON 编辑兜底。
 * 值以 JSON 文本数组存储（与旧 JSON 编辑完全兼容），行对象保留未声明的额外键；
 * 全部已声明非布尔字段为空的行视为空行丢弃；当前值非法时锁定图形化编辑，避免覆盖原内容。
 */
defineOptions({ name: "RecordListControl" });

type Row = Record<string, any>;

const props = withDefaults(
  defineProps<{
    /** 字段值（JSON 文本或数组） */
    modelValue?: any;
    /** 行内子字段声明（name 即行对象键名，顺序即展示顺序） */
    fields?: DfPropertyField[];
    /** 列候选解析（子字段 columnSource 的候选项，含元数据） */
    candidatesOf?: (field: DfPropertyField) => DataFlowColumnMeta[];
    /** 行卡片无内容时的提示 */
    emptyText?: string;
    /** JSON 编辑弹窗标题 */
    title?: string;
    /** JSON 编辑弹窗说明 */
    tips?: string;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    fields: () => [],
    candidatesOf: () => [],
    emptyText: "尚未配置，点击下方「添加一行」开始",
    title: "",
    tips: "",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const rows = ref<Row[]>([]);
/** 当前值非法 JSON/非对象数组：锁定图形化编辑，JSON 编辑修正前不写回 */
const locked = ref(false);
const editVisible = ref(false);
const editValue = ref<any>([]);

/** 已知子字段索引（用于空行判断与标题提取） */
const fieldByName = new Map<string, DfPropertyField>();

const isBlank = (value: any): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
};

/** 解析值为行数组；非法文本/非对象数组返回 null（与空数组区分） */
const parseRows = (value: any): Row[] | null => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (parsed === undefined || parsed === null) return [];
  if (!Array.isArray(parsed)) return null;
  if (!parsed.every(item => item && typeof item === "object" && !Array.isArray(item))) return null;
  return parsed.map(item => ({ ...(item as Row) }));
};

/** 行是否为空行（已声明的非布尔字段全空且无其它有值的键） */
const isBlankRow = (row: Row): boolean => {
  const known = new Set(props.fields.map(field => field.name));
  for (const [key, value] of Object.entries(row)) {
    if (!known.has(key)) {
      if (!isBlank(value)) return false;
      continue;
    }
    // 布尔开关键不构成内容（false 是默认态，空行不应因它被保留）
    if (fieldByName.get(key)?.type === "boolean") continue;
    if (!isBlank(value)) return false;
  }
  return true;
};

/** 行 → JSON 文本（空行丢弃） */
const build = (): string => {
  const result = rows.value.filter(row => !isBlankRow(row));
  return result.length ? JSON.stringify(result, null, 2) : "";
};

const commit = () => {
  if (locked.value) return;
  emit("update:modelValue", build());
};

watch(
  () => props.fields,
  fields => {
    fieldByName.clear();
    for (const field of fields) {
      fieldByName.set(field.name, field);
    }
  },
  { immediate: true }
);

watch(
  () => props.modelValue,
  value => {
    const next = parseRows(value);
    if (next === null) {
      locked.value = true;
      rows.value = [];
      return;
    }
    locked.value = false;
    if (JSON.stringify(next) === JSON.stringify(rows.value)) return;
    rows.value = next;
  },
  { immediate: true }
);

/** 行内子字段按 visibleWhen（以行对象为上下文）决定是否展示 */
const visibleFieldsOf = (row: Row): DfPropertyField[] => {
  const defaults: Record<string, any> = {};
  for (const field of props.fields) {
    defaults[field.name] = field.defaultValue;
  }
  return props.fields.filter(field => isPropertyVisible(field.visibleWhen, row, defaults));
};

/** 行内列下拉查询词（按 行号+字段名 记录，行间互不影响；支持列名与注释模糊匹配） */
const candidateQuery = ref<Record<string, string>>({});

/** 行内列下拉候选（过滤后） */
const filteredCandidates = (field: DfPropertyField, index: number): DataFlowColumnMeta[] => {
  const items = props.candidatesOf(field);
  const query = (candidateQuery.value[`${index}|${field.name}`] ?? "").trim().toLowerCase();
  if (!query) return items;
  return items.filter(
    item => item.name.toLowerCase().includes(query) || (item.remarks ?? "").toLowerCase().includes(query)
  );
};

/** 行内列下拉过滤回调（el-select filter-method） */
const filterCandidates = (query: string, index: number, field: DfPropertyField) => {
  candidateQuery.value = { ...candidateQuery.value, [`${index}|${field.name}`]: query };
};

/** 行标题：取首个有值的文本类字段，缺省为序号 */
const rowTitle = (row: Row, index: number): string => {
  for (const field of props.fields) {
    if (field.type !== "string" && field.type !== "select") continue;
    const value = toText(row[field.name]);
    if (value) return value;
  }
  return `第 ${index + 1} 行`;
};

const addRow = () => {
  const row: Row = {};
  for (const field of props.fields) {
    if (field.defaultValue !== undefined && field.defaultValue !== null) {
      row[field.name] = field.defaultValue;
    }
  }
  rows.value.push(row);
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

const setFieldValue = (index: number, name: string, value: any) => {
  rows.value[index][name] = value;
  commit();
};

const openEditor = () => {
  editValue.value = parseRows(props.modelValue) ?? props.modelValue ?? [];
  editVisible.value = true;
};

const applyEdit = (text: string) => {
  if (!text.trim()) {
    locked.value = false;
    rows.value = [];
    emit("update:modelValue", "");
    return;
  }
  const next = parseRows(text);
  if (next === null) {
    ElMessage.error("必须是 JSON 对象数组，例如 [{\"column\":\"amount\"}]");
    return;
  }
  locked.value = false;
  rows.value = next;
  emit("update:modelValue", build());
};

const toText = (value: any): string => (value === undefined || value === null ? "" : String(value));

const toBoolean = (value: any): boolean => value === true || value === "true";

const toNumber = (value: any): number | undefined => {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
};
</script>

<style scoped lang="scss">
.df-record-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-record-list__empty,
.df-record-list__locked {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 6px;
}

.df-record-list__locked {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  align-items: center;
  color: var(--el-color-warning);
  border-color: var(--el-color-warning-light-5, #f3d19e);
  background: var(--el-color-warning-light-9, #fdf6ec);
}

.df-record-list__locked-icon {
  flex: none;
}

.df-record-list__locked-text {
  flex: 1 1 160px;
  min-width: 0;
}

.df-record-list__card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 10px 10px;
  background: var(--el-fill-color-blank, #fff);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-record-list__head {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.df-record-list__index {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  font-size: 11px;
  font-weight: 600;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-radius: 50%;
}

.df-record-list__title {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-record-list__ops {
  display: flex;
  flex: none;
  align-items: center;
}

.df-record-list__op {
  padding: 0 2px;
  color: var(--el-text-color-secondary);
}

.df-record-list__fields {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
  min-width: 0;
}

.df-record-list__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.df-record-list__label {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
}

.df-record-list__required::after {
  margin-left: 2px;
  color: var(--el-color-danger);
  content: "*";
}

.df-record-list__control {
  width: 100%;
}

.df-record-list__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
