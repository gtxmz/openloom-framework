<template>
  <div class="df-set-var">
    <div v-if="!rows.length" class="df-set-var__empty">
      尚未配置：逐个添加变量名与取值方式；「整行 / 全部行」可把上游数据整体写入变量
    </div>
    <div v-for="(row, index) in rows" :key="index" class="df-set-var__row">
      <div class="df-set-var__head">
        <el-input
          :model-value="row.name"
          placeholder="变量名"
          :disabled="disabled"
          class="df-set-var__name"
          @update:model-value="value => updateRow(index, 'name', value)"
        />
        <el-select
          :model-value="row.mode"
          :disabled="disabled"
          class="df-set-var__mode"
          @update:model-value="value => updateRow(index, 'mode', value)"
        >
          <el-option v-for="option in MODE_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>
        <el-tooltip content="删除该变量" placement="top">
          <el-button text class="df-set-var__op" :disabled="disabled" @click="removeRow(index)">
            <Icon icon="ep:delete" width="14" height="14" />
          </el-button>
        </el-tooltip>
      </div>

      <div class="df-set-var__body">
        <el-input
          v-if="row.mode === 'FIXED'"
          :model-value="row.value"
          placeholder="固定值（字符串）"
          :disabled="disabled"
          @update:model-value="value => updateRow(index, 'value', value)"
        />

        <el-input
          v-else-if="row.mode === 'EXPR'"
          :model-value="row.expr"
          placeholder="表达式，如 amount * 2（可用上游首行列名与上下文变量）"
          :disabled="disabled"
          @update:model-value="value => updateRow(index, 'expr', value)"
        />

        <el-select
          v-else-if="row.mode === 'REF'"
          :model-value="row.expr || undefined"
          placeholder="选择或输入已有变量名"
          :disabled="disabled"
          filterable
          allow-create
          default-first-option
          clearable
          class="df-set-var__full"
          @update:model-value="value => updateRow(index, 'expr', value ?? '')"
        >
          <el-option-group v-for="group in varGroups" :key="group.label" :label="group.label">
            <el-option v-for="item in group.items" :key="item.name" :label="item.name" :value="item.name" />
          </el-option-group>
        </el-select>

        <template v-else-if="row.mode === 'AGG'">
          <el-select
            :model-value="row.agg"
            :disabled="disabled"
            class="df-set-var__agg"
            @update:model-value="value => updateRow(index, 'agg', value)"
          >
            <el-option v-for="option in AGG_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-select
            :model-value="row.column || undefined"
            placeholder="聚合列"
            :disabled="disabled"
            filterable
            allow-create
            default-first-option
            clearable
            class="df-set-var__grow"
            @update:model-value="value => updateRow(index, 'column', value ?? '')"
          >
            <el-option v-for="name in columnOptions" :key="name" :label="name" :value="name" />
          </el-select>
        </template>

        <template v-else-if="row.mode === 'ROW'">
          <el-select
            :model-value="row.rowSelect"
            :disabled="disabled"
            class="df-set-var__agg"
            @update:model-value="value => updateRow(index, 'rowSelect', value)"
          >
            <el-option v-for="option in ROW_SELECT_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
          </el-select>
          <el-input-number
            v-if="row.rowSelect === 'INDEX'"
            :model-value="row.rowIndex ?? undefined"
            :controls="false"
            :min="1"
            placeholder="第 N 行"
            :disabled="disabled"
            class="df-set-var__agg"
            @update:model-value="value => updateRow(index, 'rowIndex', value ?? undefined)"
          />
          <el-select
            :model-value="row.columns"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="列（空=整行 Map）"
            :disabled="disabled"
            class="df-set-var__full"
            @update:model-value="value => updateRow(index, 'columns', value)"
          >
            <el-option v-for="name in columnOptions" :key="name" :label="name" :value="name" />
          </el-select>
        </template>

        <template v-else-if="row.mode === 'ROWS'">
          <el-select
            :model-value="row.columns"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="列（空=全部列）"
            :disabled="disabled"
            class="df-set-var__full"
            @update:model-value="value => updateRow(index, 'columns', value)"
          >
            <el-option v-for="name in columnOptions" :key="name" :label="name" :value="name" />
          </el-select>
          <el-input-number
            :model-value="row.maxRows ?? undefined"
            :controls="false"
            :min="1"
            placeholder="最大行数（空=平台上限）"
            :disabled="disabled"
            class="df-set-var__full"
            @update:model-value="value => updateRow(index, 'maxRows', value ?? undefined)"
          />
        </template>
      </div>
    </div>

    <div class="df-set-var__actions">
      <el-button text type="primary" size="small" :disabled="disabled" @click="addRow">
        <Icon icon="ep:plus" width="14" height="14" />
        添加变量
      </el-button>
      <el-button text size="small" :disabled="disabled" @click="openJsonEditor">JSON 编辑</el-button>
    </div>

    <!-- 高级入口：对象数组树形编辑（与其它图形化控件共用 JsonPropEditor，空数组打开即可增删项） -->
    <JsonPropEditor
      v-model:visible="jsonDialogVisible"
      title="赋值项（JSON）"
      tips="数组每项为一个变量：name 变量名、mode 取值方式（FIXED/EXPR/REF/AGG/ROW/ROWS），其余字段随方式填写"
      :initial-value="jsonDraft"
      @confirm="onJsonConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import JsonPropEditor from "@/components/designer/panels/JsonPropEditor.vue";
