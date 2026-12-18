<template>
  <el-tab-pane style="width: var(--tabs-Width)">
    <template #label>
      <!--有值时右上角显示红点，表示有筛选条件-->
      <el-badge v-if="props.defaultValue" is-dot>{{ props.title }}</el-badge>
      <span v-else>{{ props.title }}</span>
    </template>
    <!--title由tab来展示，不传递给TreeFilter-->
    <TreeFilter
      :id="props.id"
      :data="props.data"
      :default-value="props.defaultValue"
      :label="props.label"
      :loading="props.loading"
      :multiple="props.multiple"
      :request-api="props.requestApi"
      @change="onChange"
    />
  </el-tab-pane>
</template>
<script lang="ts" setup>
import TreeFilter from "@/components/TreeFilter/index.vue";

interface TreeFilterProps {
  requestApi?: (data?: any) => Promise<any>; // 请求分类数据的 api ==> 非必传
  data?: { [key: string]: any }[]; // 分类数据，如果有分类数据，则不会执行 api 请求 ==> 非必传
  title?: string; // treeFilter 标题 ==> 非必传
  id?: string; // 选择的id ==> 非必传，默认为 “id”
  label?: string; // 显示的label ==> 非必传，默认为 “label”
  multiple?: boolean; // 是否为多选 ==> 非必传，默认为 false
  defaultValue?: any; // 默认选中的值 ==> 非必传
  loading?: boolean;
}

const props = withDefaults(defineProps<TreeFilterProps>(), {
  id: "id",
  label: "name",
  multiple: false,
  loading: false
});
const emit = defineEmits<{
  change: [value: any];
}>();
const onChange = (val: any) => {
  emit("change", val);
};
</script>

<style lang="scss" scoped>
:deep(.filter) {
  margin-right: 0;
  border: 0;
}
</style>
