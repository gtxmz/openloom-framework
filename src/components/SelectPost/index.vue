<template>
  <el-tree-select
    v-model="modelValue"
    v-loading="loading"
    :data="treeData"
    :multiple="multiple"
    :filterable="true"
    :clearable="true"
    :check-strictly="true"
    :collapse-tags="true"
    :collapse-tags-tooltip="true"
    :max-collapse-tags="maxCollapseTags"
    :disabled="disabled"
    :placeholder="placeholder"
    :multiple-limit="multipleLimit"
    :render-after-expand="true"
    :node-key="valueField"
    :props="{ label: 'name', children: 'children', disabled: 'disabled' }"
  />
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { postApi } from "@/api/modules/platform/post";

const modelValue = defineModel<string | string[]>({ default: "" });

const {
  multiple = false,
  multipleLimit = 0,
  placeholder = "请选择岗位",
  disabled = false,
  maxCollapseTags = 1,
  compId = undefined,
  valueField = "id"
} = defineProps<{
  /** 是否多选 */
  multiple?: boolean;
  /** 多选时最大可选数量，0表示不限制 */
  multipleLimit?: number;
  /** 占位提示 */
  placeholder?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 最大折叠标签数 */
  maxCollapseTags?: number;
  /** 公司ID，一般不用设置，使用当前的 */
  compId?: string;
  /**
   * 取值字段：
   * id=岗位主键（缺省，适用于平台内按本地数据引用）；
   * code=岗位编码（适用于工作流等需要与环境无关的业务键引用的场景，依赖树接口返回 code）
   */
  valueField?: "id" | "code";
}>();

const loading = ref(false);
const treeData = ref<SimpleTreeType[]>([]);

/** 加载岗位树数据 */
async function fetchPostTree() {
  loading.value = true;
  try {
    const res = await postApi().getSimpleTree(compId);
    treeData.value = res.data ?? [];
  } catch {
    treeData.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  fetchPostTree();
});
</script>

<style scoped>
:deep(.el-tree-select) {
  width: 100%;
}
</style>
