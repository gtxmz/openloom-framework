<template>
  <div class="object-fields-editor">
    <!-- object-fields 单对象字段编辑器（如默认排序 {prop, order}） -->
    <div class="list-item-fields">
      <template v-for="fd in config.itemFields || []" :key="fd.name">
        <el-input
          v-if="fd.type === 'input'"
          :model-value="getObjectValue(config.name)[fd.name]"
          :placeholder="fd.placeholder"
          size="small"
          @update:model-value="updateObjectField(config.name, fd.name, $event)"
        />
        <el-input-number
          v-else-if="fd.type === 'number'"
          :model-value="getObjectValue(config.name)[fd.name]"
          :placeholder="fd.placeholder"
          controls-position="right"
          size="small"
          @update:model-value="updateObjectField(config.name, fd.name, $event)"
        />
        <el-select
          v-else-if="fd.type === 'select'"
          :model-value="getObjectValue(config.name)[fd.name]"
          :placeholder="fd.placeholder || '请选择'"
          clearable
          size="small"
          @update:model-value="updateObjectField(config.name, fd.name, $event)"
        >
          <el-option v-for="opt in fd.options || []" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
        <el-radio-group
          v-else-if="fd.type === 'radio'"
          :model-value="getObjectValue(config.name)[fd.name]"
          size="small"
          @update:model-value="updateObjectField(config.name, fd.name, $event)"
        >
          <el-radio-button v-for="opt in fd.options || []" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </el-radio-button>
        </el-radio-group>
        <CodePropertyEditor
          v-else-if="fd.type === 'code'"
          :config="buildCodeConfig(fd)"
          :model-value="getObjectValue(config.name)[fd.name]"
          :all-props="props.allProps"
          @update:model-value="updateObjectField(config.name, fd.name, $event)"
        />
        <SelectIcon
          v-else-if="fd.type === 'icon'"
          :icon-value="getObjectValue(config.name)[fd.name]"
          :placeholder="fd.placeholder || '选择图标'"
          :platform="designerStore.designerPlatform"
          :icon-libraries="fd.iconLibraries"
          size="small"
          @update:icon-value="updateObjectField(config.name, fd.name, $event)"
        />
        <div v-else-if="fd.type === 'switch'" class="list-item-inline-field">
          <span class="list-item-field-label">{{ fd.placeholder }}</span>
          <el-switch
            :model-value="getObjectValue(config.name)[fd.name]"
            size="small"
            @update:model-value="updateObjectField(config.name, fd.name, $event)"
          />
        </div>
        <div v-else-if="fd.type === 'color'" class="list-item-inline-field">
          <span class="list-item-field-label">{{ fd.placeholder }}</span>
          <el-color-picker
            :model-value="getObjectValue(config.name)[fd.name]"
            size="small"
            @update:model-value="updateObjectField(config.name, fd.name, $event)"
          />
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "object-fields" 分支（模板 L930-990）
// 控件实例与单个 config 绑定：对象读取走 utils getObjectValue（allProps + 旧 JSON 字符串兼容），
// 写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口
import SelectIcon from "@/components/SelectIcon/index.vue";
import CodePropertyEditor from "./CodePropertyEditor.vue";
import { useDesigner } from "../../hooks/useDesigner";
import { getObjectValue as getObjectValueUtil } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";
import type { ListItemFieldConfig, PropConfigItem } from "../../types";

defineOptions({ name: "ObjectFieldsPropEditor" });

const props = defineProps<PropEditorProps>();

const designerStore = useDesigner();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- object-fields 单对象字段编辑器辅助方法 ----
/** 获取对象类属性值（兼容旧数据中的 JSON 字符串格式；取值走 utils getObjectValue(allProps, name)） */
function getObjectValue(propName: string): Record<string, any> {
  return getObjectValueUtil(props.allProps, propName);
}

function updateObjectField(propName: string, field: string, value: any) {
  const obj = { ...getObjectValue(propName) };
  obj[field] = value;
  emit("update:modelValue", obj);
}

/** code 字段：由条目字段配置合成代码弹窗的配置项 */
function buildCodeConfig(field: ListItemFieldConfig): PropConfigItem {
  return { name: field.name, label: field.name, type: "code", ...field.codeOptions } as PropConfigItem;
}
</script>

<style scoped lang="scss">
.object-fields-editor {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  background: #fafafa;
  display: flex;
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
</style>
