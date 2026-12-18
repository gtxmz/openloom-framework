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
    <!-- 数据字典统一按平面下拉展示（树形字典平铺全部项） -->
    <el-select
      ref="selectRef"
      v-bind="selectProps"
      v-on="eventHandlers"
      :model-value="modelValue"
      @update:model-value="onSelectUpdate"
    >
      <el-option
        v-for="opt in options"
        :key="opt.value"
        :label="opt.label"
        :value="opt.value"
        :disabled="!!opt.disabled"
      />
      <!-- 查询方案分页加载：下拉底部提供「加载更多」 -->
      <template v-if="isPlanPaged" #footer>
        <div class="select-load-more">
          <el-button link type="primary" size="small" :loading="planLoading" :disabled="!planHasMore" @click="loadMorePlan">
            {{ planHasMore ? "加载更多" : "已加载全部" }}
          </el-button>
        </div>
      </template>
    </el-select>
  </el-form-item>
  <el-select
    v-else
    ref="selectRef"
    v-bind="selectProps"
    v-on="eventHandlers"
    :style="style"
    :model-value="modelValue"
    @update:model-value="onSelectUpdate"
  >
    <el-option v-for="opt in options" :key="opt.value" :label="opt.label" :value="opt.value" :disabled="!!opt.disabled" />
    <template v-if="isPlanPaged" #footer>
      <div class="select-load-more">
        <el-button link type="primary" size="small" :loading="planLoading" :disabled="!planHasMore" @click="loadMorePlan">
          {{ planHasMore ? "加载更多" : "已加载全部" }}
        </el-button>
      </div>
    </template>
  </el-select>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { ComponentSchema } from "../../types";
import { useFormItem } from "../useFormItem";
import { useOptionsApi } from "../useOptionsApi";
import FormItemLabelRenderer from "../FormItemLabelRenderer.vue";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const selectRef = ref();

function focus() {
  selectRef.value?.focus();
}
function blur() {
  selectRef.value?.blur();
}
const selectedLabel = () => selectRef.value?.selectedLabel;

defineExpose({ focus, blur, selectedLabel });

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

const { options, planLoading, planHasMore, planMeta, searchPlan, loadMorePlan } = useOptionsApi(
  () => props.schema,
  "Select",
  "options",
  false,
  "FLAT",
  () => props.modelValue
);

/** 是否接入查询方案数据源 */
const isPlan = computed(() => componentProps.value.optionsDataSource === "queryPlan");
/** 关键字分页：下拉改为远程搜索 + 底部加载更多 */
const isPlanPaged = computed(() => isPlan.value && planMeta.value.loadMode === "PAGED");

function onSelectUpdate(val: any) {
  emit("update:modelValue", val);
}

const selectProps = computed(() => {
  const {
    options: _opts,
    readonly: _readonly,
    optionsDataSource: _ds,
    optionsApiId: _apiId,
    optionsDataField: _df,
    queryPlanId: _planId,
    queryPlanModelId: _planModelId,
    dictId: _dictId,
    ...rest
  } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  if (isPlanPaged.value) {
    // 分页加载由用户输入触发，必须开启远程搜索
    rest.remote = true;
    rest["remote-method"] = searchPlan;
    rest.filterable = true;
    rest.loading = planLoading.value;
    rest.remoteShowSuffix = true;
  } else if (isPlan.value && planMeta.value.keywordEnabled) {
    // 一次全量且方案声明了关键字：允许组件本地过滤
    rest.filterable = true;
  }
  return rest;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}

.select-load-more {
  display: flex;
  justify-content: center;
  padding: 4px 0;
}
</style>