import type { ContextVarItem } from "../utils/contextVars";

/**
 * 设置变量赋值项控件：逐项配置「变量名 + 取值方式」。
 * FIXED 固定值、EXPR 表达式、REF 引用变量、AGG 聚合、ROW 整行（首/末/第 N 行）、ROWS 全部行；
 * 列候选取试运行样例并允许手工输入，JSON 入口复用设计器 JsonPropEditor 做树形编辑。
 */
defineOptions({ name: "SetVarAssignmentsControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（赋值项数组或 JSON 文本） */
    modelValue?: any;
    /** 列候选：上游输出列优先，回退试运行结果中出现的列名 */
    sampleColumns?: string[];
    /** 上下文变量清单（REF 方式的候选） */
    contextVars?: ContextVarItem[];
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    sampleColumns: () => [],
    contextVars: () => [],
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

interface Assignment {
  name: string;
  mode: string;
  value: string;
  expr: string;
  agg: string;
  column: string;
  rowSelect: string;
  rowIndex?: number;
  columns: string[];
  maxRows?: number;
}

const MODE_OPTIONS = [
  { value: "FIXED", label: "固定值" },
  { value: "EXPR", label: "表达式" },
  { value: "REF", label: "引用变量" },
  { value: "AGG", label: "聚合" },
  { value: "ROW", label: "整行" },
  { value: "ROWS", label: "全部行" }
];

const AGG_OPTIONS = [
  { value: "SUM", label: "求和" },
  { value: "COUNT", label: "计数" },
  { value: "MAX", label: "最大值" },
  { value: "MIN", label: "最小值" },
  { value: "FIRST", label: "首行值" }
];

const ROW_SELECT_OPTIONS = [
  { value: "FIRST", label: "首行" },
  { value: "LAST", label: "末行" },
  { value: "INDEX", label: "第 N 行" }
];

const rows = ref<Assignment[]>([]);
const jsonDialogVisible = ref(false);
const jsonDraft = ref("");

const columnOptions = computed(() => Array.from(new Set(props.sampleColumns.filter(Boolean))));

/** REF 候选：按来源分组（只取可作顶层变量的项） */
const varGroups = computed(() => {
  const groups = new Map<string, ContextVarItem[]>();
  for (const item of props.contextVars) {
    if (!item.selectable || !item.name) continue;
    const items = groups.get(item.sourceLabel) ?? [];
    items.push(item);
    groups.set(item.sourceLabel, items);
  }
  return Array.from(groups, ([label, items]) => ({ label, items }));
});

/** 值归一：兼容 JSON 文本与数组，逐项补默认值 */
const parseRows = (value: any): Assignment[] => {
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
  return parsed.filter(item => item && typeof item === "object").map(normalizeRow);
};

const normalizeRow = (item: Record<string, any>): Assignment => {
  const mode = String(item.mode ?? "FIXED").trim().toUpperCase();
  return {
    name: item.name ? String(item.name) : "",
    mode: MODE_OPTIONS.some(option => option.value === mode) ? mode : "FIXED",
    value: item.value === undefined || item.value === null ? "" : String(item.value),
    expr: item.expr === undefined || item.expr === null ? "" : String(item.expr),
    agg: item.agg ? String(item.agg).toUpperCase() : "SUM",
    column: item.column ? String(item.column) : "",
    rowSelect: item.rowSelect ? String(item.rowSelect).toUpperCase() : "FIRST",
    rowIndex: typeof item.rowIndex === "number" ? item.rowIndex : undefined,
    columns: Array.isArray(item.columns) ? item.columns.filter(Boolean).map(String) : [],
    maxRows: typeof item.maxRows === "number" ? item.maxRows : undefined
  };
};

/** 行 → JSON 文本：按取值方式只保留相关字段，便于高级编辑与后端解析 */
const build = (): string => {
  const result = rows.value.map(row => {
    const base: Record<string, any> = { name: row.name.trim(), mode: row.mode };
    switch (row.mode) {
      case "EXPR":
      case "REF":
        base.expr = row.expr.trim();
        break;
      case "AGG":
        base.agg = row.agg || "SUM";
        base.column = row.column.trim();
        break;
      case "ROW":
        base.rowSelect = row.rowSelect || "FIRST";
        if (base.rowSelect === "INDEX") base.rowIndex = row.rowIndex ?? 1;
        if (row.columns.length) base.columns = [...row.columns];
        break;
      case "ROWS":
        if (row.columns.length) base.columns = [...row.columns];
        if (row.maxRows) base.maxRows = row.maxRows;
        break;
      default:
        base.value = row.value;
    }
    return base;
  });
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

const updateRow = (index: number, key: keyof Assignment, value: any) => {
  (rows.value[index] as Record<string, any>)[key] = value;
  commit();
};

const addRow = () => {
  rows.value.push(normalizeRow({}));
};

const removeRow = (index: number) => {
  rows.value.splice(index, 1);
  commit();
};

const openJsonEditor = () => {
  jsonDraft.value = build() || "[]";
  jsonDialogVisible.value = true;
};

const onJsonConfirm = (text: string) => {
  if (!text.trim()) {
    rows.value = [];
    commit();
    return;
  }
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    ElMessage.error("JSON 解析失败，请检查后重试");
    return;
  }
  if (!Array.isArray(parsed)) {
    ElMessage.error("赋值项必须是数组");
    return;
  }
  rows.value = parseRows(parsed);
  commit();
};
</script>

<style scoped lang="scss">
.df-set-var {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-set-var__empty {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 6px;
}

.df-set-var__row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-set-var__head {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.df-set-var__name {
  flex: 1 1 0;
  min-width: 0;
}

.df-set-var__mode {
  flex: none;
  width: 96px;
}

.df-set-var__op {
  flex: none;
  padding: 0 2px;
  color: var(--el-text-color-secondary);
}

.df-set-var__body {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.df-set-var__full {
  flex: 1 1 100%;
  width: 100%;
  min-width: 0;
}

.df-set-var__grow {
  flex: 1 1 0;
  min-width: 0;
}

.df-set-var__agg {
  flex: none;
  width: 96px;
}

.df-set-var__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
