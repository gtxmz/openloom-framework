<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :toolButton="['setting', 'search']"
      :pagination="true"
      :data="tableData"
      rowKey="token"
      @search="onSearch()"
      :default-sort="{ prop: 'lastOpTime', order: 'descending' }"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope">
        <el-popconfirm title="确定将选定的用户踢下线？" width="200" @confirm="batchKickOffline(scope.selectedListIds)">
          <template #reference>
            <el-button
              v-auth="PERMS.USER_ONLINE_KICK"
              :disabled="!scope.isSelected"
              :loading="batchPicking"
              circle
              plain
              type="danger"
            >
              <Icon v-show="!batchPicking" icon="mdi:account-off-outline" width="20" />
            </el-button>
          </template>
        </el-popconfirm>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-popconfirm
          :hide-after="0"
          :title="`确定将用户[${scope.row.name}]踢下线？`"
          width="200"
          @confirm="KickOffline(scope.row.token)"
        >
          <template #reference>
            <el-button
              v-auth="PERMS.USER_ONLINE_KICK"
              :disabled="scope.row.loginType === 'API'"
              :loading="pickingToken === scope.row.token"
              class="minBtn pd0"
              link
              type="danger"
            >
              <Icon v-show="pickingToken !== scope.row.token" icon="mdi:account-off-outline" width="20" />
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
//表格数据（全量）
const tableData = ref<OnLineUser[]>([]);
//正在踢下线的token（通过操作列中的按钮进行的单个操作）
const pickingToken = ref("");
//正在批量踢下线（通过表格头部中的按钮进行的批量操作）
const batchPicking = ref(false);
const columns = reactive<ColumnProps<OnLineUser>[]>([
  {
    type: "selection",
    fixed: "left",
    width: 50,
    id: "token",
    selectable: (row: OnLineUser, _: number) => {
      return row.loginType !== "API";
    }
  },
  { prop: "token", label: "会话编号", minWidth: 200, changeSortable: true },
  { prop: "name", label: "用户", minWidth: 140, search: { el: "input" }, sortable: true, changeSortable: true },
  {
    prop: "loginType",
    label: "登录类型",
    width: 120,
    search: {
      el: "select"
    },
    enum: [
      { label: "电脑端", value: "PC" },
      { label: "移动端", value: "MOBILE" },
      { label: "模拟登录", value: "SIMULATE" },
      { label: "API", value: "API" },
      { label: "受限待办", value: "RESTRICTED" }
    ]
  },
  { prop: "loginTime", label: "登录时间", width: 170, sortable: true, changeSortable: true },
  { prop: "lastOpTime", label: "最后操作时间", width: 170, sortable: true, changeSortable: true },
  {
    prop: "online",
    label: "在线状态",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "在线", value: true },
      { label: "离线", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return <el-switch model-value={scope.row.online} active-value={true} inactive-value={false} disabled />;
    }
  },
  { prop: "ip", label: "ip", minWidth: 150, search: { el: "input" } },
  { prop: "browser", label: "浏览器标识", minWidth: 220 },
  {
    prop: "ttl",
    label: "剩余有效期",
    minWidth: 140,
    render: scope => {
      return <div>{ttl2lang(scope.row.ttl)}</div>;
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const KickOffline = async (token: string) => {
  await batchKickOffline([token], false);
};
const batchKickOffline = async (tokens: string[], batch: boolean = true) => {
  batchPicking.value = batch;
  if (!batch) {
    pickingToken.value = tokens[0];
  }
  authApi()
    .kickOnLineUser(tokens)
    .then(() => {
      if (!batch) {
        pickingToken.value = "";
      }
      batchPicking.value = false;
      ElMessage.success("操作成功");
      getTableList();
    })
    .catch(() => {
      if (!batch) {
        pickingToken.value = "";
      }
      batchPicking.value = false;
    });
};
const ttl2lang = (ttl: number) => {
  let result: string;
  if (ttl < 0) {
    result = "永久有效";
  } else if (ttl < 60) {
    result = ttl + "秒";
  } else if (ttl < 3600) {
    result = Math.floor(ttl / 60) + "分" + (ttl % 60) + "秒";
  } else if (ttl < 3600 * 24) {
    result = Math.floor(ttl / 3600) + "时" + Math.floor((ttl % 3600) / 60) + "分" + (ttl % 60) + "秒";
  } else if (ttl < 3600 * 24 * 365) {
    result =
      Math.floor(ttl / 86400) +
      "天" +
      Math.floor((ttl % 86400) / 3600) +
      "时" +
      Math.floor((ttl % 3600) / 60) +
      "分" +
      (ttl % 60) +
      "秒";
  } else {
    result =
      Math.floor(ttl / 3600 / 24 / 365) +
      "年" +
      Math.floor((ttl / 3600 / 24) % 365) +
      "天" +
      Math.floor((ttl % 86400) / 3600) +
      "时" +
      Math.floor((ttl % 3600) / 60) +
      "分" +
      (ttl % 60) +
      "秒";
  }
  return result;
};

const onSearch = () => {
  proTableRef.value!.pageable.pageNum = 1;
  getTableList();
};

const getTableList = async () => {
  proTableRef.value!.loading = true;
  try {
    const { data } = await authApi().getOnLineUserList(proTableRef.value!.totalParam);
    tableData.value = data;
    proTableRef.value!.pageable.total = data.length;
    proTableRef.value!.loading = false;
  } catch (e) {
    proTableRef.value!.loading = false;
  }
};
onMounted(() => {
  if (!hasPerms(PERMS.USER_ONLINE_KICK)) {
    columns.shift(); //移除多选列
    columns.pop(); //移除操作列
  }
  getTableList();
});
</script>
<style lang="scss" scoped>
.pd0 {
  padding: 0;
}
:deep(.el-icon.is-loading) {
  margin-left: 5px;
}
</style>
