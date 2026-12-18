<template>
  <div class="toolbar-buttons-editor">
    <!-- toolbar-buttons 自定义工具栏按钮编辑器 -->
    <div v-for="(btn, index) in modelValue || []" :key="btn.id || index" class="toolbar-button-item">
      <div class="toolbar-button-code-row">
        <el-button size="small" @click="openToolbarButtonCodeDialog(config.name, index)">
          <el-icon><Edit /></el-icon>
          {{ btn.code ? "点击事件" : "点击事件" }}
        </el-button>
        <el-button size="small" @click="openToolbarButtonEnabledCodeDialog(config.name, index)">
          <el-icon><Edit /></el-icon>
          {{ btn.enabledCode ? "可用条件" : "可用条件" }}
        </el-button>
      </div>
      <div class="toolbar-button-main">
        <div class="toolbar-button-fields">
          <SelectIcon
            :icon-value="btn.icon"
            placeholder="选择图标"
            :platform="designerStore.designerPlatform"
            size="small"
            @update:icon-value="updateToolbarButtonItem(config.name, index, 'icon', $event)"
          />
          <el-select
            :model-value="btn.type || ''"
            placeholder="按钮类型"
            clearable
            size="small"
            @update:model-value="updateToolbarButtonItem(config.name, index, 'type', $event)"
          >
            <el-option label="默认" value="" />
            <el-option label="主要" value="primary" />
            <el-option label="成功" value="success" />
            <el-option label="警告" value="warning" />
            <el-option label="危险" value="danger" />
            <el-option label="信息" value="info" />
          </el-select>
          <el-input
            :model-value="btn.tooltip"
            placeholder="按钮提示"
            size="small"
            @update:model-value="updateToolbarButtonItem(config.name, index, 'tooltip', $event)"
          />
        </div>
        <div class="toolbar-button-actions">
          <el-button
            :icon="Top"
            circle
            size="small"
            :disabled="index === 0"
            @click="moveToolbarButtonItem(config.name, index, -1)"
          />
          <el-button
            :icon="Bottom"
            circle
            size="small"
            :disabled="index === (modelValue || []).length - 1"
            @click="moveToolbarButtonItem(config.name, index, 1)"
          />
          <el-button
            :icon="Delete"
            circle
            size="small"
            type="danger"
            @click="removeToolbarButtonItem(config.name, index)"
          />
        </div>
      </div>
    </div>
    <el-button size="small" @click="addToolbarButtonItem(config.name)">+ 添加按钮</el-button>

    <!-- 自定义工具栏按钮代码编辑对话框 -->
    <CodePropEditor
      v-model:visible="toolbarButtonCodeDialogVisible"
      :initial-code="toolbarButtonCodeDialogCode"
      title="按钮点击逻辑"
      signature="(selectedRows, selectedRowIndexes, rows, self)"
      :params="toolbarButtonCodeDialogParams"
      example="// 删除选中行&#10;for (const idx of selectedRowIndexes) {&#10;  api.callMethod('组件ID', 'removeRow', idx);&#10;}"
      :enable-api-completion="true"
      :enable-self-completion="true"
      @confirm="onToolbarButtonCodeDialogConfirm"
    />

    <!-- 自定义工具栏按钮可用条件代码编辑对话框 -->
    <CodePropEditor
      v-model:visible="toolbarButtonEnabledCodeDialogVisible"
      :initial-code="toolbarButtonEnabledCodeDialogCode"
      title="按钮可用条件"
      signature="(selectedRowIndexes)"
      :params="toolbarButtonEnabledCodeDialogParams"
      example="// 选中至少一行时才可用&#10;return selectedRowIndexes.length > 0;"
      return-desc="返回 true 时按钮可点击，false 时禁用"
      :enable-api-completion="false"
      @confirm="onToolbarButtonEnabledCodeDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "toolbar-buttons" 分支（模板 L731-798 + 对话框 L1058-1081）
// 控件实例与单个 config 绑定：按钮数组统一从 modelValue 读取（等价原 componentProps[config.name]），
// 写值由原 onPropChange 收口改为 emit("update:modelValue")，由 AttributePanel 收口
import { ref } from "vue";
import { Edit, Delete, Top, Bottom } from "@element-plus/icons-vue";
import SelectIcon from "@/components/SelectIcon/index.vue";
import CodePropEditor from "../CodePropEditor.vue";
import { useDesigner } from "../../hooks/useDesigner";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ToolbarButtonsPropEditor" });

const props = defineProps<PropEditorProps>();

