<template>
  <el-select
    v-if="hasCandidates"
    :model-value="modelValue || ''"
    :placeholder="config.placeholder"
    filterable
    clearable
    size="small"
    style="width: 100%"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-option-group label="实体内置列">
      <el-option v-for="item in builtinOptions" :key="item.value" :label="item.label" :value="item.value" />
    </el-option-group>
    <el-option-group v-if="relationModelFields.length" label="模型字段">
      <el-option v-for="f in relationModelFields" :key="f.fieldKey" :label="f.name" :value="f.fieldKey" />
    </el-option-group>
    <!-- 历史值不在可选范围：保留回显但禁止再选（不静默丢失） -->
    <el-option v-if="legacyLabel" :key="`legacy-${modelValue}`" :label="legacyLabel" :value="modelValue" disabled />
  </el-select>
  <el-input
    v-else
    :model-value="modelValue || ''"
    :placeholder="config.placeholder"
    size="small"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
/**
 * 关联主表字段选择控件（PC / 移动端业务列表共用）。
 * 候选限定为后端筛选白名单：实体内置列（id/create_time/update_time）+ 主表模型字段（非读时计算、非 AES 加密）；
 * 引用属性是展示合成键、伪字段（创建人/流程状态等）是回填值，均不能作为过滤列，不进入候选。
 * 未选业务时无模型字段元数据，退化为纯手输（与旧行为一致）。
 */
import { computed } from "vue";
import { BIZ_BUILTIN_FIELDS, UNFILTERABLE_BUILTIN_KEYS, useBizTableFields } from "./useBizTableFields";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizRelationFieldPropEditor" });

const props = defineProps<PropEditorProps>();

defineEmits<{ "update:modelValue": [value: any] }>();

/** 实体内置列候选（含 id：明细行按主表记录ID关联是常见用法） */
const builtinOptions = BIZ_BUILTIN_FIELDS.filter(f => !UNFILTERABLE_BUILTIN_KEYS.has(f.value));
const builtinKeys = new Set(builtinOptions.map(f => f.value));

// 只取字段元数据，不写列/查询字段默认值（本控件与列配置无关）
const { bizColumnModelFields, selectableColumnFields } = useBizTableFields();

/** 主表模型字段候选：剔除读时计算与 AES 加密列（后端不支持其作为过滤条件） */
const relationModelFields = computed(() =>
  selectableColumnFields.value.filter(
    f => !builtinKeys.has(f.fieldKey) && f.encryptType !== "AES" && f.platformEncryptType !== "AES"
  )
);

/** 有候选才渲染下拉：未选业务或元数据未加载时退化为手输 */
const hasCandidates = computed(() => relationModelFields.value.length > 0);

/** 历史值不在候选时的回显文案（空串表示无需补充禁用项） */
const legacyLabel = computed(() => {
  const value = props.modelValue;
  if (!value || builtinKeys.has(value) || relationModelFields.value.some(f => f.fieldKey === value)) return "";
  const known = bizColumnModelFields.value.find(f => f.fieldKey === value);
  return `${known?.name ?? value}（不在可选范围，仅回显）`;
});
</script>