<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :init-param="initParam"
      :pagination="false"
      :request-api="roleApi().getRoleList"
      :default-sort="{ prop: 'sort', order: 'ascending' }"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope">
        <el-button v-auth="PERMS.ROLE_EDIT" circle plain type="primary" @click="openDialog()">
          <Icon icon="mdi:account-multiple-plus-outline" width="20" />
        </el-button>
        <el-popconfirm title="确定删除选中角色？" width="200" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-button v-auth="PERMS.ROLE_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button v-auth="PERMS.ROLE_LIST" class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button
          v-auth="PERMS.ROLE_EDIT"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除角色：${scope.row.code},${scope.row.name}？`"
          width="200"
          @confirm="batchDelete([scope.row.id])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button v-auth="PERMS.ROLE_DELETE" :loading="deletingId === scope.row.id" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
        <el-tooltip :enterable="false" content="分配用户" placement="top">
          <el-button v-auth="PERMS.ROLE_EDIT" icon="User" link type="warning" @click="handleUser(scope.row)" />
        </el-tooltip>
      </template>
    </ProTable>
    <RoleDialog ref="roleDialogRef" @on-data-change="mittBus.emit('roleChange')" />
  </div>
</template>

<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { roleApi } from "@/api/modules/platform/role";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { ElMessage } from "element-plus";
import RoleDialog from "@/views/platform/role/roleDialog.vue";
import { RoleType } from "@/typings/platform/role";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import mittBus from "@/utils/mittBus";
import { router } from "@/routers";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const roleDialogRef = ref<InstanceType<typeof RoleDialog>>();
const initParam = reactive({
  code: "",
  name: ""
});
const deletingId = ref("");
const changingStatusId = ref("");
const changingGlobalId = ref("");
const columns = reactive<ColumnProps<RoleType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "code", label: "角色编号", search: { el: "input" }, changeSortable: true },
  { prop: "name", label: "角色名称", search: { el: "input" }, changeSortable: true },
  { prop: "sort", label: "显示顺序", sortable: true, changeSortable: true },
  {
    prop: "enable",
    label: "启用",
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}角色：${scope.row.code},${scope.row.name}？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.ROLE_EDIT)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                loading={scope.row.id === changingStatusId.value}
                disabled={!hasPerms(PERMS.ROLE_EDIT)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "global",
    label: "通用角色",
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定将角色：${scope.row.code},${scope.row.name}设置为${scope.row.global ? "非通用" : "通用"}角色吗？`}
          onConfirm={() => changeGlobal(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.ROLE_EDIT)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.global}
                active-value={true}
                inactive-value={false}
                loading={scope.row.id === changingGlobalId.value}
                disabled={!hasPerms(PERMS.ROLE_EDIT)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "remark", label: "备注", minWidth: 200 },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
const changeStatus = (row: RoleType) => {
  changingStatusId.value = row.id;
  roleApi()
    .changeStatus({ id: row.id, enable: !row.enable })
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功！");
      mittBus.emit("roleChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
const changeGlobal = (row: RoleType) => {
  changingGlobalId.value = row.id;
  roleApi()
    .changeGlobal({ id: row.id, global: !row.global })
    .then(() => {
      changingGlobalId.value = "";
      ElMessage.success("更新成功！");
      mittBus.emit("roleChange");
    })
    .catch(() => (changingGlobalId.value = ""));
};
const batchDelete = (ids: string[]) => {
  roleApi()
    .deleteRoles(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      mittBus.emit("roleChange");
    });
};
//打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: RoleType = {} as RoleType) => {
  roleDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    }
  });
};
//点击分配用户按钮
const handleUser = (row: RoleType) => {
  const roleId = row.id || "0";
  router.push("/platform/role/id/" + roleId);
};
mittBus.on("roleChange", () => proTableRef.value?.getTableList());
</script>
