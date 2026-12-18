<template>
  <van-field
    v-bind="requiredAttrs"
    :label="schema.label"
    :name="schema.field"
    :style="rootStyle"
    :class="{ 'openloom-perm-readonly': permReadonly }"
  >
    <template #input>
      <van-checkbox-group
        :model-value="modelValue || []"
        :direction="direction"
        :max="schema.props?.max"
        :min="schema.props?.min"
        :disabled="isBlocked"
        @update:model-value="$emit('update:modelValue', $event)"
      >
        <div
          v-for="opt in options"
          :key="opt.value"
          class="checkbox-option"
          :class="{ 'checkbox-option--horizontal': direction === 'horizontal' }"
        >
          <van-checkbox
            :name="opt.value"
            :shape="schema.props?.shape || 'round'"
            :icon-size="schema.props?.iconSize"
            :checked-color="schema.props?.checkedColor"
            :label-position="schema.props?.labelPosition"
            :label-disabled="!!schema.props?.labelDisabled"
            :disabled="isBlocked || !!opt.disabled"
          >
            {{ opt.label }}
          </van-checkbox>
        </div>
      </van-checkbox-group>
    </template>
  </van-field>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import type { ComponentSchema } from "../../types";
import { FORM_DISABLED_KEY } from "./formContext";
import { buildRequiredAttrs } from "./fieldRules";
import { isPermReadonly } from "./permReadonly";
import { useOptionsApi } from "../useOptionsApi";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// disable interaction in design mode (canvas shows style only, click selects component)
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

/** 必填星号与行内校验（点击类字段用 onChange，避免失焦即报错） */
const requiredAttrs = computed(() => buildRequiredAttrs(props.schema, { rules: true, trigger: "onChange" }));

defineEmits(["update:modelValue"]);

const formDisabled = inject(
  FORM_DISABLED_KEY,
  computed(() => false)
);

/** 权限只读：checkbox 只有禁用能力，置 disabled 保证不可勾选，外观由只读皮肤还原 */
const permReadonly = computed(() => isPermReadonly(props.schema.props, formDisabled.value));
const isBlocked = computed(() => permReadonly.value || props.schema.props?.disabled === true || formDisabled.value);

const { options } = useOptionsApi(() => props.schema, "Checkbox", "options", false, "FLAT", () => props.modelValue);

// 排列方向：vertical 垂直（默认）/ horizontal 水平
const direction = computed(() => props.schema.props?.direction || "vertical");
</script>

<style scoped>
.checkbox-option {
  /* Vant 垂直排列的选项之间无任何间距，此处补齐上下空档（与官网搭配单元格展示的间隔一致） */
  margin-bottom: 8px;
}
.checkbox-option:last-child {
  margin-bottom: 0;
}
/* 水平排列时右侧间距 + 下外边距 8px（选项多换行后行与行之间保持间隔），最后一个无右侧间距 */
.checkbox-option--horizontal {
  display: inline-block;
  margin-bottom: 8px;
  margin-right: 8px;
}
.checkbox-option--horizontal:last-child {
  margin-right: 0;
}
</style>
