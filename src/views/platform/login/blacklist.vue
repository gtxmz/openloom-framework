<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="false" :request-api="authApi().getLockedUserList" rowKey="token">
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-popconfirm
          :hide-after="0"
          :title="`确定解锁用户[${scope.row.userName}]？`"
          width="200"
          @confirm="unLockUser(scope.row)"
        >
          <template #reference>
            <el-button
              v-auth="PERMS.USER_UNLOCK"
              :loading="unLockingUser && unLockingUser.account === scope.row.account && unLockingUser.lockType === scope.row.lockType"
              class="minBtn pd0"
              link
              type="warning"
            >
              <Icon icon="ep:unlock" width="20" />
            </el-button>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
  </div>
</template>

<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { hasPerms, PERMS } from "@/utils/perms";
import { authApi } from "@/api/modules/platform/auth";
import { Icon } from "@iconify/vue/dist/offline";
import { ElMessage } from "element-plus";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const unLockingUser = ref<LockedUser>();
const columns = reactive<ColumnProps<LockedUser>[]>([
  { prop: "userName", label: "用户", search: { el: "input" }, changeSortable: true },
  {
    prop: "lockType",
    label: "锁定类型",
    render: scope => {
      return <div>{scope.row.lockType === "ACCOUNT" ? "账号级累计锁" : "账号+IP级锁"}</div>;
    }
  },
  { prop: "ip", label: "IP", search: { el: "input" }, sortable: true, changeSortable: true },
  {
    prop: "ttl",
    label: "锁定时长",
    render: scope => {
      return <div>{ttl2lang(scope.row.ttl)}</div>;
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const unLockUser = async (user: LockedUser) => {
  unLockingUser.value = user;
  authApi()
    .unlockUser(user.account, user.ip, user.lockType)
    .then(() => {
      unLockingUser.value = undefined;
      ElMessage.success("解锁成功");
      proTableRef.value?.getTableList();
    })
    .catch(() => (unLockingUser.value = undefined));
};

const ttl2lang = (ttl: number) => {
  let result: string;
  if (ttl < 60) {
    result = ttl + "秒";
  } else if (ttl < 3600) {
    result = Math.floor(ttl / 60) + "分" + (ttl % 60) + "秒";
  } else {
    result = Math.floor(ttl / 3600) + "时" + Math.floor((ttl % 3600) / 60) + "分" + (ttl % 60) + "秒";
  }
  return result;
};
onMounted(() => {
  if (!hasPerms(PERMS.USER_UNLOCK)) {
    columns.pop(); //移除操作列
  }
});
</script>
<style lang="scss" scoped>
.pd0 {
  padding: 0;
}
</style>
