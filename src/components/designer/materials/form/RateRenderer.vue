<template>
  <el-form-item
    v-if="schema.input"
    :label-width="formLabelWidth"
    :prop="schema.field"
    :required="formRequired"
    :rules="formRules"
    :style="style"
  >
    <template #label>
      <FormItemLabelRenderer
        :label-children="labelChildren"
        :has-label-children="hasLabelChildren"
        :label="formLabel"
        :form-size="formSize"
        :required="required"
        :mode="mode"
        :style="style"
        :show-label="showLabel"
        @update:label-children="onLabelChildrenUpdate"
      />
    </template>
    <div class="rate-wrapper" :style="textColorStyle">
      <el-rate
        ref="rateRef"
        v-bind="bindProps"
        v-on="eventHandlers"
        :model-value="modelValue"
        @update:model-value="$emit('update:modelValue', $event)"
      />
    </div>
  </el-form-item>
  <div v-else class="rate-wrapper" :style="textColorStyle">
    <el-rate
      ref="rateRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :style="style"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, h, ref } from "vue";
import IconValue from "@/components/IconValue/index.vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const {
  formLabel,
  formLabelWidth,
  formSize,
  required,
  formRequired,
  formRules,
  componentProps,
  labelChildren,
  hasLabelChildren,
  onLabelChildrenUpdate,
  showLabel
} = useFormItem(() => props.schema);

const rateRef = ref();

const textColorStyle = computed(() => {
  const color = props.schema.props?.textColor;
  return color ? { "--rate-text-color": color } : {};
});

function setCurrentValue(val: number) {
  rateRef.value?.setCurrentValue(val);
}
function resetCurrentValue() {
  rateRef.value?.resetCurrentValue();
}

defineExpose({ setCurrentValue, resetCurrentValue });

/** 将图标字符串（iconify / 自定义 SVG / Vant）转为 el-rate 可识别的 Vue 组件 */
function toIconComponent(iconStr: string) {
  return iconStr ? () => h(IconValue, { icon: iconStr }) : undefined;
}

// el-rate 不支持 readonly，通过 disabled 实现只读效果
// textColor 非 el-rate 原生属性，需剥离；color1/2/3、icon1/2/3 需合成为 colors/icons 数组
const bindProps = computed(() => {
  const {
    readonly: _readonly,
    textColor: _textColor,
    color1,
    color2,
    color3,
    icon1,
    icon2,
    icon3,
    voidIcon,
    disabledVoidIcon,
    ...rest
  } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  // 将 3 个独立颜色字段合成为 el-rate 所需的 colors 数组
  const hasAnyColor = color1 || color2 || color3;
  if (hasAnyColor) {
    rest.colors = [color1 || "#F7BA2A", color2 || "#F7BA2A", color3 || "#F7BA2A"];
  }
  // 将 3 个独立图标字段合成为 el-rate 所需的 icons 数组（传 Component 类型）
  const hasAnyIcon = icon1 || icon2 || icon3;
  if (hasAnyIcon) {
    const defaultIcon = () => h(IconValue, { icon: "ep:star-filled" });
    rest.icons = [
      toIconComponent(icon1) || defaultIcon,
      toIconComponent(icon2) || defaultIcon,
      toIconComponent(icon3) || defaultIcon
    ];
  }
  // voidIcon / disabledVoidIcon 同样需要转为 Component
  const voidIconComp = toIconComponent(voidIcon);
  if (voidIconComp) rest.voidIcon = voidIconComp;
  const disabledVoidIconComp = toIconComponent(disabledVoidIcon);
  if (disabledVoidIconComp) rest.disabledVoidIcon = disabledVoidIconComp;
  return rest;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}
</style>
