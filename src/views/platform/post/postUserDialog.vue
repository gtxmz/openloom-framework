<template>
  <el-dialog v-model="showDialog" draggable title="查看用户" width="400px">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :init-param="initParam"
      :pagination="false"
      :request-api="postApi().getUserList"
      :show-search="false"
      :tool-button="false"
    />
  </el-dialog>
</template>
<script lang="tsx" setup>
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { postApi } from "@/api/modules/platform/post";
import { ColumnProps } from "@/components/ProTable/interface";

const initParam = reactive({
  postId: ""
});
const showDialog = ref(false);
const columns = reactive<ColumnProps<UserType>[]>([
  { prop: "account", label: "账号" },
  { prop: "name", label: "用户名" }
]);
const show = (postId: string) => {
  initParam.postId = postId;
  showDialog.value = true;
};
defineExpose({ show });
</script>
<style lang="scss" scoped></style>
