<template>
  <div :class="['tree-select-wrapper', { 'is-design': mode === 'design' }]">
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
      <el-tree-select
        ref="treeSelectRef"
        v-bind="bindProps"
        v-on="eventHandlers"
        :data="treeData"
        :model-value="modelValue"
        @update:model-value="$emit('update:modelValue', $event)"
      />
    </el-form-item>
    <el-tree-select
      v-else
      ref="treeSelectRef"
      v-bind="bindProps"
      v-on="eventHandlers"
      :style="style"
      :data="treeData"
      :model-value="modelValue"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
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

// 解析树形静态数据，兼容 JSON 字符串与对象/数组
const staticTreeData = computed(() => {
  const data = props.schema.props?.data;
  if (!data) return [];
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return [];
    }
  }
  return data;
});

const treeSelectRef = ref();

const {
  options: apiTreeOptions,
  planRows,
  planMeta,
  searchPlan,
  loadPlanChildren
} = useOptionsApi(() => props.schema, "TreeSelect", "data", true, "TREE", () => props.modelValue);

/** 选项来自查询方案 */
const isPlan = computed(() => props.schema.props?.optionsDataSource === "queryPlan");
/** 层级方案 + 逐级加载（树由 load 按层构建，不走 data） */
const isPlanLazy = computed(() => isPlan.value && planMeta.value.loadMode === "LAZY");

// 最终树形数据
const treeData = computed(() => {
  const ds = props.schema.props?.optionsDataSource;
  if (ds === "api" || ds === "dict") return apiTreeOptions.value;
  if (ds === "queryPlan") return isPlanLazy.value ? [] : apiTreeOptions.value;
  return staticTreeData.value;
});

/** 方案行转树节点：仅 hasChildren 明确为 false 时才视为叶子 */
function toTreeNodes(rows: BizDataLookupItem[] = []) {
  return rows.map(row => ({ ...row, leaf: row.hasChildren === false }));
}

/** 逐级加载：根层用首拉结果，其余按父节点取下一层 */
async function loadPlanTree(node: any, resolve: (rows: any[]) => void) {
  if (!node || node.level === 0) {
    resolve(toTreeNodes(planRows.value));
    return;
  }
  const children = await loadPlanChildren(node.data?.value ?? node.value);
  resolve(toTreeNodes(children));
}

// 关键字搜索：输入防抖后请求后端跨层匹配，返回的裁剪树整体替换根层
let planFilterSeq = 0;
let planFilterTimer: ReturnType<typeof setTimeout> | null = null;
let planFilterResolvers: Array<() => void> = [];

function debouncePlanFilter() {
  return new Promise<void>(resolve => {
    planFilterResolvers.push(resolve);
    if (planFilterTimer) clearTimeout(planFilterTimer);
    planFilterTimer = setTimeout(() => {
      planFilterTimer = null;
      const pending = planFilterResolvers;
      planFilterResolvers = [];
      pending.forEach(fn => fn());
    }, 300);
  });
}

/** 把搜索/根层结果写回树实例（el-tree-select 暴露 treeRef 供直接更新） */
function applyPlanTree(rows: BizDataLookupItem[]) {
  const store = treeSelectRef.value?.treeRef?.store;
  store?.setData(toTreeNodes(rows));
}

/** 最近一次已完成的搜索关键字（初始空关键字对应首拉的根层，避免重复请求） */
let planLastSearchText: string | null = "";
/** 同一批节点过滤只登记一次搜索 */
let planSearchQueued = false;

async function schedulePlanSearch(text: string) {
  if (text === planLastSearchText) return;
  const seq = ++planFilterSeq;
  await debouncePlanFilter();
  if (seq !== planFilterSeq) return;
  const rows = await searchPlan(text);
  if (seq !== planFilterSeq) return;
  planLastSearchText = text;
  applyPlanTree(rows);
}

/** 自定义过滤：逐级模式下同时触发后端跨层搜索（本地只过滤已加载节点） */
function filterPlanNode(value: string, data: any) {
  const text = String(value ?? "").trim();
  if (planMeta.value.keywordEnabled && !planSearchQueued) {
    planSearchQueued = true;
    // 过滤会同步遍历全部节点，复位放到微任务，保证每批只发一次搜索
    queueMicrotask(() => {
      planSearchQueued = false;
    });
    schedulePlanSearch(text);
  }
  if (!text) return true;
  return String(data?.label ?? "").toLowerCase().includes(text.toLowerCase());
}

/** 搜索框输入钩子：本地过滤已加载节点 + 防抖远程搜索 */
function planRemoteMethod(keyword: string) {
  treeSelectRef.value?.filter?.(String(keyword ?? ""));
}

onBeforeUnmount(() => {
  if (planFilterTimer) clearTimeout(planFilterTimer);
});

const bindProps = computed(() => {
  const {
    data: _data,
    readonly: _readonly,
    optionsDataSource: _ds,
    optionsApiId: _apiId,
    optionsDataField: _df,
    dictId: _dictId,
    queryPlanId: _qpId,
    queryPlanModelId: _qpModelId,
    title: _title,
    ...rest
  } = componentProps.value;
  rest.disabled = rest.disabled || _readonly;
  if (isPlanLazy.value) {
    rest.lazy = true;
    rest.load = loadPlanTree;
    if (planMeta.value.keywordEnabled) {
      rest.filterable = true;
      rest.filterMethod = planRemoteMethod;
      rest.filterNodeMethod = filterPlanNode;
      rest.highlightCurrent = true;
    }
  } else if (isPlan.value && planMeta.value.keywordEnabled) {
    // 全量方案：内置过滤即可按关键字筛选项
    rest.filterable = true;
  }
  return rest;
});
</script>

<style scoped>
:deep(.el-form-item) {
  position: relative;
}

.tree-select-wrapper.is-design {
  pointer-events: none;
}
</style>
