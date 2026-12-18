<template>
  <div class="cg-item">
    <div class="cg-item-line">
      <el-select
        :model-value="item.fieldKey"
        filterable
        placeholder="选择字段"
        :disabled="disabled"
        class="cg-field"
        @update:model-value="onFieldChange"
      >
        <el-option v-for="f in fieldOptions" :key="f.fieldKey" :label="f.label" :value="f.fieldKey" :disabled="f.disabled">
          <div class="cg-field-option">
            <span class="cg-field-name">{{ f.label }}</span>
            <span class="cg-field-type">{{ fieldTypeLabel(f) }}</span>
          </div>
        </el-option>
      </el-select>
      <el-select
        :model-value="item.operator"
        placeholder="条件"
        :disabled="disabled"
        class="cg-operator"
        @update:model-value="onOperatorChange"
      >
        <el-option
          v-for="op in allowedOperators"
          :key="op"
          :label="OPERATORS[op].label"
          :value="op"
        >
          <span>{{ OPERATORS[op].label }}</span>
          <span v-if="!isOperatorAllowed(currentField, op)" class="cg-op-warn">不适用</span>
        </el-option>
      </el-select>
      <el-button link type="danger" size="small" :disabled="disabled" @click="emit('remove')">删除</el-button>
    </div>

    <div v-if="shape !== 'none'" class="cg-item-line cg-item-value">
      <el-radio-group
        v-if="shape === 'single' && allowFieldCompare"
        :model-value="item.valueType ?? 'CONST'"
        size="small"
        :disabled="disabled"
        class="cg-value-type"
        @update:model-value="onValueTypeChange"
      >
        <el-radio-button value="CONST">常量</el-radio-button>
        <el-radio-button value="FIELD">字段</el-radio-button>
      </el-radio-group>

      <!-- 与另一字段比较：可选字段同样排除本规则目标字段，避免权限随自身取值抖动 -->
      <el-select
        v-if="shape === 'single' && allowFieldCompare && item.valueType === 'FIELD'"
        :model-value="typeof item.value === 'string' ? item.value : undefined"
        filterable
        placeholder="选择比较字段"
        :disabled="disabled"
        class="cg-value"
        @update:model-value="v => patch({ value: v })"
      >
        <el-option v-for="f in compareFieldOptions" :key="f.fieldKey" :label="f.label" :value="f.fieldKey" />
      </el-select>

      <template v-else-if="shape === 'range'">
        <ConditionValueInput
          :model-value="rangeAt(0)"
          :field="currentField"
          :disabled="disabled"
          @update:model-value="v => setRangeAt(0, v)"
        />
        <span class="cg-range-sep">~</span>
        <ConditionValueInput
          :model-value="rangeAt(1)"
          :field="currentField"
          :disabled="disabled"
          @update:model-value="v => setRangeAt(1, v)"
        />
      </template>

      <ConditionValueInput v-else :model-value="item.value" :field="currentField" :multiple="shape === 'array'" :disabled="disabled" @update:model-value="v => patch({ value: v })" />
    </div>

    <div v-if="currentField?.subTable" class="cg-item-tip">子表按整表判定：有明细行=不为空，无明细行=为空</div>
    <div v-else-if="legacyOperator" class="cg-item-tip cg-item-tip-warn">
      算子「{{ OPERATORS[item.operator]?.label }}」不适用于{{ fieldTypeLabel(currentField) }}字段，求值时恒不命中，请重新选择
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ConditionValueInput from "./ConditionValueInput.vue";
import { OPERATORS, coerceValue, defaultOperator, emptyValueFor, fieldTypeLabel, isOperatorAllowed, operatorMeta, operatorsFor } from "./operators";
import type { ConditionFieldOption, ConditionItem, ConditionOperator } from "./types";

defineOptions({ name: "ConditionItemRow" });

const props = withDefaults(
  defineProps<{
    /** 可选字段（主表层，不含子表列与 OBJECT 引用子字段） */
    fields: ConditionFieldOption[];
    /** 本规则的目标字段：条件不可引用它，否则字段权限会随自身取值抖动 */
    excludeFieldKey?: string;
    disabled?: boolean;
    /** 是否允许「与另一字段比较」的取值来源（默认允许；导出条件只支持常量比较） */
    allowFieldCompare?: boolean;
    /** 额外排除的算子（如 notLike：后端 BizDataFilterOp 没有该算子，下发会反序列化失败） */
    excludeOperators?: ConditionOperator[];
  }>(),
  { disabled: false, allowFieldCompare: true, excludeOperators: () => [] }
);

const emit = defineEmits<{ remove: [] }>();

