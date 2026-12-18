<template>
  <el-select
    v-model="modelValue"
    v-loading="loading"
    :multiple="multiple"
    :filterable="true"
    :clearable="true"
    :collapse-tags="true"
    :collapse-tags-tooltip="true"
    :max-collapse-tags="maxCollapseTags"
    :disabled="disabled"
    :placeholder="placeholder"
    :multiple-limit="limit"
    @update:model-value="onModelUpdate"
  >
    <el-option v-for="item in roleList" :key="item.id" :label="item.name" :value="valueField === 'code' ? item.code : item.id" />
  </el-select>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { roleApi } from "@/api/modules/platform/role";
import { SimpleRoleType } from "@/typings/platform/role";

const modelValue = defineModel<string | string[]>();

const {
  limit = 1,
  placeholder = "请选择角色",
  disabled = false,
  maxCollapseTags = 1,
  valueField = "id"
} = defineProps<{
  /** 最大可选数量，1为单选（值为所选字段的字符串），大于1为多选（值为所选字段的字符串数组） */
  limit?: number;
  /** 占位提示 */
  placeholder?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 多选时最大折叠标签数 */
  maxCollapseTags?: number;
  /**
   * 取值字段：
   * id=角色主键（缺省，适用于平台内按本地数据引用）；
   * code=角色编码（适用于工作流等需要与环境无关的业务键引用的场景）
   */
  valueField?: "id" | "code";
}>();

const multiple = computed(() => limit > 1);
const loading = ref(false);
const roleList = ref<SimpleRoleType[]>([]);

/** 拦截 el-select 的 v-model 更新，将 null/undefined 规范化为空字符串或空数组 */
const onModelUpdate = (val: string | string[] | null | undefined) => {
  if (val === null || val === undefined) {
    modelValue.value = multiple.value ? [] : "";
  }
};

/** 加载角色列表数据 */
async function fetchRoleList() {
  loading.value = true;
  try {
    const res = await roleApi().getSimpleRoleList();
    roleList.value = res.data ?? [];
  } catch {
    roleList.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  fetchRoleList();
});
</script>

<style scoped>
:deep(.el-select) {
  width: 100%;
}
</style>
