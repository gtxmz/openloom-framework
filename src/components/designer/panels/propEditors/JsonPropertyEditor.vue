<template>
  <!-- json JSON编辑（按钮 + 对话框，对话框内为 jsoneditor 可视化编辑器） -->
  <div class="json-prop-wrapper">
    <div v-if="hasJsonValue(config.name)" class="code-preview">
      <pre class="code-preview-text">{{ getJsonPreview(config.name) }}</pre>
    </div>
    <el-button type="primary" size="small" @click="openJsonDialog(config)">
      <el-icon><Edit /></el-icon>
      {{ hasJsonValue(config.name) ? "编辑 JSON" : "编写 JSON" }}
    </el-button>
    <el-button v-if="hasJsonValue(config.name)" size="small" type="danger" plain @click="clearJson(config.name)">
      清除
    </el-button>

    <!-- JSON 属性编辑对话框（jsoneditor 可视化编辑器） -->
    <JsonPropEditor
      v-model:visible="jsonDialogVisible"
      :title="jsonDialogConfig?.label"
      :tips="jsonDialogConfig?.tips"
      :initial-value="jsonDialogConfig ? modelValue : undefined"
      @confirm="onJsonDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "json" 分支（模板 L172-183 + 对话框 L1025-1031）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 写值由原 designerStore.updateComponentProps 直写改为 emit("update:modelValue")，由 AttributePanel 收口。
// jsonInputValues 本地输入态随控件迁移（原面板级状态，组件切换清空由面板侧 key 重建解决）；
// 原 jsonErrors 从未在模板渲染（半死状态），此处仅保留其错误信息写入（错误语义），不再渲染。
import { ref } from "vue";
import { Edit } from "@element-plus/icons-vue";
import JsonPropEditor from "../JsonPropEditor.vue";
import { getJsonString as getJsonStringUtil, parseJsonValue } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";
import type { PropConfigItem } from "../../types";

defineOptions({ name: "JsonPropertyEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// JSON 属性编辑对话框状态（type: "json" 属性统一走对话框编辑）
const jsonDialogVisible = ref(false);
const jsonDialogConfig = ref<PropConfigItem | null>(null);

// JSON 输入本地状态：追踪用户正在编辑的内容（避免无效 JSON 时被覆盖）
const jsonInputValues = ref<Record<string, string>>({});
// JSON 验证错误信息（原面板级状态；从未在模板渲染，仅保留错误语义）
const jsonErrors = ref<Record<string, string>>({});

/** JSON 属性是否有值（undefined / null / 空字符串视为无值） */
function hasJsonValue(name: string): boolean {
  const v = props.modelValue;
  return v !== undefined && v !== null && v !== "";
}

/** 获取 JSON 类型属性的字符串显示（优先使用本地输入状态，避免无效 JSON 时被覆盖） */
function getJsonString(name: string): string {
  // 如果有本地输入状态，优先显示用户正在输入的内容
  if (jsonInputValues.value[name] !== undefined) {
    return jsonInputValues.value[name];
  }
  return getJsonStringUtil(props.allProps, name);
}

/** JSON 属性摘要预览（单行截断，超出 120 字符以省略号收尾） */
function getJsonPreview(name: string): string {
  const s = getJsonString(name);
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
}

/** 打开 JSON 属性编辑对话框 */
function openJsonDialog(config: PropConfigItem) {
  jsonDialogConfig.value = config;
  jsonDialogVisible.value = true;
}

/** JSON 编辑对话框确认：复用 onJsonChange 写回（空字符串 = 清除，解析后对象存 store） */
function onJsonDialogConfirm(text: string) {
  if (!jsonDialogConfig.value) return;
  onJsonChange(jsonDialogConfig.value.name, text);
}

/** 清除 JSON 属性值（空字符串语义，与 textarea 时代一致） */
function clearJson(name: string) {
  emit("update:modelValue", "");
  delete jsonInputValues.value[name];
  delete jsonErrors.value[name];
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

<style scoped lang="scss">
.json-prop-wrapper {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: flex-start;

  .code-preview {
    width: 100%;
    background: #f5f7fa;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    padding: 6px 8px;
    margin-bottom: 2px;
    max-height: 60px;
    overflow: hidden;

    .code-preview-text {
      font-family: monospace;
      font-size: 11px;
      color: #606266;
      line-height: 1.4;
      margin: 0;
      white-space: pre-wrap;
      word-break: break-all;
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      -webkit-box-orient: vertical;
    }
  }
}
</style>
