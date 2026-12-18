<template>
  <!-- series-config 系列配置编辑器（编辑走内部 json 对话框机制，写入与 json 分支同内核） -->
  <SeriesConfigEditor :model-value="getJsonString(config.name)" @update:model-value="onJsonChange(config.name, $event)" />
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "series-config" 分支（模板 L202-206）
// 薄包装：编辑交互由 SeriesConfigEditor 内部承载（其数据对话框复用 JsonPropEditor），
// 原实现复用 json 分支的 getJsonString/onJsonChange 读写内核，此处一并承接（读写改 emit 收口）。
import { ref } from "vue";
import SeriesConfigEditor from "../../materials/chart/SeriesConfigEditor.vue";
import { getJsonString as getJsonStringUtil, parseJsonValue } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "SeriesConfigPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// JSON 输入本地状态：与 json 属性同内核（避免无效 JSON 时被覆盖；组件切换清空由面板侧 key 重建解决）
const jsonInputValues = ref<Record<string, string>>({});
// JSON 验证错误信息（原面板级状态；从未在模板渲染，仅保留错误语义）
const jsonErrors = ref<Record<string, string>>({});

/** 获取 JSON 类型属性的字符串显示（优先使用本地输入状态，避免无效 JSON 时被覆盖） */
function getJsonString(name: string): string {
  // 如果有本地输入状态，优先显示用户正在输入的内容
  if (jsonInputValues.value[name] !== undefined) {
    return jsonInputValues.value[name];
  }
  return getJsonStringUtil(props.allProps, name);
}

/** 处理 JSON 类型属性的修改（解析走 utils parseJsonValue，写回改 emit） */
function onJsonChange(name: string, value: string) {
  // 保存本地输入状态
  jsonInputValues.value[name] = value;

  // 空字符串或纯空白视为清除规则，存储为空字符串
  if (!value.trim()) {
    emit("update:modelValue", "");
    delete jsonInputValues.value[name];
    delete jsonErrors.value[name];
    return;
  }

  const result = parseJsonValue(value);
  if (result.ok) {
    emit("update:modelValue", result.value);
    // JSON 解析成功后，清除本地状态和错误信息
    delete jsonInputValues.value[name];
    delete jsonErrors.value[name];
  } else {
    // 解析失败时不更新值，保留用户输入内容供继续编辑，并保留中文错误信息
    jsonErrors.value[name] = result.error;
  }
}
</script>
