<template>
  <div class="list-items-editor">
    <!-- list-items 通用对象列表编辑器（字段由 config.itemFields 定义） -->
    <div v-for="(item, index) in getDisplayList(config.name)" :key="index" class="list-item-entry">
      <div class="list-item-fields">
        <template v-for="fd in visibleFields(item, index)" :key="fd.name">
          <div v-if="fd.type === 'input'" class="list-item-input-row">
            <el-input
              :model-value="item[fd.name]"
              :placeholder="fd.placeholder"
              size="small"
              @update:model-value="updateListItem(config.name, index, fd.name, $event)"
            />
            <el-select
              v-if="fd.presets?.length"
              v-model="presetSelections[index + '-' + fd.name]"
              class="list-item-presets"
              size="small"
              placeholder="常用"
              @change="onPresetChange(config.name, index, fd.name, $event)"
            >
              <el-option v-for="preset in fd.presets" :key="preset.value" :label="preset.label" :value="preset.value" />
            </el-select>
          </div>
          <ExpressionInput
            v-else-if="fd.type === 'textarea' && fd.fields?.length"
            class="list-item-expression"
            :model-value="item[fd.name]"
            :fields="fd.fields"
            :rows="2"
            :show-validate="false"
            :placeholder="fd.placeholder"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          />
          <el-input
            v-else-if="fd.type === 'textarea'"
            type="textarea"
            :rows="2"
            :model-value="item[fd.name]"
            :placeholder="fd.placeholder"
            size="small"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          />
          <el-input-number
            v-else-if="fd.type === 'number'"
            :model-value="item[fd.name]"
            :placeholder="fd.placeholder"
            controls-position="right"
            size="small"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          />
          <el-select
            v-else-if="fd.type === 'select'"
            :model-value="item[fd.name]"
            :placeholder="fd.placeholder || '请选择'"
            clearable
            size="small"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          >
            <el-option v-for="opt in fd.options || []" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <el-radio-group
            v-else-if="fd.type === 'radio'"
            :model-value="item[fd.name]"
            size="small"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          >
            <el-radio-button v-for="opt in fd.options || []" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </el-radio-button>
          </el-radio-group>
          <CodePropertyEditor
            v-else-if="fd.type === 'code'"
            class="list-item-code"
            :config="buildCodeConfig(fd)"
            :model-value="item[fd.name]"
            :all-props="props.allProps"
            @update:model-value="updateListItem(config.name, index, fd.name, $event)"
          />
          <SelectIcon
            v-else-if="fd.type === 'icon'"
            :icon-value="item[fd.name]"
            :placeholder="fd.placeholder || '选择图标'"
            :platform="designerStore.designerPlatform"
            :icon-libraries="fd.iconLibraries"
            size="small"
            @update:icon-value="updateListItem(config.name, index, fd.name, $event)"
          />
          <div v-else-if="fd.type === 'switch'" class="list-item-inline-field">
            <span class="list-item-field-label">{{ fd.placeholder }}</span>
            <el-switch
              :model-value="item[fd.name]"
              size="small"
              @update:model-value="updateListItem(config.name, index, fd.name, $event)"
            />
          </div>
          <div v-else-if="fd.type === 'color'" class="list-item-inline-field">
            <span class="list-item-field-label">{{ fd.placeholder }}</span>
            <el-color-picker
              :model-value="item[fd.name]"
              size="small"
              @update:model-value="updateListItem(config.name, index, fd.name, $event)"
            />
          </div>
        </template>
      </div>
      <div class="list-item-actions">
        <el-button
          :icon="Top"
          circle
          size="small"
          :disabled="index === 0"
          @click="moveListItem(config.name, index, -1)"
        />
        <el-button
          :icon="Bottom"
          circle
          size="small"
          :disabled="index === getDisplayList(config.name).length - 1"
          @click="moveListItem(config.name, index, 1)"
        />
        <el-button :icon="Delete" circle size="small" type="danger" @click="removeListItem(config.name, index)" />
      </div>
    </div>
    <el-button size="small" @click="addListItem(config)">{{ config.addLabel || "+ 添加" }}</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "list-items" 分支（模板 L801-890）
