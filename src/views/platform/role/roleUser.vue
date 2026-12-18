<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="roleApi().getUserList" :request-auto="false">
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope">
        <el-tooltip :enterable="false" content="添加用户" placement="top">
          <el-button v-auth="PERMS.ROLE_EDIT" :disabled="proTableRef?.loading" circle plain type="primary" @click="showSelect">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </el-tooltip>
        <el-popconfirm title="确定对选中用户批量取消授权？" width="200" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span class="ml12">
              <el-tooltip :enterable="false" content="批量取消授权" placement="top">
                <el-button
                  v-auth="PERMS.ROLE_DELETE"
                  :disabled="!scope.isSelected || proTableRef?.loading"
                  circle
                  plain
                  type="danger"
                >
                  <Icon icon="ep:close" width="20" />
                </el-button>
              </el-tooltip>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-tooltip :enterable="false" content="取消授权" placement="top">
          <el-button
            v-auth="PERMS.ROLE_DELETE"
            :loading="deletingId === scope.row.id"
            link
            type="danger"
            @click="deleteUser(scope.row)"
          >
            <Icon v-show="deletingId !== scope.row.id" icon="carbon:close-outline" width="18" />
          </el-button>
        </el-tooltip>
      </template>
    </ProTable>
    <UserSelectDialog ref="userSelectDialogRef" :limit="20" @onSelected="onSelected" />
  </div>
</template>
<script lang="tsx" setup>
import { useRoute } from "vue-router";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import dayjs from "dayjs";
import { roleApi } from "@/api/modules/platform/role";
import { ElMessage, ElMessageBox } from "element-plus";
import UserSelectDialog from "@/components/SelectUser/userSelectDialog.vue";

const showUserSelect = ref(false);
const userSelectDialogRef = ref<InstanceType<typeof UserSelectDialog>>();
const route = useRoute();
const roleId = route.params && route.params.roleId;
const proTableRef = ref<ProTableInstance>();
const deletingId = ref("");
const columns = reactive<ColumnProps<UserType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "account", label: "账号", width: 120, search: { el: "input" }, changeSortable: true },
  { prop: "name", label: "用户名", width: 150, search: { el: "input" }, changeSortable: true },
  {
    prop: "gender",
    label: "性别",
    width: 80,
    enum: [
      { label: "男", value: "MAN" },
      { label: "女", value: "WOMAN" },
      { label: "未知", value: "UNKNOWN" }
    ],
    search: { el: "select" },
    fieldNames: { label: "label", value: "value" }
  },
  { prop: "email", label: "邮箱", search: { el: "input" } },
  { prop: "phone", label: "手机", search: { el: "input" } },
  {
    prop: "aduser",
    label: "域用户",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    changeSortable: true,
    //fieldNames: {label: "label", value: "value"},
    render: scope => {
      return <el-switch model-value={scope.row.aduser} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "enable",
    label: "启用",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "overdueTime",
    label: "过期时间",
    width: 180,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    },
    changeSortable: true,
    render: scope => {
      return <div class={overdueTimeClass(scope.row.overdueTime)}>{scope.row.overdueTime ? scope.row.overdueTime : "--"}</div>;
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
//根据过期时间返回对应的CSS样式
const overdueTimeClass = (time: string | undefined): string => {
  if (!time) {
    return "";
  }
  let t = dayjs(time);
  let now = dayjs();
  return t.isBefore(now) ? "data-error" : t.isBefore(now.add(7, "day")) ? "data-warning" : "";
};
const onSelected = (users: SimpleUserType[]) => {
  proTableRef.value!.loading = true;
  roleApi()
    .addUsers(
      roleId as string,
      users.map(u => u.id)
    )
    .then(() => {
      proTableRef.value!.loading = false;
      ElMessage.success("添加成功！");
      showUserSelect.value = false;
      proTableRef.value!.getTableList();
    })
    .catch(() => (proTableRef.value!.loading = false));
};
const deleteUser = (user: UserType) => {
  ElMessageBox.confirm(`确认删除用户[${user.account},${user.name}]？`, "提示", {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      deletingId.value = user.id;
      roleApi()
        .deleteUsers(roleId as string, [user.id])
        .then(() => {
          ElMessage.success("删除成功！");
          deletingId.value = "";
          proTableRef.value!.getTableList();
        })
        .catch(() => (deletingId.value = ""));
    })
    .catch(() => {});
};
const batchDelete = (ids: string[]) => {
  proTableRef.value!.loading = true;
  roleApi()
    .deleteUsers(roleId as string, ids)
    .then(() => {
      proTableRef.value!.loading = false;
      ElMessage.success("删除成功！");
      proTableRef.value!.getTableList();
    })
    .catch(() => (proTableRef.value!.loading = false));
};
const showSelect = () => {
  userSelectDialogRef.value?.acceptParams();
};
onMounted(() => {
  proTableRef.value!.searchParam.roleId = roleId;
  proTableRef.value!.getTableList();
});
</script>
<style lang="scss" scoped></style>
