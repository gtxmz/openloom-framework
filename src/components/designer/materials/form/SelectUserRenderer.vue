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
    <div class="select-user-wrapper" :class="{ 'is-design': isDesign }">
      <SelectUser
        v-model="modelValueInner"
        :limit="selectUserLimit"
        :placeholder="placeholder"
        :disabled="disabled"
        :comp-id="compId"
        :api-url="apiUrl"
        :allow-disabled-user="allowDisabledUser"
        :max-collapse-tags="maxCollapseTags"
        :dept-ids="deptIds"
        :post-ids="postIds"
        :include-sub="includeSub"
        @on-selected="onSelected"
      />
    </div>
  </el-form-item>
  <div v-else class="select-user-wrapper" :class="{ 'is-design': isDesign }">
    <SelectUser
      v-model="modelValueInner"
      :limit="selectUserLimit"
      :placeholder="placeholder"
      :disabled="disabled"
      :comp-id="compId"
      :api-url="apiUrl"
      :allow-disabled-user="allowDisabledUser"
      :max-collapse-tags="maxCollapseTags"
      :dept-ids="deptIds"
      :post-ids="postIds"
      :include-sub="includeSub"
      :style="style"
      @on-selected="onSelected"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";
import SelectUser from "@/components/SelectUser/index.vue";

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

const selectUserLimit = computed(() => p.value.limit ?? 1);
const placeholder = computed(() => p.value.placeholder ?? "点击图标或输入工号/姓名筛选");
const isDesign = computed(() => props.mode === "design");
const disabled = computed(() => (p.value.disabled || p.value.readonly) ?? false);
const compId = computed(() => p.value.compId ?? "");
const apiUrl = computed(() => p.value.apiUrl ?? "");
const allowDisabledUser = computed(() => p.value.allowDisabledUser ?? false);
const maxCollapseTags = computed(() => p.value.maxCollapseTags ?? 1);
const deptIds = computed(() => (p.value.enableFilter ? (p.value.deptIds ?? []) : []));
const postIds = computed(() => (p.value.enableFilter ? (p.value.postIds ?? []) : []));
const includeSub = computed(() => (p.value.enableFilter ? (p.value.includeSub ?? true) : true));

const modelValueInner = computed({
  get() {
    return props.modelValue;
  },
  set(val: any) {
    emit("update:modelValue", val);
  }
});

function onSelected(list: any[]) {
  props.eventHandlers?.onSelected?.(list);
}
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}

.select-user-wrapper {
  width: 100%;

  :deep(.el-select) {
    width: 100%;
  }
}

.select-user-wrapper.is-design {
  pointer-events: none;
}
</style>
