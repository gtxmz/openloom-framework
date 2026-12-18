<template>
  <div class="df-json-template">
    <template v-if="mode === 'form'">
      <div v-if="!rows.length" class="df-json-template__empty">尚未配置，点击下方「添加」新增一个键</div>
      <div v-for="(row, index) in rows" :key="index" class="df-json-template__row">
        <el-input
          :model-value="row.key"
          placeholder="键"
          :disabled="disabled"
          class="df-json-template__key"
          @update:model-value="value => updateRow(index, 'key', value)"
        />
        <el-input
          :model-value="row.text"
          :placeholder="row.raw ? 'JSON 值' : '值（支持 {{ 表达式 }}）'"
          :disabled="disabled"
          class="df-json-template__value"
          @update:model-value="value => updateRow(index, 'text', value)"
        />
        <el-tooltip content="删除该行" placement="top">
          <el-button text class="df-json-template__remove" :disabled="disabled" @click="removeRow(index)">
            <Icon icon="ep:delete" width="14" height="14" />
          </el-button>
        </el-tooltip>
      </div>
      <div class="df-json-template__actions">
        <el-button text type="primary" size="small" :disabled="disabled" @click="addRow">
          <Icon icon="ep:plus" width="14" height="14" />
          添加
        </el-button>
        <el-button text size="small" :disabled="disabled" @click="switchToText">JSON 编辑</el-button>
      </div>
    </template>

    <template v-else>
      <el-input
        :model-value="rawText"
        type="textarea"
        :rows="6"
        class="df-json-template__textarea"
        :placeholder="textareaPlaceholder"
        :disabled="disabled"
        @update:model-value="value => updateRawText(value)"
      />
      <div class="df-json-template__actions">
        <el-button text type="primary" size="small" :disabled="disabled" @click="switchToForm">图形化</el-button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";

/**
 * JSON 模板属性控件：顶层键值图形化编辑（值可为字符串模板或 JSON 值），
 * 可切换为正文编辑（模板含 {{ }} 或非对象结构时自动进入编辑模式）。
 */
defineOptions({ name: "JsonTemplateControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（模板文本） */
    modelValue?: string;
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
  key: string;
  text: string;
  /** 值是否为非字符串的 JSON 值（写回时按 JSON 解析） */
  raw: boolean;
}

const rows = ref<Row[]>([]);
const mode = ref<"form" | "text">("form");
const rawText = ref("");
/** 正文占位（模板内不能直接写 {{ }}，会被编译为插值） */
const textareaPlaceholder = '如 {"page":{{ page }}, "size":20}';

/** 文本转对象；非对象返回 null */
const parseObject = (text: string): Record<string, any> | null => {
  if (!text.trim()) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const toRows = (obj: Record<string, any>): Row[] =>
  Object.entries(obj).map(([key, value]) => ({
    key,
    text: value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value),
    raw: typeof value !== "string"
  }));

/** 键值行 → 模板文本 */
const build = (): string => {
  const result: Record<string, any> = {};
  for (const row of rows.value) {
    const key = row.key.trim();
    if (!key) continue;
    result[key] = row.raw ? parseRaw(row.text) : row.text;
  }
  return Object.keys(result).length ? JSON.stringify(result, null, 2) : "";
};

/** JSON 值文本解析，失败时按原文字符串保留 */
const parseRaw = (text: string): any => {
  if (!text.trim()) return "";
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

watch(
  () => props.modelValue,
  value => {
    const text = value ?? "";
    if (mode.value === "text") {
      if (text !== rawText.value) rawText.value = text;
      return;
    }
    if (text !== build()) {
      const obj = parseObject(text);
      rows.value = obj ? toRows(obj) : [];
      if (text.trim() && !obj) {
        mode.value = "text";
        rawText.value = text;
      }
    }
  },
  { immediate: true }
);

const commit = () => emit("update:modelValue", build());

const updateRow = (index: number, key: "key" | "text", value: string) => {
  rows.value[index][key] = value;
  commit();
};

const addRow = () => {
  rows.value.push({ key: "", text: "", raw: false });
};

const removeRow = (index: number) => {
  rows.value.splice(index, 1);
  commit();
};

const switchToText = () => {
  rawText.value = build() || (props.modelValue ?? "");
  mode.value = "text";
};

const switchToForm = () => {
  // 空内容视为空对象：允许空值直接回到图形化（切换不能单向锁死）
  if (!rawText.value.trim()) {
    rows.value = [];
    mode.value = "form";
    return;
  }
  const obj = parseObject(rawText.value);
  if (!obj) {
    ElMessage.warning("当前内容不是 JSON 对象（可能含 {{ 表达式 }} 或为数组），无法图形化编辑");
    return;
  }
  rows.value = toRows(obj);
  mode.value = "form";
};

const updateRawText = (value: string) => {
  rawText.value = value;
  emit("update:modelValue", value);
};
</script>

<style scoped lang="scss">
.df-json-template {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-json-template__empty {
  padding: 8px 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color, #dcdfe6);
  border-radius: 6px;
}

.df-json-template__row {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
}

.df-json-template__key {
  flex: 0 0 34%;
  min-width: 0;
}

.df-json-template__value {
  flex: 1 1 auto;
  min-width: 0;
}

.df-json-template__remove {
  flex: none;
  padding: 0 4px;
  color: var(--el-text-color-secondary);
}

.df-json-template__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.df-json-template__textarea {
  width: 100%;

  :deep(textarea) {
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
  }
}
</style>
