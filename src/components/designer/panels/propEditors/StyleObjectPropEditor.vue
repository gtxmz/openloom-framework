<template>
  <div class="style-object-editor">
    <!-- style-object CSS 样式键值对编辑器 -->
    <div v-for="(pair, index) in getStyleEntries(config.name)" :key="index" class="style-object-row">
      <el-input
        :model-value="pair.key"
        placeholder="样式名，如 padding"
        size="small"
        @update:model-value="updateStyleKey(config.name, index, $event)"
      />
      <el-input
        :model-value="pair.value"
        placeholder="样式值，如 10px"
        size="small"
        @update:model-value="updateStyleValue(config.name, index, $event)"
      />
      <el-button :icon="Delete" circle size="small" type="danger" @click="removeStylePair(config.name, index)" />
    </div>
    <el-button size="small" @click="addStylePair(config.name)">+ 添加样式</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "style-object" 分支（模板 L993-1010）
// 控件实例与单个 config 绑定：对象读取走 utils getObjectValue（allProps + 旧 JSON 字符串兼容），
// 样式键值对增删改收纳为原面板级函数迁移，写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口
import { Delete } from "@element-plus/icons-vue";
import { getObjectValue as getObjectValueUtil } from "./utils/propUtils";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "StyleObjectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// ---- style-object CSS 样式键值对编辑器辅助方法 ----
/** 获取对象类属性值（兼容旧数据中的 JSON 字符串格式；取值走 utils getObjectValue(allProps, name)） */
function getObjectValue(propName: string): Record<string, any> {
  return getObjectValueUtil(props.allProps, propName);
}

/** 将样式对象转为有序键值对数组供列表渲染 */
function getStyleEntries(propName: string): Array<{ key: string; value: string }> {
  const obj = getObjectValue(propName);
  return Object.entries(obj).map(([key, value]) => ({ key, value: String(value ?? "") }));
}

/** 按当前条目顺序重建样式对象 */
function rebuildStyleObject(propName: string, entries: Array<{ key: string; value: string }>) {
  const obj: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.key) obj[entry.key] = entry.value;
  }
  emit("update:modelValue", obj);
}

function addStylePair(propName: string) {
  // 空键无法存入对象，因此写入带占位键的新条目，用户可自行改名
  const obj = { ...getObjectValue(propName) };
  let key = "newStyle";
  let seq = 1;
  while (obj[key] !== undefined) key = `newStyle${++seq}`;
  obj[key] = "";
  emit("update:modelValue", obj);
}

function removeStylePair(propName: string, index: number | string) {
  const entries = getStyleEntries(propName);
  entries.splice(Number(index), 1);
  rebuildStyleObject(propName, entries);
}

function updateStyleKey(propName: string, index: number | string, newKey: string) {
  const entries = getStyleEntries(propName);
  const idx = Number(index);
  if (!entries[idx]) return;
  entries[idx] = { key: newKey, value: entries[idx].value };
  rebuildStyleObject(propName, entries);
}

function updateStyleValue(propName: string, index: number | string, newValue: string) {
  const entries = getStyleEntries(propName);
  const idx = Number(index);
  if (!entries[idx]) return;
  entries[idx] = { key: entries[idx].key, value: newValue };
  rebuildStyleObject(propName, entries);
}
</script>

<style scoped lang="scss">
.style-object-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;

  .style-object-row {
    display: flex;
    align-items: center;
    gap: 4px;

    .el-input {
      flex: 1;
      min-width: 0;
    }

    .el-button {
      width: 24px;
      height: 24px;
      margin: 0;
      flex-shrink: 0;
    }
  }
}
</style>
