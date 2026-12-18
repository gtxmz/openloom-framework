<template>
  <div class="number-range-container">
    <div :id="usePrepend ? 'prepend' : ''" :class="{ 'slot-default': slotStyle === 'default', 'slot-pend ': usePrepend }">
      <slot name="prepend">
        <!-- 前缀插槽 -->
      </slot>
    </div>
    <div
      :class="{
        'is-disabled': disabled,
        'is-focus': isFocus,
        'number-range-left-border-radius-0': usePrepend,
        'number-range-right-border-radius-0': useAppend
      }"
      class="number-range"
      @mouseenter="handleMouseEnter"
      @mouseleave="handleMouseLeave"
    >
      <el-input-number
        v-model="minValue_"
        :controls="false"
        :disabled="disabled"
        v-bind="$attrs"
        @blur="handleBlur"
        @change="handleChangeMinValue"
        @focus="handleFocus"
      />
      <div class="to">
        <span>{{ to }}</span>
      </div>
      <el-input-number
        v-model="maxValue_"
        :controls="false"
        :disabled="disabled"
        v-bind="$attrs"
        @blur="handleBlur"
        @change="handleChangeMaxValue"
        @focus="handleFocus"
      />
      <span class="el-input__suffix">
        <span v-show="clearable && hovering && (minValue_ || maxValue_)" class="el-input__suffix-inner">
          <i class="el-icon el-input__icon el-input__clear" @click="clear()">
            <circle-close />
          </i>
        </span>
      </span>
    </div>
    <div :id="useAppend ? 'append' : ''" :class="{ 'slot-default': slotStyle === 'default', 'slot-pend ': useAppend }">
      <slot name="append">
        <!-- 后缀插槽 -->
      </slot>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { computed, ref, useSlots } from "vue";

const props = defineProps({
  modelValue: {
    type: Array,
    default: () => [undefined, undefined] // 调用时使用v-model="[min,max]" 绑定
  },
  minValue: {
    type: Number,
    default: undefined // 调用时使用v-model:min-value="" 绑定多个v-model
  },
  maxValue: {
    type: Number,
    default: undefined // 调用时使用v-model:max-value="" 绑定多个v-model
  },
  // 是否禁用
  disabled: {
    type: Boolean,
    default: false
  },
  to: {
    type: String,
    default: "至"
  },
  clearable: {
    type: Boolean,
    default: false
  },
  // 精度参数 -保留小数位数
  precision: {
    type: Number,
    default: 0,
    validator(val: number) {
      return val >= 0 && val === parseInt(String(val), 10);
    }
  },
  // 限制取值范围
  valueRange: {
    type: Array,
    default: () => [],
    validator(val: number[]) {
      if (val && val.length > 0) {
        if (val.length !== 2) {
          throw new Error("请传入长度为2的Number数组");
        }
        if (typeof val[0] !== "number" || typeof val[1] !== "number") {
          throw new Error("取值范围只接受Number类型,请确认");
        }
        if (val[1] < val[0]) {
          throw new Error("valueRange格式须为[最小值,最大值],请确认");
        }
      }
      return true;
    }
  },
  // 插槽样式
  slotStyle: {
    type: String, // default --异色背景 |  plain--无背景色
    default: "default"
  }
});

const emit = defineEmits(["update:modelValue", "update:minValue", "update:maxValue", "change"]);
//鼠标是否移入
const hovering = ref(false);
const minValue_ = computed({
  get() {
    if (props.modelValue[0] === 0) {
      return 0;
    }
    return props.minValue || (props.modelValue[0] as number | undefined) || undefined;
  },
  set(value) {
    emit("update:minValue", value);
    emit("update:modelValue", [value, maxValue_.value]);
  }
});

const maxValue_ = computed({
  get() {
    if (props.modelValue[1] === 0) {
      return 0;
    }
    return props.maxValue || (props.modelValue[1] as number | undefined) || undefined;
  },
  set(value) {
    emit("update:maxValue", value);
    emit("update:modelValue", [minValue_.value, value]);
  }
});

const handleChangeMinValue = (currentValue: number | undefined) => {
  if (currentValue === void 0 || currentValue === null) {
    updateValue(currentValue, Number(maxValue_.value));
    return;
  }
  // 非数字空返回null
  if (isNaN(currentValue)) {
    emit("update:minValue", null);
    return;
  }
  // 初始化数字精度
  const newMinValue = currentValue === void 0 ? currentValue : parsePrecision(currentValue, props.precision);
  // min > max 交换min max
  if (maxValue_.value !== void 0 && parseFloat(String(newMinValue)) > parseFloat(String(maxValue_.value))) {
    // 取值范围判定
    const { min, max } = decideValueRange(Number(maxValue_.value), newMinValue);
    // 更新绑定值
    updateValue(min, max);
  } else {
    // 取值范围判定
    const { min, max } = decideValueRange(newMinValue, Number(maxValue_.value));
    // 更新绑定值
    updateValue(min, max);
  }
};

