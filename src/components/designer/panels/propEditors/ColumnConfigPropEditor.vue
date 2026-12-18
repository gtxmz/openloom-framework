<template>
  <div class="column-config-editor">
    <!-- column-config 列配置编辑器 -->
    <div v-for="(col, index) in modelValue || []" :key="index" class="column-config-item">
      <div class="column-config-fields">
        <el-input
          :model-value="col.label"
          placeholder="列标题"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'label', $event)"
        />
        <el-input
          :model-value="col.field"
          placeholder="字段名"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'field', $event)"
        />
        <el-input
          :model-value="col.width"
          placeholder="列宽"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'width', $event)"
        />
        <el-select
          :model-value="col.align || 'center'"
          placeholder="对齐"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'align', $event)"
        >
          <el-option label="左对齐" value="left" />
          <el-option label="居中" value="center" />
          <el-option label="右对齐" value="right" />
        </el-select>
      </div>
      <div class="column-config-actions">
        <el-button
          :icon="Top"
          circle
          size="small"
          :disabled="index === 0"
          @click="moveColumnItem(config.name, index, -1)"
        />
        <el-button
          :icon="Bottom"
          circle
          size="small"
          :disabled="index === (modelValue || []).length - 1"
          @click="moveColumnItem(config.name, index, 1)"
        />
        <el-button :icon="Delete" circle size="small" type="danger" @click="removeColumnItem(config.name, index)" />
      </div>
    </div>
    <el-button size="small" @click="addColumnItem(config.name)">+ 添加列</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "column-config" 分支（模板 L395-446）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 列表项增删改移收敛到 utils listItemOps（纯函数返回新数组），写值改 emit("update:modelValue") 由 AttributePanel 收口
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import {
  updateColumnItem as updateColumnItemOp,
  moveColumnItem as moveColumnItemOp,
  removeColumnItem as removeColumnItemOp
} from "./utils/listItemOps";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ColumnConfigPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- column-config 列配置编辑器辅助方法 ----
function addColumnItem(propName: string) {
  const list = [...(props.modelValue || [])];
  list.push({ label: "", field: "", width: "", align: "center" });
  emit("update:modelValue", list);
}

function updateColumnItem(propName: string, index: number | string, field: string, value: string) {
  const idx = Number(index);
  // 列宽只允许输入数字（过滤逻辑在 utils listItemOps.updateColumnItem 内，与原实现一致）
  emit("update:modelValue", updateColumnItemOp(props.modelValue || [], idx, { [field]: value }));
}

function moveColumnItem(propName: string, index: number | string, direction: number) {
  const list = props.modelValue || [];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  emit("update:modelValue", moveColumnItemOp(list, idx, direction));
}

function removeColumnItem(propName: string, index: number | string) {
  emit("update:modelValue", removeColumnItemOp(props.modelValue || [], Number(index)));
}
</script>

<style scoped lang="scss">
.column-config-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .column-config-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;

    .column-config-fields {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .column-config-actions {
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
