<template>
  <div class="table-box">
    <ProTable ref="proTableRef" generic="McpServer" :columns="columns" :request-api="mcpApi().getList" :tool-button="['refresh']">
      <template #tableHeader>
        <el-button v-auth="SUPER_ADMIN" circle plain type="primary" @click="addData()">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-button v-auth="SUPER_ADMIN" circle plain type="warning" @click="keyPanelRef?.open()">
          <Icon icon="ep:key" width="20" />
        </el-button>
      </template>
      <template #operation="scope">
        <el-button v-auth="SUPER_ADMIN" class="minBtn" icon="Monitor" link type="success" title="监控会话与调用" @click="openMonitor(scope.row)" />
        <el-button v-auth="SUPER_ADMIN" class="minBtn" icon="Edit" link type="primary" @click="editData(scope.row)" />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除 MCP 服务[${scope.row.name}]？该服务下的工具、密钥授权与调用日志将一并删除`"
          width="300"
          @confirm="deleteServer(scope.row)"
        >
          <template #reference>
            <el-button :loading="deletingId === scope.row.id" class="minBtn" icon="Delete" link type="danger" />
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <McpKeyPanel ref="keyPanelRef" @changed="refreshList" />
    <McpMonitorDrawer ref="monitorDrawerRef" />
  </div>
</template>
<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { SUPER_ADMIN } from "@/config";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import McpKeyPanel from "./components/McpKeyPanel.vue";
import McpMonitorDrawer from "./components/McpMonitorDrawer.vue";
import { mcpApi } from "@/api/modules/system/mcp";
import { router } from "@/routers";

const proTableRef = ref<ProTableInstance>();
const keyPanelRef = ref<InstanceType<typeof McpKeyPanel>>();
const monitorDrawerRef = ref<InstanceType<typeof McpMonitorDrawer>>();
const togglingId = ref<string>();
const deletingId = ref<string>();

const refreshList = () => proTableRef.value?.getTableList();

const columns = reactive<ColumnProps<McpServer>[]>([
  {
    prop: "name",
    label: "服务名称",
    minWidth: 130,
    search: { el: "input" }
  },
  {
    prop: "serverKey",
    label: "服务键",
    minWidth: 150,
    search: { el: "input" },
    render: scope => (
      <span
        style={{
          fontWeight: 700,
          color: "var(--el-color-primary)",
          background: "var(--el-color-primary-light-9)",
          padding: "2px 4px",
          borderRadius: "4px"
        }}
      >
        {scope.row.serverKey}
      </span>
    )
  },
  {
    prop: "toolCount",
    label: "工具数",
    width: 90,
    render: scope => <>{scope.row.toolCount ?? 0}</>
  },
  {
    prop: "tokenCount",
    label: "密钥数",
    width: 90,
    render: scope => <>{scope.row.tokenCount ?? 0}</>
  },
  {
    prop: "aiEnabled",
    label: "对内AI",
    width: 100,
    enum: [
      { label: "可用", value: true },
      { label: "不可用", value: false }
    ],
    search: { el: "select" },
    render: scope => (
      <el-tag size="small" type={scope.row.aiEnabled ? "success" : "info"}>
        {scope.row.aiEnabled ? "可用" : "--"}
      </el-tag>
    )
  },
  {
    prop: "enable",
    label: "状态",
    width: 100,
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    search: { el: "select" },
    render: scope => (
      <el-switch
        model-value={scope.row.enable}
        loading={togglingId.value === scope.row.id}
        onChange={(val: boolean) => toggleServer(scope.row, val)}
      />
    )
  },
  {
    prop: "updateTime",
    label: "更新时间",
    width: 180
  },
  {
    prop: "operation",
    label: "操作",
    width: 140,
    fixed: "right"
  }
]);

const toggleServer = async (row: McpServer, enable: boolean) => {
  togglingId.value = row.id;
  try {
    await mcpApi().save({ ...row, enable });
    ElMessage.success(enable ? "已启用" : "已停用");
    proTableRef.value?.getTableList();
  } finally {
    togglingId.value = undefined;
  }
};

const deleteServer = async (row: McpServer) => {
  deletingId.value = row.id;
  try {
    await mcpApi().delete([row.id!]);
    ElMessage.success("删除成功");
    proTableRef.value?.getTableList();
  } finally {
    deletingId.value = undefined;
  }
};

const addData = () => router.push("/system/mcp/add");
const editData = (row: McpServer) => router.push("/system/mcp/edit/" + row.id);
const openMonitor = (row: McpServer) => monitorDrawerRef.value?.open(row);
</script>
<style lang="scss" scoped>
.table-box {
  /* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }
}
</style>