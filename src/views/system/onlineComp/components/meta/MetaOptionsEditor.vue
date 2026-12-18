<template>
  <div class="meta-options-editor">
    <div v-if="isFunctionOptions" class="options-tip">
      当前 options 为函数形态（按组件属性动态生成），无法用可视化表格编辑；如需面板编辑请改为静态数组（或切换到高级 JSON）。
    </div>
    <template v-else>
      <div class="options-head">
        <span>显示文本</span>
        <span>选项值</span>
        <span>适用平台</span>
        <span class="options-head__center">禁用</span>
        <span />
      </div>
      <div v-for="(row, index) in rows" :key="index" class="option-row">
        <el-input v-model="row.label" placeholder="显示文本" size="small" />
        <el-input v-model="row.valueText" placeholder="值（数字/布尔按 JSON 解析）" size="small" />
        <el-select v-model="row.platform" multiple placeholder="双端" size="small" collapse-tags>
          <el-option label="PC" value="pc" />
          <el-option label="移动" value="mobile" />
        </el-select>
        <div class="option-row__center">
          <el-switch v-model="row.disabled" size="small" />
        </div>
        <div class="option-row__actions">
          <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">
            <Icon icon="ep:top" width="14" />
          </el-button>
          <el-button link size="small" :disabled="index === rows.length - 1" @click="move(index, 1)">
            <Icon icon="ep:bottom" width="14" />
          </el-button>
          <el-button link size="small" @click="copy(index)">
            <Icon icon="ep:copy-document" width="14" />
          </el-button>
          <el-button link size="small" type="danger" @click="remove(index)">
            <Icon icon="ep:delete" width="14" />
          </el-button>
        </div>
      </div>
      <el-button size="small" plain @click="add">+ 添加选项</el-button>
      <div class="options-hint">选项的 platform 留空表示双端通用；disabled 用于多选组禁用单个选项。</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import { cloneListItem, moveListItem, removeListItem } from "./metaModel";

defineOptions({ name: "MetaOptionsEditor" });

interface OptionRow {
  label: string;
  valueText: string;
  platform: Array<"pc" | "mobile">;
  disabled: boolean;
}

const props = defineProps<{ modelValue?: unknown }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const isFunctionOptions = ref(false);
const rows = ref<OptionRow[]>([]);
let syncing = false;

/** 任意值 → 文本（字符串原样，其余按 JSON 文本） */
function valueToText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "";
  return JSON.stringify(value);
}

/** 文本 → 值：能按 JSON 解析就用解析结果（数字/布尔/对象），否则保持字符串 */
function textToValue(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  const asNumber = Number(trimmed);
  if (!Number.isNaN(asNumber)) return asNumber;
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

function toRow(item: any): OptionRow {
  return {
    label: String(item?.label ?? ""),
    valueText: valueToText(item?.value),
    platform: Array.isArray(item?.platform) ? item.platform : [],
    disabled: item?.disabled === true
  };
}

function toOption(row: OptionRow) {
  const option: Record<string, unknown> = { label: row.label, value: textToValue(row.valueText) };
  if (row.platform.length) option.platform = row.platform;
  if (row.disabled) option.disabled = true;
  return option;
}

watch(
  () => props.modelValue,
  value => {
    isFunctionOptions.value = typeof value === "function";
    if (isFunctionOptions.value) {
      rows.value = [];
      return;
    }
    const next = (Array.isArray(value) ? value : []).map(toRow);
    if (JSON.stringify(next) === JSON.stringify(rows.value)) return;
    syncing = true;
    rows.value = next;
    syncing = false;
  },
  { immediate: true }
);

watch(
  rows,
  () => {
    if (syncing) return;
    emit("update:modelValue", rows.value.map(toOption));
  },
  { deep: true }
);

function add() {
  rows.value = [...rows.value, { label: "", valueText: "", platform: [], disabled: false }];
}

function remove(index: number) {
  rows.value = removeListItem(rows.value, index);
}

function move(index: number, offset: -1 | 1) {
  rows.value = moveListItem(rows.value, index, offset);
}

function copy(index: number) {
  rows.value = cloneListItem(rows.value, index);
}
</script>

<style scoped lang="scss">
.meta-options-editor {
  width: 100%;
}

.options-tip {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-warning-dark-2);
  background: var(--el-color-warning-light-9);
  border-radius: 4px;
}

.options-head,
.option-row {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.2fr) 140px 48px 96px;
  gap: 6px;
  align-items: center;
}

.options-head {
  padding: 0 2px 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &__center {
    text-align: center;
  }
}

.option-row {
  margin-bottom: 6px;

  &__center {
    display: flex;
    justify-content: center;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 0;
  }
}

.options-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
