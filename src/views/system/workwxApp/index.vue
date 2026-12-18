<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      generic="WorkwxApp"
      :columns="columns"
      :request-api="workwxAppApi().getList"
      :pagination="false"
    >
      <!-- 表格头部工具栏 -->
      <template #tableHeader>
        <el-tooltip effect="dark" placement="top" content="新增企业微信应用">
          <el-button v-auth="PERMS.WORKWX_APP_EDIT" type="primary" circle plain @click="openDialog('add')">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.WORKWX_APP_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-button
          v-auth="PERMS.WORKWX_APP_DELETE"
          class="minBtn"
          icon="Delete"
          link
          type="danger"
          @click="handleDelete(scope.row)"
        />
      </template>
    </ProTable>

    <WorkwxAppDialog ref="workwxAppDialogRef" @onDataChange="proTableRef?.getTableList()" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { workwxAppApi } from "@/api/modules/system/workwxApp";
import { ElMessage, ElMessageBox } from "element-plus";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import WorkwxAppDialog from "./workwxAppDialog.vue";

defineOptions({ name: "SystemWorkwxApp" });

const proTableRef = ref<ProTableInstance>();
const workwxAppDialogRef = ref<InstanceType<typeof WorkwxAppDialog>>();

const columns = reactive<ColumnProps<WorkwxApp>[]>([
  { prop: "name", label: "应用名称", minWidth: 160 },
  { prop: "corpId", label: "企业ID", minWidth: 200 },
  { prop: "agentId", label: "应用ID", minWidth: 100 },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "fallback",
    label: "默认应用",
    width: 100,
    render: scope => {
      return scope.row.fallback ? <el-tag size="small">默认</el-tag> : <span>--</span>;
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const openDialog = (mode: OpenDialogType, row?: WorkwxApp) => {
  workwxAppDialogRef.value?.acceptParams({
    dialog: { show: true, mode },
    form: row ?? ({} as WorkwxApp)
  });
};

const handleDelete = (row: WorkwxApp) => {
  ElMessageBox.confirm(`确定删除应用「${row.name}」？删除后不可恢复。`, "删除确认", {
    confirmButtonText: "删除",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    workwxAppApi()
      .delete(row.id!)
      .then(() => {
        ElMessage.success("删除成功！");
        proTableRef.value?.getTableList();
      });
  });
};
</script>
