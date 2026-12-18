<template>
  <div class="column-config-editor">
    <!-- field-config 字段配置编辑器（卡片列表等组件使用：仅字段标题 + 字段名） -->
    <div v-for="(col, index) in modelValue || []" :key="index" class="column-config-item">
      <div class="column-config-fields">
        <el-input
          :model-value="col.label"
          placeholder="字段标题"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'label', $event)"
        />
        <el-select
          v-if="hasFieldOptions"
          :model-value="col.field || ''"
          placeholder="选择或输入字段名后回车"
          size="small"
          filterable
          allow-create
          default-first-option
          clearable
          @update:model-value="onFieldChange(index, $event)"
        >
          <el-option-group v-for="group in fieldOptionGroups" :key="group.name" :label="group.name">
            <el-option v-for="opt in group.items" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-option-group>
        </el-select>
        <el-input
          v-else
          :model-value="col.field"
          placeholder="字段名"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'field', $event)"
        />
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
    <el-button size="small" @click="addFieldItem(config.name)">+ 添加字段</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "field-config" 分支（模板 L449-501）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 列表项增删改移复用 column-config 的 listItemOps 纯函数，写值改 emit("update:modelValue") 由 AttributePanel 收口
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import { computed, inject } from "vue";
import {
  updateColumnItem as updateColumnItemOp,
  moveColumnItem as moveColumnItemOp,
  removeColumnItem as removeColumnItemOp,
} from "./utils/listItemOps";
import { BIZ_BUILTIN_FIELDS, useBizTableFields } from "./useBizTableFields";
import { useDesigner } from "../../hooks/useDesigner";
import { DESIGNER_DATA_MODEL_KEY } from "../../types";
import { findModelNodeById } from "../../utils/modelFieldTree";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "FieldConfigPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- 字段名候选（config.fieldSource 指定来源；不填保持纯手输） ----
const designerStore = useDesigner();
// bizTable 来源：只取字段元数据，不写列/查询字段默认值（本控件与列配置无关）
const { bizRefAttrFields, selectableColumnFields } = useBizTableFields();
// designerModel 来源：卡片列表绑定子表节点，字段候选为其 children（平台设计器无 data-model 时为空）
const dataModel = inject(DESIGNER_DATA_MODEL_KEY, undefined);

/** 子表模型字段候选（按当前组件的 modelFieldId 定位子表节点） */
const subTableFieldOptions = computed(() => {
  const modelFieldId = designerStore.selectedComponent?.modelFieldId;
  if (!modelFieldId || !dataModel?.value) return [];
  const node = findModelNodeById(dataModel.value, modelFieldId);
  return (node?.children ?? []).map(child => ({ label: child.label, value: child.fieldKey }));
});

/** 字段候选分组；没有候选时不渲染下拉（退化为手输） */
const fieldOptionGroups = computed<Array<{ name: string; items: Array<{ label: string; value: string }> }>>(() => {
  if (props.config.fieldSource === "bizTable") {
    return [
      { name: "内置字段", items: BIZ_BUILTIN_FIELDS.map(f => ({ label: f.label, value: f.value })) },
      { name: "模型字段", items: selectableColumnFields.value.map(f => ({ label: f.name, value: f.fieldKey })) },
      { name: "引用属性", items: bizRefAttrFields.value.map(f => ({ label: f.name, value: f.fieldKey })) }
    ].filter(group => group.items.length > 0);
  }
  if (props.config.fieldSource === "designerModel") {
    return subTableFieldOptions.value.length ? [{ name: "子表字段", items: subTableFieldOptions.value }] : [];
  }
  return [];
});

const hasFieldOptions = computed(() => fieldOptionGroups.value.length > 0);

/** 字段键 → 中文名（仅候选中命中时返回，手输值不回填标题） */
function candidateLabel(fieldKey: string): string {
  for (const group of fieldOptionGroups.value) {
    const hit = group.items.find(item => item.value === fieldKey);
    if (hit) return hit.label;
  }
  return "";
}

/** 选择/手输字段：标题为空时自动回填字段中文名 */
function onFieldChange(index: number | string, fieldValue: string) {
  const idx = Number(index);
  emit(
    "update:modelValue",
    (props.modelValue || []).map((col: any, i: number) => {
      if (i !== idx) return col;
      const next = { ...col, field: fieldValue || "" };
      if (!next.label && fieldValue) next.label = candidateLabel(fieldValue);
      return next;
    })
  );
}

// ---- field-config 字段配置编辑器辅助方法 ----
function addFieldItem(propName: string) {
  const list = [...(props.modelValue || [])];
  // 字段自动生成随机 ID，供卡片列表等组件按 ID 绑定子组件（字段名可随意修改，不影响绑定）
  list.push({ label: "", field: "", id: Date.now().toString(36) + Math.random().toString(36).substring(2, 8) });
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
