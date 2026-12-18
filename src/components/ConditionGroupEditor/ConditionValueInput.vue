<template>
  <!-- 编码类型：字典下拉（multiple 用于「属于/不属于」） -->
  <el-select
    v-if="kind === 'dict'"
    v-model="selectValue"
    :multiple="multiple"
    filterable
    clearable
    :disabled="disabled"
    :collapse-tags="multiple"
    :collapse-tags-tooltip="multiple"
    placeholder="选择字典项"
    class="cg-value"
  >
    <el-option v-for="opt in options" :key="opt.value" :label="opt.label" :value="opt.value" />
  </el-select>

  <!-- 多值但无字典（ID/数值/文本）：标签输入，输入后回车追加 -->
  <el-select
    v-else-if="multiple"
    v-model="selectValue"
    multiple
    filterable
    allow-create
    default-first-option
    :reserve-keyword="false"
    clearable
    :disabled="disabled"
    collapse-tags
    collapse-tags-tooltip
    placeholder="输入后回车，可添加多个"
    class="cg-value"
  >
    <el-option v-for="v in arrayValue" :key="String(v)" :label="String(v)" :value="v" />
  </el-select>

  <el-switch
    v-else-if="kind === 'boolean'"
    v-model="booleanValue"
    :disabled="disabled"
    inline-prompt
    active-text="是"
    inactive-text="否"
    class="cg-value cg-value-boolean"
  />

  <el-input-number
    v-else-if="kind === 'number'"
    v-model="numberValue"
    :precision="precision"
    :controls="false"
    :disabled="disabled"
    placeholder="输入数值"
    class="cg-value"
  />

  <el-date-picker
    v-else-if="kind === 'date'"
    v-model="stringValue"
    :type="pickerType"
    :value-format="valueFormat"
    :disabled="disabled"
    :placeholder="pickerType === 'datetime' ? '选择日期时间' : '选择日期'"
    class="cg-value"
  />

  <el-time-picker
    v-else-if="kind === 'time'"
    v-model="stringValue"
    :value-format="valueFormat"
    :disabled="disabled"
    placeholder="选择时间"
    class="cg-value"
  />

  <el-input v-else v-model="stringValue" clearable :disabled="disabled" placeholder="输入比较值" class="cg-value" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { dictOptions } from "./dictOptions";
import { DATE_VALUE_FORMATS, datePickerType, isNumberType, numberPrecision } from "./operators";
import type { ConditionFieldOption } from "./types";

defineOptions({ name: "ConditionValueInput" });

const props = withDefaults(
  defineProps<{
    /** 条件字段元信息（决定控件类型与字典来源） */
    field?: ConditionFieldOption;
    /** 多值形态（属于/不属于） */
    multiple?: boolean;
    disabled?: boolean;
  }>(),
  { multiple: false, disabled: false }
);

/** 条件值：单值 / 数组（多值）/ 字符串（日期时间已由 value-format 约定格式） */
const value = defineModel<unknown>();

type ValueKind = "dict" | "boolean" | "number" | "date" | "time" | "text";

const kind = computed<ValueKind>(() => {
  const type = props.field?.type;
  if (type === "CODE" && props.field?.dictId) return "dict";
  if (type === "BOOLEAN") return "boolean";
  if (isNumberType(type)) return "number";
  if (type === "DATE" || type === "DATETIME") return "date";
  if (type === "TIME") return "time";
  return "text";
});

const options = computed(() => dictOptions(props.field?.dictId));
//条件值是任意 JSON 标量/数组，而 el-select、el-option 的取值类型更窄，这里按动态值放宽
const arrayValue = computed<any[]>(() => (Array.isArray(value.value) ? value.value : []));
const pickerType = computed(() => datePickerType(props.field?.type));
const valueFormat = computed(() => DATE_VALUE_FORMATS[props.field?.type ?? ""] ?? "YYYY-MM-DD");
const precision = computed(() => numberPrecision(props.field?.type));

const selectValue = computed<any>({
  get: () => (props.multiple ? arrayValue.value : value.value),
  set: v => (value.value = v)
});

const stringValue = computed<string>({
  get: () => (value.value === null || value.value === undefined ? "" : String(value.value)),
  set: v => (value.value = v === "" ? undefined : v)
});

const numberValue = computed<number | undefined>({
  get: () => {
    if (typeof value.value === "number") return value.value;
    if (value.value === null || value.value === undefined || value.value === "") return undefined;
    const parsed = Number(value.value);
    return Number.isFinite(parsed) ? parsed : undefined;
  },
  set: v => (value.value = v)
});

/** 布尔值宽松解析：与求值器的 normalizeForCompare 一致，1/"1"/"true" 均视为真 */
const booleanValue = computed<boolean>({
  get: () => {
    const v = value.value;
    return v === true || v === 1 || v === "1" || v === "true" || v === "TRUE";
  },
  set: v => (value.value = v)
});
</script>

<style scoped lang="scss">
.cg-value {
  flex: 1 1 auto;
  min-width: 0;
}

/* 开关不需要撑满，靠左即可 */
.cg-value-boolean {
  flex: 0 0 auto;
}
</style>
