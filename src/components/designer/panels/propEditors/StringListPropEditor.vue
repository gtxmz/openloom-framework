<template>
  <div class="string-list-editor">
    <!-- string-list 字符串列表编辑器（如图片 URL 列表、预定义颜色等） -->
    <div v-for="(val, index) in getListValue(config.name)" :key="index" class="string-list-row">
      <el-input
        v-if="(config.listItemType || 'input') === 'input'"
        :model-value="val"
        :placeholder="config.placeholder"
        size="small"
        @update:model-value="updateStringListItem(config.name, index, $event)"
      />
      <el-color-picker
        v-else
        :model-value="val"
        size="small"
        @update:model-value="updateStringListItem(config.name, index, $event)"
      />
      <div class="string-list-actions">
        <el-button
          :icon="Top"
          circle
          size="small"
          :disabled="index === 0"
          @click="moveStringListItem(config.name, index, -1)"
        />
        <el-button
          :icon="Bottom"
          circle
          size="small"
          :disabled="index === getListValue(config.name).length - 1"
          @click="moveStringListItem(config.name, index, 1)"
        />
        <el-button :icon="Delete" circle size="small" type="danger" @click="removeStringListItem(config.name, index)" />
      </div>
    </div>
    <el-button size="small" @click="addStringListItem(config.name)">{{ config.addLabel || "+ 添加" }}</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "string-list" 分支（模板 L893-927 + script 辅助方法 L2043-2069）
// 控件实例与单个 config 绑定：列表读取走 utils getListValue（allProps + 旧 JSON 字符串兼容，等价原面板级函数），
// 列表项增删改移为原面板级函数原样迁移，写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口；
// config.listItemType（input/color，默认 input）与 config.addLabel 生效方式同原实现
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import { getListValue as getListValueUtil } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "StringListPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- string-list 字符串列表编辑器辅助方法 ----
/** 获取列表类属性值（兼容旧数据中的 JSON 字符串格式；取值走 utils getListValue(allProps, name)） */
function getListValue(propName: string): any[] {
  return getListValueUtil(props.allProps, propName);
}

function addStringListItem(propName: string) {
  const list = [...getListValue(propName)];
  list.push("");
  emit("update:modelValue", list);
}

function removeStringListItem(propName: string, index: number | string) {
  const list = [...getListValue(propName)];
  list.splice(Number(index), 1);
  emit("update:modelValue", list);
}

function updateStringListItem(propName: string, index: number | string, value: any) {
  const idx = Number(index);
  const list = getListValue(propName).map((val: any, i: number) => (i === idx ? value : val));
  emit("update:modelValue", list);
}

function moveStringListItem(propName: string, index: number | string, direction: number) {
  const list = [...getListValue(propName)];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  [list[idx], list[targetIndex]] = [list[targetIndex], list[idx]];
  emit("update:modelValue", list);
}
</script>

<style scoped lang="scss">
.string-list-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;

  .string-list-row {
    display: flex;
    align-items: center;
    gap: 4px;

    > :first-child {
      flex: 1;
      min-width: 0;
    }
  }

  .string-list-actions {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;

    .el-button {
      width: 24px;
      height: 24px;
      margin: 0;
    }
  }
}
</style>