const designerStore = useDesigner();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- toolbar-buttons 自定义工具栏按钮编辑器辅助方法 ----
function addToolbarButtonItem(propName: string) {
  const list = [...(props.modelValue || [])];
  list.push({ id: Date.now().toString(36), icon: "", tooltip: "", type: "", code: "", enabledCode: "" });
  emit("update:modelValue", list);
}

function removeToolbarButtonItem(propName: string, index: number | string) {
  const list = [...(props.modelValue || [])];
  list.splice(Number(index), 1);
  emit("update:modelValue", list);
}

function updateToolbarButtonItem(propName: string, index: number | string, field: string, value: any) {
  const idx = Number(index);
  const list = (props.modelValue || []).map((btn: any, i: number) => (i === idx ? { ...btn, [field]: value } : btn));
  emit("update:modelValue", list);
}

function moveToolbarButtonItem(propName: string, index: number | string, direction: number) {
  const list = [...(props.modelValue || [])];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  [list[idx], list[targetIndex]] = [list[targetIndex], list[idx]];
  emit("update:modelValue", list);
}

// ---- 自定义工具栏按钮代码编辑对话框状态 ----
const toolbarButtonCodeDialogVisible = ref(false);
const toolbarButtonCodeDialogCode = ref("");
const toolbarButtonCodeDialogPropName = ref("");
const toolbarButtonCodeDialogIndex = ref(0);
const toolbarButtonCodeDialogParams = [
  { name: "selectedRows", type: "Array", description: "当前选中的行数据" },
  { name: "selectedRowIndexes", type: "Array<number>", description: "当前选中行的索引数组" },
  { name: "rows", type: "Array", description: "当前所有行数据" },
  { name: "self", type: "Object", description: "当前按钮对象：self.componentId 当前组件ID、self.setIcon(icon) 修改图标、self.getIcon() 获取当前图标" }
];

function openToolbarButtonCodeDialog(propName: string, index: number | string) {
  const idx = Number(index);
  const btn = (props.modelValue || [])[idx];
  toolbarButtonCodeDialogPropName.value = propName;
  toolbarButtonCodeDialogIndex.value = idx;
  toolbarButtonCodeDialogCode.value = btn?.code || "";
  toolbarButtonCodeDialogVisible.value = true;
}

function onToolbarButtonCodeDialogConfirm(code: string) {
  const propName = toolbarButtonCodeDialogPropName.value;
  const idx = toolbarButtonCodeDialogIndex.value;
  const list = [...(props.modelValue || [])];
  if (list[idx]) {
    list[idx] = { ...list[idx], code };
    emit("update:modelValue", list);
  }
}

// ---- 自定义工具栏按钮可用条件代码编辑对话框状态 ----
const toolbarButtonEnabledCodeDialogVisible = ref(false);
const toolbarButtonEnabledCodeDialogCode = ref("");
const toolbarButtonEnabledCodeDialogPropName = ref("");
const toolbarButtonEnabledCodeDialogIndex = ref(0);
const toolbarButtonEnabledCodeDialogParams = [
  { name: "selectedRowIndexes", type: "Array<number>", description: "当前选中行的索引数组" }
];

function openToolbarButtonEnabledCodeDialog(propName: string, index: number | string) {
  const idx = Number(index);
  const btn = (props.modelValue || [])[idx];
  toolbarButtonEnabledCodeDialogPropName.value = propName;
  toolbarButtonEnabledCodeDialogIndex.value = idx;
  toolbarButtonEnabledCodeDialogCode.value = btn?.enabledCode || "";
  toolbarButtonEnabledCodeDialogVisible.value = true;
}

function onToolbarButtonEnabledCodeDialogConfirm(code: string) {
  const propName = toolbarButtonEnabledCodeDialogPropName.value;
  const idx = toolbarButtonEnabledCodeDialogIndex.value;
  const list = [...(props.modelValue || [])];
  if (list[idx]) {
    list[idx] = { ...list[idx], enabledCode: code };
    emit("update:modelValue", list);
  }
}
</script>

<style scoped lang="scss">
.toolbar-buttons-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .toolbar-button-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;

    .toolbar-button-code-row {
      display: flex;
      gap: 6px;

      .el-button {
        flex: 1;
        margin: 0;
      }
    }

    .toolbar-button-main {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .toolbar-button-fields {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .toolbar-button-actions {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      flex-shrink: 0;

      .el-button {
        width: 28px;
        height: 28px;
        margin: 0;
      }
    }
  }
}
</style>