const handleChangeMaxValue = (currentValue: number | undefined) => {
  if (currentValue === void 0 || currentValue === null) {
    updateValue(Number(minValue_.value), currentValue);
    return;
  }
  // 非数字空返回null
  if (isNaN(currentValue)) {
    emit("update:maxValue", null);
    return;
  }
  // 初始化数字精度
  const newMaxValue = parsePrecision(currentValue, props.precision);
  // max < min 交换min max
  if (minValue_.value !== void 0 && parseFloat(String(newMaxValue)) < parseFloat(String(minValue_.value))) {
    // 取值范围判定
    const { min, max } = decideValueRange(newMaxValue, Number(minValue_.value));
    // 更新绑定值
    updateValue(min, max);
  } else {
    // 取值范围判定
    const { min, max } = decideValueRange(Number(minValue_.value), newMaxValue);
    // 更新绑定值
    updateValue(min, max);
  }
};

// 更新数据
const updateValue = (min: number | undefined | null, max: number | undefined | null) => {
  emit("update:minValue", min);
  emit("update:maxValue", max);
  emit("update:modelValue", [min, max]);
  emit("change", { min, max });
};

// 取值范围判定
const decideValueRange = (min: number | undefined | null, max: number | undefined | null) => {
  if (min === void 0 || min === null || max === void 0 || max === null) {
    return { min, max };
  }
  if (props.valueRange && props.valueRange.length > 0) {
    // @ts-ignore
    min = min < props.valueRange[0] ? props.valueRange[0] : min > props.valueRange[1] ? props.valueRange[1] : min;
    // @ts-ignore
    max = max > props.valueRange[1] ? props.valueRange[1] : max;
  }
  return { min, max };
};

// input焦点事件
const isFocus = ref();

const handleFocus = () => {
  isFocus.value = true;
};

const handleBlur = () => {
  isFocus.value = false;
};
//鼠标移出
const handleMouseLeave = () => {
  hovering.value = false;
};
//鼠标移入
const handleMouseEnter = () => {
  hovering.value = true;
};
const clear = () => {
  emit("update:minValue", undefined);
  emit("update:maxValue", undefined);
  emit("update:modelValue", undefined);
};
// 处理数字精度
const parsePrecision = (number: number, precision = 0) => {
  return parseFloat(String(Math.round(number * Math.pow(10, precision)) / Math.pow(10, precision)));
};

// 判断插槽是否被使用
// 组件外部使用时插入了
// <template #插槽名 >
// </template>
// 无论template标签内是否插入了内容，均视为已使用该插槽
const slots = useSlots();
const usePrepend = computed(() => {
  // 前缀插槽
  return !!(slots && slots.prepend);
});
const useAppend = computed(() => {
  // 后缀插槽
  return !!(slots && slots.append);
});
</script>
<style lang="scss" scoped>
.number-range-container {
  display: flex;
  height: auto;

  .slot-pend {
    color: var(--el-color-info);
    white-space: nowrap;
    border-radius: var(--el-input-border-radius, var(--el-border-radius-base));
  }

  #prepend {
    padding: 0 20px;
    border-right: 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
    box-shadow:
      1px 0 0 0 var(--el-input-border-color, var(--el-border-color)) inset,
      0 1px 0 0 var(--el-input-border-color, var(--el-border-color)) inset,
      0 -1px 0 0 var(--el-input-border-color, var(--el-border-color)) inset;
  }

  #append {
    padding: 0 15px;
    border-left: 0;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
    box-shadow:
      0 1px 0 0 var(--el-input-border-color, var(--el-border-color)) inset,
      0 -1px 0 0 var(--el-input-border-color, var(--el-border-color)) inset,
      -1px 0 0 0 var(--el-input-border-color, var(--el-border-color)) inset;
  }

  .slot-default {
    background-color: var(--el-fill-color-light);
  }

  .number-range-left-border-radius-0 {
    border-top-left-radius: 0 !important;
    border-bottom-left-radius: 0 !important;
  }

  .number-range-right-border-radius-0 {
    border-top-right-radius: 0 !important;
    border-bottom-right-radius: 0 !important;
  }

  .number-range {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    width: 100%;
    padding: 0 11px;
    overflow: hidden;
    color: var(--el-input-text-color, var(--el-text-color-regular));
    background-color: var(--el-bg-color) !important;
    border-radius: var(--el-input-border-radius, var(--el-border-radius-base));
    box-shadow: 0 0 0 1px var(--el-input-border-color, var(--el-border-color)) inset;
    transition: var(--el-transition-box-shadow);
    transform: translate3d(0, 0, 0);

    .to {
      height: auto;
    }
  }

  .is-focus {
    box-shadow: 0 0 0 1px var(--el-color-primary) inset !important;
    transition: all 0.3s;
  }

  .is-disabled {
    color: var(--el-input-text-color, var(--el-text-color-regular));
    cursor: not-allowed;
    background-color: var(--el-input-bg-color);

    .to {
      height: calc(100% - 3px);
      background-color: var(--el-fill-color-light) !important;
    }
  }
}

:deep(.el-input) {
  border: none;
}

:deep(.el-input__wrapper) {
  padding: 0 15px;
  margin: 0;
  background-color: transparent;
  border: none !important;
  box-shadow: none !important;

  &.is-focus {
    border: none !important;
    box-shadow: none !important;
  }
}

.el-input__clear {
  cursor: pointer;
}

.el-input__suffix {
  width: 22px;
  height: auto;
}
</style>
