<template>
  <div :class="['cascader-wrapper', { 'is-design': mode === 'design' }]">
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
          :show-label="showLabel"
          :style="style"
          @update:label-children="onLabelChildrenUpdate"
        />
      </template>
      <el-cascader
        ref="cascaderRef"
        v-bind="bindProps"
        v-on="eventHandlers"
        :model-value="modelValue"
        @update:model-value="$emit('update:modelValue', $event)"
      />
    </el-form-item>
    <el-cascader
      ref="cascaderRef"
      v-else
      v-bind="bindProps"
      v-on="eventHandlers"
      :style="style"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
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

const cascaderRef = ref();

function getCheckedNodes() {
  return cascaderRef.value?.getCheckedNodes();
}
function togglePopperVisible(visible?: boolean) {
  cascaderRef.value?.togglePopperVisible(visible);
}
function focus() {
  cascaderRef.value?.focus();
}
function blur() {
  cascaderRef.value?.blur();
}
/** 获取当前选中项的显示文本（封装 el-cascader 的 presentText 属性为函数） */
function presentText(): string {
  return cascaderRef.value?.presentText ?? "";
}

defineExpose({ getCheckedNodes, togglePopperVisible, focus, blur, presentText });

// el-cascader 不支持 readonly，通过 disabled 实现只读效果

const {
  options: cascaderOptions,
  planMeta,
  searchPlan,
  loadPlanChildren
} = useOptionsApi(() => props.schema, "Cascader", "options", true, "TREE", () => props.modelValue);

/** 选项来自查询方案 */
const isPlan = computed(() => componentProps.value.optionsDataSource === "queryPlan");
/** 层级方案 + 逐级加载 */
const isPlanLazy = computed(() => isPlan.value && planMeta.value.loadMode === "LAZY");

/** 方案行转级联节点：仅 hasChildren 明确为 false 时才视为叶子 */
function toCascaderNodes(rows: BizDataLookupItem[] = []) {
  return rows.map(row => ({ ...row, leaf: row.hasChildren === false }));
}

/** 逐级加载：展开节点时取下一层（根层直接用首拉结果） */
async function lazyLoadPlan(node: any, resolve: (rows: any[]) => void) {
  if (!node || node.level === 0) {
    resolve(toCascaderNodes(cascaderOptions.value));
    return;
  }
  const children = await loadPlanChildren(node.value);
  resolve(toCascaderNodes(children));
}

// 关键字搜索：el-cascader 的 before-filter 前已做输入防抖，这里只负责请求后端跨层匹配，
// 返回的裁剪树整体替换选项，建议面板再由内置过滤平铺展示
let planFilterSeq = 0;

/** 过滤前钩子：先让后端按关键字裁剪，再交给内置过滤展示 */
async function beforePlanFilter(value: string) {
  if (!planMeta.value.keywordEnabled) return false;
  const seq = ++planFilterSeq;
  await searchPlan(String(value ?? "").trim());
  return seq === planFilterSeq;
}

/** 关键字已由后端裁剪，内置过滤不再二次剔除 */
function planFilterMethod() {
  return true;
}

const bindProps = computed(() => {
  const {
    readonly: _readonly,
    options: _opts,
    optionsDataSource: _ds,
    optionsApiId: _apiId,
    optionsDataField: _df,
    dictId: _dictId,
    queryPlanId: _qpId,
    queryPlanModelId: _qpModelId,
    ...rest
  } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  rest.options = cascaderOptions.value;
  if (isPlanLazy.value) {
    rest.lazy = true;
    rest.lazyLoad = lazyLoadPlan;
    if (planMeta.value.keywordEnabled) {
      rest.filterable = true;
      rest.filterMethod = planFilterMethod;
      rest.beforeFilter = beforePlanFilter;
    }
  } else if (isPlan.value && planMeta.value.keywordEnabled) {
    // 全量方案：内置过滤即可按关键字筛选项（保留命中项路径）
    rest.filterable = true;
  }
  return rest;
});
</script>

<style scoped>
.cascader-wrapper.is-design {
  pointer-events: none;
}
:deep(.el-form-item) {
  position: relative;
}
:deep(.el-cascader) {
  width: 100%;
}
</style>
