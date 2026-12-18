<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="false" :request-api="superAdminApi().getList">
      <!-- 表格头部工具栏 -->
      <template #tableHeader>
        <el-tooltip
          :disabled="!!userStore.userInfo.totpBound"
          content="未绑定登录令牌，无法新增超管"
          effect="dark"
          placement="top"
        >
          <span>
            <el-button
              v-auth="SUPER_ADMIN"
              :disabled="!userStore.userInfo.totpBound"
              circle
              plain
              type="primary"
              @click="openDialog"
            >
              <Icon icon="mdi:account-plus" width="20" />
            </el-button>
          </span>
        </el-tooltip>
      </template>
    </ProTable>

    <!-- 新增超管弹窗 -->
    <SuperAdminDialog ref="dialogRef" @on-success="onSuccess" />
  </div>
</template>

<script lang="tsx" setup>
import { onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { superAdminApi } from "@/api/modules/system/superAdmin";
import SuperAdminDialog from "./superAdminDialog.vue";
import { Icon } from "@iconify/vue/dist/offline";
import { SUPER_ADMIN } from "@/config";
import { useUserStore } from "@/stores/modules/user";
import { userApi } from "@/api/modules/platform/user";

defineOptions({ name: "SuperAdmin" });

const userStore = useUserStore();
const proTableRef = ref<ProTableInstance>();
const dialogRef = ref<InstanceType<typeof SuperAdminDialog>>();

// 登录验证展示（未绑定无此语义；开关为空按平台口径视为开启）
const renderLoginEnabled = (row: SysAdminItem) => {
  if (!row.totpBound) return "—";
  const enabled = row.totpLoginEnabled ?? true;
  return (
    <el-tag type={enabled ? "success" : "warning"} size="small">
      {enabled ? "开启" : "关闭"}
    </el-tag>
  );
};

// 列表列配置（仅查看，不提供修改与删除）
const columns = reactive<ColumnProps<SysAdminItem>[]>([
  { prop: "account", label: "账号", minWidth: 160, align: "left" },
  { prop: "name", label: "姓名", minWidth: 160, align: "left" },
  {
    prop: "totpBound",
    label: "登录令牌",
    minWidth: 120,
    render: scope => (
      <el-tag type={scope.row.totpBound ? "success" : "info"} size="small">
        {scope.row.totpBound ? "已绑定" : "未绑定"}
      </el-tag>
    )
  },
  { prop: "totpLoginEnabled", label: "登录验证", minWidth: 120, render: scope => renderLoginEnabled(scope.row) }
]);

// 打开新增弹窗
const openDialog = () => {
  dialogRef.value?.openDialog();
};

// 创建成功后刷新列表
const onSuccess = () => {
  proTableRef.value?.getTableList();
};

// 挂载时刷新一次用户信息，保证新增按钮的令牌绑定禁用态新鲜
onMounted(async () => {
  const { data: userInfo } = await userApi().getUserInfo();
  userStore.setUserInfo(userInfo);
});
</script>
