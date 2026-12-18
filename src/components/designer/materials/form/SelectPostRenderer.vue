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
    <div class="select-post-wrapper" :class="{ 'is-design': isDesign }">
      <SelectPost
        v-model="modelValueInner"
        :multiple="isMultiple"
        :multiple-limit="multipleLimit"
        :placeholder="placeholder"
        :disabled="disabled"
        :max-collapse-tags="maxCollapseTags"
        @change="onSelected"
      />
    </div>
  </el-form-item>
  <div v-else class="select-post-wrapper" :class="{ 'is-design': isDesign }">
    <SelectPost
      v-model="modelValueInner"
      :multiple="isMultiple"
      :multiple-limit="multipleLimit"
      :placeholder="placeholder"
      :disabled="disabled"
      :max-collapse-tags="maxCollapseTags"
      :style="style"
      @change="onSelected"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
import SelectPost from "@/components/SelectPost/index.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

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

const p = computed(() => componentProps.value);

const isMultiple = computed(() => p.value.multiple ?? false);
const multipleLimit = computed(() => p.value.multipleLimit ?? 0);
const placeholder = computed(() => p.value.placeholder ?? "请选择岗位");
const isDesign = computed(() => props.mode === "design");
const disabled = computed(() => (p.value.disabled || p.value.readonly) ?? false);
const maxCollapseTags = computed(() => p.value.maxCollapseTags ?? 1);

const modelValueInner = computed({
  get() {
    return props.modelValue;
  },
  set(val: any) {
    emit("update:modelValue", val);
  }
});

function onSelected(value: any) {
  props.eventHandlers?.onSelected?.(value);
}
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}

.select-post-wrapper {
  width: 100%;

  :deep(.el-tree-select) {
    width: 100%;
  }
}

.select-post-wrapper.is-design {
  pointer-events: none;
}
</style>
