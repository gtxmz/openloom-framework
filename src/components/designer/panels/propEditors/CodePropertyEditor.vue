<template>
  <div class="code-prop-wrapper">
    <!-- code 代码编辑器 -->
    <div v-if="modelValue" class="code-preview">
      <pre class="code-preview-text">{{ modelValue }}</pre>
    </div>
    <el-button type="primary" size="small" @click="openCodeDialog(config)">
      <el-icon><Edit /></el-icon>
      {{ modelValue ? "编辑代码" : "编写代码" }}
    </el-button>
    <el-button v-if="modelValue" size="small" type="danger" plain @click="clearCode(config.name)">
      清除
    </el-button>

    <!-- 通用代码编辑对话框 -->
    <CodePropEditor
      v-model:visible="codeDialogVisible"
      :initial-code="codeDialogCode"
      :title="codeDialogTitle"
      :signature="codeDialogSignature"
      :params="codeDialogParams"
      :example="codeDialogExample"
      :examples="codeDialogExamples"
      :insert-snippets="codeDialogInsertSnippets"
      :return-desc="codeDialogReturnDesc"
      :enable-api-completion="codeDialogEnableApiCompletion"
      :enable-component-tree="codeDialogEnableComponentTree"
      :validate-params="codeDialogValidateParams"
      :validate-mode="codeDialogValidateMode"
      :marker-owner="codeDialogMarkerOwner"
      :enable-form-data-completion="codeDialogEnableFormDataCompletion"
      @confirm="onCodeDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "code" 分支（模板 L239-250 + 对话框 L1044-1055）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]），
// 写值由原 designerStore.updateComponentProps 直写改为 emit("update:modelValue")，由 AttributePanel 收口
import { ref } from "vue";
import { Edit } from "@element-plus/icons-vue";
import CodePropEditor from "../CodePropEditor.vue";
import type { PropConfigItem } from "../../types";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "CodePropertyEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const codeDialogVisible = ref(false);
const codeDialogCode = ref("");
const codeDialogPropName = ref("");
const codeDialogTitle = ref("");
const codeDialogSignature = ref("");
const codeDialogParams = ref<Array<{ name: string; type: string; description: string }>>([]);
const codeDialogExample = ref("");
const codeDialogExamples = ref<Array<{ title?: string; code: string }>>([]);
const codeDialogInsertSnippets = ref<Array<{ group: string; label: string; snippet: string }>>([]);
const codeDialogReturnDesc = ref("");
const codeDialogEnableApiCompletion = ref(false);
const codeDialogEnableComponentTree = ref(false);
const codeDialogValidateParams = ref<string[]>([]);
const codeDialogValidateMode = ref<"body" | "expression">("body");
const codeDialogMarkerOwner = ref("");
const codeDialogEnableFormDataCompletion = ref(false);

/** 打开代码编辑对话框 */
function openCodeDialog(config: PropConfigItem) {
  codeDialogPropName.value = config.name;
  codeDialogCode.value = props.modelValue || "";
  codeDialogTitle.value = config.codeTitle || "代码编辑器";
  codeDialogSignature.value = config.codeSignature || "";
  codeDialogParams.value = config.codeParams || [];
  codeDialogExample.value = config.codeExample || "";
  codeDialogExamples.value = config.codeExamples || [];
  codeDialogInsertSnippets.value = config.codeInsertSnippets || [];
  codeDialogReturnDesc.value = config.codeReturnDesc || "";
  codeDialogEnableApiCompletion.value = config.codeEnableApiCompletion || false;
  codeDialogEnableComponentTree.value = config.codeEnableComponentTree || false;
  codeDialogValidateParams.value = config.codeValidateParams || [];
  codeDialogValidateMode.value = config.codeValidateMode || "body";
  codeDialogMarkerOwner.value = config.codeMarkerOwner || "";
  codeDialogEnableFormDataCompletion.value = config.codeEnableFormDataCompletion || false;
  codeDialogVisible.value = true;
}

/** 代码编辑确认（原实现直写 designerStore.updateComponentProps，改为 emit） */
function onCodeDialogConfirm(code: string) {
  emit("update:modelValue", code || "");
}

/** 清除代码属性（原实现直写 designerStore.updateComponentProps，改为 emit 空值） */
function clearCode(name: string) {
  emit("update:modelValue", "");
}
</script>

<style scoped lang="scss">
.code-prop-wrapper {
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
