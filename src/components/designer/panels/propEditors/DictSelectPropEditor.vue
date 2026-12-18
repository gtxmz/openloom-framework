<template>
  <!-- dict-select 数据字典选择器 -->
  <el-select
    :model-value="displayValue"
    clearable
    filterable
    :placeholder="filteredDicts.length ? '请选择数据字典' : emptyText"
    :disabled="config.disabled || !filteredDicts.length"
    style="width: 100%"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-option
      v-for="dict in filteredDicts"
      :key="dict.id"
      :label="dict.enable === false ? `${dict.name}（已停用）` : dict.name"
      :value="dict.id"
      :disabled="dict.enable === false"
    />
  </el-select>
</template>

<script setup lang="ts">
// dict-select 数据字典选择器：选项来自全局字典列表（dyDictApi().getAll()），按 config.dictShape 过滤形态
import { computed, ref } from "vue";
import { dyDictApi } from "@/api/modules/system/dict";
import { dictShapeMatches } from "../../utils/dictShape";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "DictSelectPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

/** 全局字典列表（模块级缓存：多控件实例共享，本会话只请求一次；失败清除占位允许后续重试） */
let dictListPromise: Promise<DictVO[]> | null = null;
const dictList = ref<DictVO[]>([]);

function loadDictList(): Promise<DictVO[]> {
  if (!dictListPromise) {
    dictListPromise = dyDictApi()
      .getAll()
      .then(({ data }) => data ?? [])
      .catch(() => {
        dictListPromise = null;
        return [] as DictVO[];
      });
  }
  return dictListPromise;
}

loadDictList().then(list => (dictList.value = list));

/** 按组件要求的字典形态过滤可选字典（未限定形态时全量展示） */
const filteredDicts = computed(() => dictList.value.filter(dict => dictShapeMatches(props.config.dictShape, dict.tree)));

/** 已选字典不符合当前形态时不回显（仅隐藏展示，不清空已保存值） */
const displayValue = computed(() => {
  const value = props.modelValue || "";
  if (!value || !props.config.dictShape) return value;
  return filteredDicts.value.some(dict => dict.id === value) ? value : "";
});

/** 无可用字典时的占位文案，按形态区分 */
const emptyText = computed(() => {
  if (props.config.dictShape === "tree") return "暂无可用树形数据字典";
  if (props.config.dictShape === "flat") return "暂无可用平面数据字典";
  return "暂无可用数据字典";
});
</script>
