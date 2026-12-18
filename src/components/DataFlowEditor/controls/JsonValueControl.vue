<template>
  <div class="df-json-value">
    <pre v-if="hasValue" class="df-json-value__preview">{{ preview }}</pre>
    <div class="df-json-value__actions">
      <el-button type="primary" size="small" :disabled="disabled" @click="visible = true">
        <Icon icon="ep:edit" width="14" height="14" />
        {{ hasValue ? "编辑 JSON" : "编写 JSON" }}
      </el-button>
      <el-button v-if="hasValue" size="small" plain :disabled="disabled" @click="clearValue">清除</el-button>
    </div>
    <!-- 复用设计器既有 JsonPropEditor（jsoneditor 树形/代码/文本三模式），空值打开即为空树可编辑 -->
    <JsonPropEditor
      v-model:visible="visible"
      :title="title || '编辑 JSON'"
      :tips="tips"
      :initial-value="initialValue"
      @confirm="onConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import JsonPropEditor from "@/components/designer/panels/JsonPropEditor.vue";

/**
 * JSON 结构值控件：属性面板中的 json 类型字段（对象数组/对象），
 * 以「摘要预览 + 编辑 JSON」入口打开设计器现成的 jsoneditor，树形模式完成增删字段、类型切换与嵌套编辑。
 * 值以 JSON 文本写回（与旧 Monaco 编辑行为一致，后端按文本解析）。
 */
defineOptions({ name: "JsonValueControl" });

const props = withDefaults(
  defineProps<{
    /** 字段值（JSON 文本或已解析结构） */
    modelValue?: any;
    /** 编辑弹窗标题 */
    title?: string;
    /** 编辑弹窗顶部提示 */
    tips?: string;
    /** 空值打开编辑器时的初始结构（对象数组字段用 array） */
    defaultKind?: "array" | "object";
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    title: "",
    tips: "",
    defaultKind: "array",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const visible = ref(false);

/** 值是否存在（空串/空值视为未配置） */
const hasValue = computed(() => {
  const raw = props.modelValue;
  return raw !== undefined && raw !== null && raw !== "";
});

/** 解析后的结构（非法文本解析失败时为 undefined，编辑器按代码模式展示原文） */
const parsed = computed(() => {
  const raw = props.modelValue;
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return undefined;
  }
});

/** 摘要预览（单行截断） */
const preview = computed(() => {
  const raw = props.modelValue;
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
});

/** 弹窗初始值：未配置时按字段结构给空数组/空对象，保证打开即可图形化添加 */
const initialValue = computed(() => {
  if (parsed.value !== undefined) return parsed.value;
  return props.defaultKind === "object" ? {} : [];
});

const onConfirm = (text: string) => {
  if (!text.trim()) {
    emit("update:modelValue", "");
    return;
  }
  try {
    JSON.parse(text);
  } catch {
    ElMessage.error("JSON 格式解析失败，请检查后重试");
    return;
  }
  emit("update:modelValue", text);
};

const clearValue = () => emit("update:modelValue", "");
</script>

<style scoped lang="scss">
.df-json-value {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.df-json-value__preview {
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

.df-json-value__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
