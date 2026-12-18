<template>
  <el-dialog
    v-model="show"
    :close-on-click-modal="false"
    body-class="dialog-body"
    destroy-on-close
    draggable
    title="API客户端列表"
    width="930px"
  >
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="apiConfig().getClientList"
      :show-search="false"
      :toolButton="['refresh']"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope">
        <el-button v-auth="PERMS.API_CONFIG_CLIENT_EDIT" circle plain type="primary" @click="openDialog()">
          <Icon icon="mdi:web-plus" width="20" />
        </el-button>
        <el-popconfirm title="确定删除选中的客户端？" width="200" @confirm="deleteClient(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.API_CONFIG_CLIENT_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button
          v-auth="PERMS.API_CONFIG_CLIENT_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除客户端[${scope.row.name}]？`"
          width="200"
          @confirm="deleteClient([scope.row.id])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button
                v-auth="PERMS.API_CONFIG_CLIENT_DELETE"
                :loading="deletingId === scope.row.id"
                icon="Delete"
                link
                type="danger"
              />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <template #footer>
      <span class="dialog-footer">
        <el-button type="primary" @click="close">确 认</el-button>
      </span>
    </template>
  </el-dialog>
  <ApiClientDialog ref="apiClientDialogRef" @onDataChange="reload()" />
</template>
<script lang="tsx" setup>
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { apiConfig } from "@/api/modules/system/apiconfig";
import { Icon } from "@iconify/vue/offline";
import ApiClientDialog from "./apiClientDialog.vue";
import { ElMessage } from "element-plus";

const proTableRef = ref<ProTableInstance>();
const apiClientDialogRef = ref<InstanceType<typeof ApiClientDialog>>();
const columns = reactive<ColumnProps<ApiClient>[]>([
  { type: "selection", fixed: "left", width: 50 },
  {
    prop: "name",
    minWidth: 140,
    label: "名称",
    search: { el: "input" }
  },
  {
    prop: "ignoreSsl",
    label: "不校验SSL",
    minWidth: 120,
    render: scope => {
      return <el-switch model-value={scope.row.ignoreSsl} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "connectTimeout",
    label: "连接超时(秒)",
    minWidth: 120
  },
  {
    prop: "writeTimeout",
    label: "写超时(秒)",
    minWidth: 120
  },
  {
    prop: "readTimeout",
    label: "读超时(秒)",
    minWidth: 120
  },
  {
    prop: "callTimeout",
    label: "总超时(秒)",
    minWidth: 120
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
const deletingId = ref("");
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const show = ref(false);
const open = () => {
  show.value = true;
};
const close = () => {
  show.value = false;
};
const deleteClient = async (ids: string[]) => {
  apiConfig()
    .deleteClient(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
      emits("onDataChange");
    })
    .catch(() => {});
};
const openDialog = (mode: OpenDialogType = "add", row: ApiClient = {} as ApiClient) => {
  apiClientDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    }
  });
};
const reload = () => {
  proTableRef.value?.getTableList();
  emits("onDataChange");
};
defineExpose({
  open
});
</script>
<style lang="scss" scoped></style>
