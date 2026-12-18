<template>
  <div class="df-typed-value">
    <el-input
      v-if="type === 'STRING'"
      type="textarea"
      :autosize="{ minRows: 2, maxRows: 6 }"
      :model-value="textValue"
      :placeholder="placeholder || '字符串值'"
      :disabled="disabled"
      @update:model-value="value => emitValue(value)"
    />

    <el-input-number
      v-else-if="type === 'NUMBER'"
      :model-value="numberValue"
      :controls="false"
      :disabled="disabled"
      placeholder="数字"
      class="df-typed-value__full"
      @update:model-value="value => emitValue(value ?? null)"
    />

    <el-switch
      v-else-if="type === 'BOOLEAN'"
      :model-value="booleanValue"
      :disabled="disabled"
      @update:model-value="value => emitValue(value)"
    />

    <template v-else-if="type === 'JSON'">
      <el-radio-group
        :model-value="jsonKind"
        size="small"
        :disabled="disabled"
        class="df-typed-value__kind"
        @update:model-value="onKindChange"
      >
        <el-radio-button value="object">对象</el-radio-button>
        <el-radio-button value="array">数组</el-radio-button>
      </el-radio-group>
      <pre v-if="hasJsonValue" class="df-typed-value__preview">{{ jsonPreview }}</pre>
      <div class="df-typed-value__actions">
        <el-button type="primary" size="small" :disabled="disabled" @click="jsonDialogVisible = true">
          <Icon icon="ep:edit" width="14" height="14" />
          {{ hasJsonValue ? "编辑 JSON" : "编写 JSON" }}
        </el-button>
        <el-button v-if="hasJsonValue" size="small" plain :disabled="disabled" @click="clearJsonValue">清除</el-button>
      </div>
      <!-- 图形化 JSON 编辑：复用设计器的 jsoneditor（树形/代码/文本三模式，树形可增删字段、切换类型、嵌套对象数组） -->
      <JsonPropEditor
        v-model:visible="jsonDialogVisible"
        title="值（JSON）"
        tips="树形模式可增删字段/数组项，字段类型（文本/数字/布尔/对象/数组/空值）通过工具栏「转换」修改；也可切到代码模式直接粘贴 JSON"
        :initial-value="dialogInitialValue"
        @confirm="onJsonConfirm"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import JsonPropEditor from "@/components/designer/panels/JsonPropEditor.vue";

/**
 * 类型化值控件：按 valueType 渲染（字符串多行文本、数字、布尔开关、JSON 树形编辑）。
 * JSON 值走设计器既有 JsonPropEditor（jsoneditor），空值打开即为树形，可直接增删字段，不必先手写 JSON。
 */
defineOptions({ name: "TypedValueControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值 */
    modelValue?: any;
    /** 值类型：STRING/NUMBER/BOOLEAN/JSON */
    valueType?: string;
    /** 空值占位（字符串类型） */
    placeholder?: string;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    valueType: "STRING",
    placeholder: "",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: any): void;
}>();

const type = computed(() => (props.valueType || "STRING").toUpperCase());

const emitValue = (value: any) => emit("update:modelValue", value);

const textValue = computed(() => {
  const value = props.modelValue;
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
});

const numberValue = computed(() => {
  const value = props.modelValue;
  if (value === undefined || value === null || value === "") return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
});

const booleanValue = computed(() => props.modelValue === true || props.modelValue === "true");

// ==================== JSON 类型 ====================

/** 根形态：决定空值打开编辑器时的初始结构（对象 / 数组） */
const jsonKind = ref<"object" | "array">("object");
const jsonDialogVisible = ref(false);

/** 是否已有 JSON 值（空串/空值视为未配置） */
const hasJsonValue = computed(() => {
  const raw = props.modelValue;
  return raw !== undefined && raw !== null && raw !== "";
});

/** 值摘要预览（单行截断） */
const jsonPreview = computed(() => {
  const raw = props.modelValue;
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
});

/** 弹窗初始值：未配置时按当前根形态给空对象/空数组，保证打开即为树形可编辑 */
const dialogInitialValue = computed(() => {
  if (!hasJsonValue.value) return jsonKind.value === "array" ? [] : {};
  return props.modelValue;
});

/** 切换根形态：同步清空为对应的空结构，避免形态与内容不一致 */
const onKindChange = (value: string | number | boolean | undefined) => {
  const kind = value === "array" ? "array" : "object";
  if (jsonKind.value === kind) return;
  jsonKind.value = kind;
  emitValue(kind === "array" ? [] : {});
};

/** 编辑器确认：仅接受对象/数组，解析失败按原文不写回 */
const onJsonConfirm = (text: string) => {
  if (!text.trim()) {
    emitValue("");
    return;
  }
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    ElMessage.error("JSON 格式解析失败，请检查后重试");
    return;
  }
  if (!parsed || typeof parsed !== "object") {
    ElMessage.warning("JSON 值需为对象或数组");
    return;
  }
  jsonKind.value = Array.isArray(parsed) ? "array" : "object";
  emitValue(parsed);
};

const clearJsonValue = () => emitValue("");

/** 外部值变化时同步根形态（数组 ↔ 对象） */
watch(
  [() => props.modelValue, type],
  () => {
    if (type.value !== "JSON") return;
    const raw = props.modelValue;
    if (raw && typeof raw === "object") {
      jsonKind.value = Array.isArray(raw) ? "array" : "object";
    }
  },
  { immediate: true }
);
</script>

<style scoped lang="scss">
.df-typed-value {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-typed-value__full {
  width: 100%;
}

.df-typed-value__kind {
  align-self: flex-start;
}

.df-typed-value__preview {
  display: -webkit-box;
  max-height: 60px;
  padding: 6px 8px;
  margin: 0;
  overflow: hidden;
  font-family: Consolas, Monaco, monospace;
  font-size: 11px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 4px;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}

.df-typed-value__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