const item = defineModel<ConditionItem>({ required: true });

/** 字段下拉项：排除本规则目标字段；当前值恰好是目标字段时保留为禁用项，让配置人看见问题而不是空白下拉 */
interface FieldOption extends ConditionFieldOption {
  disabled?: boolean;
}
const fieldOptions = computed<FieldOption[]>(() => {
  const list: FieldOption[] = [];
  for (const f of props.fields) {
    if (f.fieldKey === props.excludeFieldKey) {
      if (f.fieldKey === item.value.fieldKey) {
        list.push({ ...f, disabled: true });
      }
      continue;
    }
    list.push(f);
  }
  return list;
});

/** 「与另一字段比较」的候选：同样排除本规则目标字段与条件自身字段 */
const compareFieldOptions = computed(() =>
  props.fields.filter(f => f.fieldKey !== props.excludeFieldKey && f.fieldKey !== item.value.fieldKey)
);

const currentField = computed(() => props.fields.find(f => f.fieldKey === item.value.fieldKey));
const shape = computed(() => operatorMeta(item.value.operator).valueShape);
/** 是否允许「与另一字段比较」：调用方显式关闭时值只能是常量 */
const allowFieldCompare = computed(() => props.allowFieldCompare !== false);
/** 调用方额外排除的算子（如导出条件排除后端不支持的 notLike） */
const excludedOperators = computed<ConditionOperator[]>(() => props.excludeOperators ?? []);
/** 存量配置里算子已不在当前字段类型的白名单中（如字段类型被改过，或被调用方排除） */
const legacyOperator = computed(
  () =>
    !!item.value.operator &&
    (!isOperatorAllowed(currentField.value, item.value.operator) || excludedOperators.value.includes(item.value.operator))
);

const allowedOperators = computed<ConditionOperator[]>(() => {
  const list = operatorsFor(currentField.value).filter(op => !excludedOperators.value.includes(op));
  const current = item.value.operator;
  //保留不适用算子可见，配合下方警告说明，避免下拉空白让配置人无从判断；被排除的算子不保留（下发会被后端拒绝）
  return current && !list.includes(current) && !excludedOperators.value.includes(current) ? [...list, current] : list;
});

const patch = (partial: Partial<ConditionItem>) => {
  item.value = { ...item.value, ...partial };
};

const onFieldChange = (fieldKey: string) => {
  const operator = defaultOperator(props.fields.find(f => f.fieldKey === fieldKey));
  patch({ fieldKey, operator, valueType: "CONST", value: emptyValueFor(operatorMeta(operator).valueShape) });
};

const onOperatorChange = (operator: ConditionOperator) => {
  const nextShape = operatorMeta(operator).valueShape;
  const keepFieldCompare = nextShape === "single" && item.value.valueType === "FIELD";
  patch({
    operator,
    //「与另一字段比较」只支持单值形态，切到多值/区间/无值时回落常量
    valueType: nextShape === "single" ? (item.value.valueType ?? "CONST") : "CONST",
    value: keepFieldCompare ? item.value.value : coerceValue(item.value.value, nextShape)
  });
};

const onValueTypeChange = (value: string | number | boolean | undefined) => {
  //常量值与字段名不可互换，切换来源时清空重填
  patch({ valueType: value === "FIELD" ? "FIELD" : "CONST", value: undefined });
};

const rangeAt = (index: 0 | 1): unknown => (Array.isArray(item.value.value) ? item.value.value[index] : undefined);

const setRangeAt = (index: 0 | 1, v: unknown) => {
  const next: unknown[] = Array.isArray(item.value.value) ? [...item.value.value] : [undefined, undefined];
  next[index] = v;
  patch({ value: next });
};
</script>

<style scoped lang="scss">
.cg-item {
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;

  & + & {
    margin-top: 6px;
  }
}

.cg-item-line {
  display: flex;
  gap: 6px;
  align-items: center;
}

.cg-item-value {
  margin-top: 6px;
}

.cg-field {
  flex: 1 1 auto;
  min-width: 0;
}

.cg-operator {
  flex: 0 0 92px;
}

.cg-value-type {
  flex: 0 0 auto;
}

.cg-range-sep {
  flex: 0 0 auto;
  color: var(--el-text-color-secondary);
}

.cg-item-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.cg-item-tip-warn {
  color: var(--el-color-warning);
}
</style>

<!-- 字段下拉选项渲染在 body 弹层中，scoped 样式需顶层规则 -->
<style lang="scss">
.cg-field-option {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;

  .cg-field-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cg-field-type {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.cg-op-warn {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-color-warning);
}
</style>