// 控件实例与单个 config 绑定：列表读取走 utils getListValue（allProps + 旧 JSON 字符串兼容），
// 列表项增删改移为原面板级函数迁移，写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口
import { reactive } from "vue";
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import SelectIcon from "@/components/SelectIcon/index.vue";
import ExpressionInput from "@/components/ExpressionInput/ExpressionInput.vue";
import CodePropertyEditor from "./CodePropertyEditor.vue";
import { applyListItemFieldChange, isListItemFieldVisible } from "./utils/listItem";
import { useDesigner } from "../../hooks/useDesigner";
import { getListValue as getListValueUtil } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";
import type { ListItemFieldConfig, PropConfigItem } from "../../types";

defineOptions({ name: "ListItemsPropEditor" });

const props = defineProps<PropEditorProps>();

const designerStore = useDesigner();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

/** 常用预设下拉的临时选中值（选择后复位，保证下拉始终显示占位） */
const presetSelections = reactive<Record<string, any>>({});

// ---- list-items 通用对象列表编辑器辅助方法 ----
/** 获取列表类属性值（兼容旧数据中的 JSON 字符串格式；取值走 utils getListValue(allProps, name)） */
function getListValue(propName: string): any[] {
  return getListValueUtil(props.allProps, propName);
}

/**
 * 获取用于展示的列表：套用 config.normalizeItem 补齐存量条目缺失字段
 * （仅影响面板显示，首次编辑该条目时才随整条对象落库）
 */
function getDisplayList(propName: string): any[] {
  const list = getListValue(propName);
  const normalize = props.config.normalizeItem;
  return normalize ? list.map(item => normalize(item)) : list;
}

/** 当前条目需要渲染的字段（按 itemFields.show 过滤） */
function visibleFields(item: Record<string, any>, index: number): ListItemFieldConfig[] {
  return (props.config.itemFields || []).filter(field => isListItemFieldVisible(field, item, index));
}

/** code 字段：由条目字段配置合成代码弹窗的配置项 */
function buildCodeConfig(field: ListItemFieldConfig): PropConfigItem {
  return { name: field.name, label: field.name, type: "code", ...field.codeOptions } as PropConfigItem;
}

/** 常用预设选中：写入字段值并复位下拉 */
function onPresetChange(propName: string, index: number | string, fieldName: string, value: any) {
  updateListItem(propName, index, fieldName, value);
  presetSelections[`${Number(index)}-${fieldName}`] = "";
}

/** 根据 itemFields 定义构造新条目（仅填充有 defaultValue 的字段） */
function buildListItem(config: PropConfigItem): Record<string, any> {
  const item: Record<string, any> = {};
  for (const fd of config.itemFields || []) {
    if (fd.defaultValue !== undefined) item[fd.name] = fd.defaultValue;
  }
  return item;
}

function addListItem(config: PropConfigItem) {
  const list = [...getListValue(config.name)];
  const item = buildListItem(config);
  // 需要唯一 id 的列表（如地址列表）自动分配 id
  if (config.listItemAutoId) {
    item.id = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  }
  list.push(item);
  emit("update:modelValue", list);
}

function removeListItem(propName: string, index: number | string) {
  const list = [...getListValue(propName)];
  list.splice(Number(index), 1);
  emit("update:modelValue", list);
}

function updateListItem(propName: string, index: number | string, fieldName: string, value: any) {
  const idx = Number(index);
  const field = (props.config.itemFields || []).find(item => item.name === fieldName);
  const list = getListValue(propName).map((item: any, i: number) => {
    if (i !== idx) return item;
    const normalized = props.config.normalizeItem ? props.config.normalizeItem(item) : item;
    return field ? applyListItemFieldChange(normalized, field, value) : { ...normalized, [fieldName]: value };
  });
  emit("update:modelValue", list);
}

function moveListItem(propName: string, index: number | string, direction: number) {
  const list = [...getListValue(propName)];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  [list[idx], list[targetIndex]] = [list[targetIndex], list[idx]];
  emit("update:modelValue", list);
}
</script>

<style scoped lang="scss">
.list-items-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .list-item-entry {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;

    .list-item-actions {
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

.list-item-fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.list-item-inline-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;

  .list-item-field-label {
    font-size: 12px;
    color: #909399;
  }
}

.list-item-expression {
  width: 100%;
}

.list-item-input-row {
  display: flex;
  align-items: center;
  gap: 4px;

  .el-input {
    flex: 1;
    min-width: 0;
  }

  .list-item-presets {
    width: 86px;
    flex-shrink: 0;
  }
}

.list-item-code {
  width: 100%;
}
</style>
