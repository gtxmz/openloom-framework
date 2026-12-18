<template>
  <div class="table-box">
    <el-alert
      v-if="current"
      class="cluster-tip"
      :closable="false"
      :title="
        current.leader
          ? '当前节点为主节点（LEADER），排空/离线类写请求在本节点执行'
          : `当前节点为从节点，写请求由服务端透明转发到 leader（${current.leaderNodeId || '未知'}）`
      "
      show-icon
      :type="current.leader ? 'success' : 'info'"
    />
    <ProTable
      ref="proTableRef"
      generic="ClusterNode"
      :columns="columns"
      :data="tableData"
      :pagination="false"
      row-key="nodeId"
      @refresh="getTableList"
    >
      <template #operation="scope">
        <el-tooltip
          v-if="scope.row.status === 'ONLINE'"
          :enterable="false"
          effect="dark"
          placement="top"
          popper-class="node-tip"
        >
          <template #content>
            排空<br />
            不再领取新的定时任务，在途任务继续跑完；若为主节点将主动退位<br />
            适用：滚动发布或计划内停机前，确认任务跑完后再停进程换版本<br />
            排空中可点「恢复」回到在线；不拦截普通 HTTP 请求
          </template>
          <el-button
            :loading="operatingId === scope.row.nodeId"
            class="minBtn"
            icon="VideoPause"
            link
            type="warning"
            @click="handleDrain(scope.row)"
          />
        </el-tooltip>
        <el-tooltip
          v-else-if="scope.row.status === 'DRAINING'"
          :enterable="false"
          effect="dark"
          placement="top"
          popper-class="node-tip"
        >
          <template #content>
            恢复<br />
            解除排空状态，节点重新领取新的定时任务
          </template>
          <el-button
            :loading="operatingId === scope.row.nodeId"
            class="minBtn"
            icon="VideoPlay"
            link
            type="success"
            @click="handleDrain(scope.row)"
          />
        </el-tooltip>
        <el-tooltip :enterable="false" effect="dark" placement="top" popper-class="node-tip">
          <template #content>
            离线<br />
            立即停止领取新的定时任务并退出主节点竞选，在途任务不中断<br />
            适用：节点异常需立刻隔离，或不让它再参与调度与选主<br />
            页面无恢复按钮，节点重启注册后自动恢复在线<br />
            不拦截普通 HTTP 请求，仅影响定时任务调度与主节点竞选
          </template>
          <el-button
            :loading="operatingId === scope.row.nodeId"
            class="minBtn"
            icon="SwitchButton"
            link
            type="danger"
            @click="handleOffline(scope.row)"
          />
        </el-tooltip>
        <el-tooltip :enterable="false" content="详情" effect="dark" placement="top">
          <el-button class="minBtn" icon="View" link type="primary" @click="openDetail(scope.row)" />
        </el-tooltip>
      </template>
    </ProTable>

    <el-drawer v-model="detailVisible" :title="`节点详情：${detailRow?.nodeId ?? ''}`" size="560px">
      <el-descriptions v-if="detailRow" :column="1" border size="small">
        <el-descriptions-item label="节点ID">{{ detailRow.nodeId }}</el-descriptions-item>
        <el-descriptions-item label="角色">{{ roleLabel(detailRow.role) }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ statusLabel(detailRow.status) }}</el-descriptions-item>
        <el-descriptions-item label="对外地址">{{ detailRow.advertiseUrl || "--" }}</el-descriptions-item>
        <el-descriptions-item label="主机 / 端口">
          {{ detailRow.host || "--" }} / {{ detailRow.port || "--" }}
        </el-descriptions-item>
        <el-descriptions-item label="任期号">{{ detailRow.epoch }}</el-descriptions-item>
        <el-descriptions-item label="最近心跳">{{ detailRow.heartbeatTime || "--" }}</el-descriptions-item>
        <el-descriptions-item label="启动时间">{{ detailRow.startTime || "--" }}</el-descriptions-item>
        <el-descriptions-item label="应用版本">{{ detailRow.version || "--" }}</el-descriptions-item>
      </el-descriptions>
    </el-drawer>
  </div>
</template>

<script lang="tsx" setup>
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { nodeApi } from "@/api/modules/system/node";

defineOptions({ name: "SystemNode" });

