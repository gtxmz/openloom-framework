<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="apiConfig().getList">
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope: { selectedListIds: string[]; isSelected: boolean }">
        <el-button v-auth="PERMS.API_CONFIG_EDIT" circle plain type="primary" @click="openDialog()">
          <Icon icon="mdi:web-plus" width="20" />
        </el-button>
        <el-popconfirm title="确定删除选中的接口？" width="200" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.API_CONFIG_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
        <el-tooltip :enterable="false" content="API客户端配置" effect="dark" placement="top">
          <el-button
            v-auth="PERMS.API_CONFIG_CLIENT_EDIT"
            circle
            class="ml12"
            plain
            type="warning"
            @click="apiClientListRef?.open()"
          >
            <Icon icon="carbon:cloud-satellite-config" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope: { row: ApiConfig }">
        <el-button
          v-auth="PERMS.API_CONFIG_LIST"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="openDialog('view', scope.row)"
        />
        <el-button
          v-auth="PERMS.API_CONFIG_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除接口[${scope.row.name}]？`"
          width="200"
          @confirm="batchDelete([scope.row.id!])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button
                v-auth="PERMS.API_CONFIG_DELETE"
                :disabled="!scope.row.deletable"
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
    <ApiConfigDialog ref="apiConfigDialogRef" @on-data-change="reload" />
    <ApiClientList ref="apiClientListRef" @on-data-change="reloadClientList" />
  </div>
</template>
<script lang="ts" setup>
import { apiConfig } from "@/api/modules/system/apiconfig";
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import ApiConfigDialog from "./apiconfigDialog.vue";
import ApiClientList from "./apiClientList.vue";
import { ElMessage } from "element-plus";

const proTableRef = ref<ProTableInstance>();
const apiConfigDialogRef = ref<InstanceType<typeof ApiConfigDialog>>();
const apiClientListRef = ref<InstanceType<typeof ApiClientList>>();
const columns = reactive<ColumnProps<ApiConfig>[]>([
  { type: "selection", fixed: "left", width: 50 },
  {
    prop: "code",
    label: "接口编码",
    width: 200,
    sortable: true,
    search: { el: "input" },
    changeSortable: true
  },
  {
    prop: "name",
    label: "接口名称",
    width: 250,
    sortable: true,
    search: { el: "input" },
    changeSortable: true
  },
  {
    prop: "url",
    label: "接口地址",
    minWidth: 120,
    sortable: false,
    search: { el: "input" },
    changeSortable: false
  },
  {
    prop: "method",
    label: "请求方法",
    width: 120,
    sortable: false,
    search: { el: "select" },
    enum: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
      { label: "PUT", value: "PUT" },
      { label: "DELETE", value: "DELETE" },
      { label: "OPTIONS", value: "OPTIONS" },
      { label: "HEAD", value: "HEAD" },
      { label: "PATCH", value: "PATCH" }
    ],
    changeSortable: false
  },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
const deletingId = ref("");
const clientList = ref<SimpleApiClient[]>([]);
//打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: ApiConfig = {} as ApiConfig) => {
  apiConfigDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    },
    clientList: clientList.value
  });
};
const reload = () => {
  proTableRef.value?.getTableList();
};
const batchDelete = (ids: string[]) => {
  apiConfig()
    .deleteConfig(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    });
};
const reloadClientList = () => {
  apiConfig()
    .getSimpleClientList()
    .then(res => {
      clientList.value = res.data;
    });
};
onMounted(() => {
  reloadClientList();
});
</script>
<style lang="scss" scoped></style>