const api = nodeApi();
const proTableRef = ref<ProTableInstance>();
const tableData = ref<ClusterNode[]>([]);
const current = ref<ClusterState>();
const operatingId = ref("");

const ROLE_META: Record<ClusterNodeRole, { label: string; type: "success" | "info" }> = {
  LEADER: { label: "主节点", type: "success" },
  FOLLOWER: { label: "从节点", type: "info" }
};

const STATUS_META: Record<ClusterNodeStatus, { label: string; type: "success" | "warning" | "info" }> = {
  ONLINE: { label: "在线", type: "success" },
  DRAINING: { label: "排空中", type: "warning" },
  OFFLINE: { label: "离线", type: "info" }
};

const roleLabel = (role: ClusterNodeRole) => (ROLE_META[role] ?? { label: role }).label;
const statusLabel = (status: ClusterNodeStatus) => (STATUS_META[status] ?? { label: status }).label;

const columns = reactive<ColumnProps<ClusterNode>[]>([
  {
    prop: "nodeId",
    label: "节点ID",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => (
      <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
        {scope.row.nodeId}
        {scope.row.nodeId === current.value?.nodeId ? (
          <el-tag size="small" type="primary">
            当前节点
          </el-tag>
        ) : null}
      </span>
    )
  },
  {
    prop: "role",
    label: "角色",
    width: 100,
    render: scope => {
      const meta = ROLE_META[scope.row.role] ?? { label: scope.row.role, type: "info" as const };
      return <el-tag type={meta.type}>{meta.label}</el-tag>;
    }
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    render: scope => {
      const meta = STATUS_META[scope.row.status] ?? { label: scope.row.status, type: "info" as const };
      return <el-tag type={meta.type}>{meta.label}</el-tag>;
    }
  },
  {
    prop: "advertiseUrl",
    label: "对外地址",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => <span>{scope.row.advertiseUrl || `${scope.row.host || "--"}:${scope.row.port || "--"}`}</span>
  },
  { prop: "epoch", label: "任期", width: 90 },
  { prop: "heartbeatTime", label: "最近心跳", width: 170 },
  { prop: "startTime", label: "启动时间", width: 170 },
  { prop: "version", label: "版本", width: 110 },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);

const getTableList = async () => {
  const [listRes, currentRes] = await Promise.all([api.getList(), api.getCurrent()]);
  tableData.value = listRes.data;
  current.value = currentRes.data;
};

const handleDrain = (row: ClusterNode) => {
  const draining = row.status !== "DRAINING";
  ElMessageBox.confirm(
    draining
      ? `确认排空节点「${row.nodeId}」？排空后停止接收新任务，在途任务继续完成。`
      : `确认恢复节点「${row.nodeId}」接收新任务？`,
    draining ? "排空确认" : "恢复确认",
    { confirmButtonText: "确定", cancelButtonText: "取消", type: "warning" }
  ).then(async () => {
    operatingId.value = row.nodeId;
    try {
      await api.drain(row.nodeId, draining);
      ElMessage.success(draining ? "已开始排空" : "已恢复接收");
      getTableList();
    } finally {
      operatingId.value = "";
    }
  });
};

const handleOffline = (row: ClusterNode) => {
  ElMessageBox.confirm(
    `确认将节点「${row.nodeId}」标记为离线？离线后停止接收新任务，节点重启注册后自动恢复在线。`,
    "离线确认",
    { confirmButtonText: "离线", cancelButtonText: "取消", type: "error" }
  ).then(async () => {
    operatingId.value = row.nodeId;
    try {
      await api.offline(row.nodeId);
      ElMessage.success("已标记离线");
      getTableList();
    } finally {
      operatingId.value = "";
    }
  });
};

const detailVisible = ref(false);
const detailRow = ref<ClusterNode>();
const openDetail = async (row: ClusterNode) => {
  const { data } = await api.getDetail(row.nodeId);
  detailRow.value = data;
  detailVisible.value = true;
};

onMounted(() => {
  getTableList();
});
</script>

<style lang="scss" scoped>
.cluster-tip {
  margin-bottom: 10px;
}
</style>

<style lang="scss">
.node-tip.el-popper {
  max-width: 320px;
  line-height: 1.6;
  white-space: normal;
  word-break: break-word;
}
</style>
