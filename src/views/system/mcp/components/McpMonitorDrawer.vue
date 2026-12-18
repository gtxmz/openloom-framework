<!-- MCP 服务监控：在线会话（定时轮询）与工具调用记录（分页查询） -->
<template>
  <el-drawer
    v-model="visible"
    class="mcp-monitor-drawer"
    destroy-on-close
    size="80%"
    :title="`${serverName}（${serverKey}） · 监控`"
    :close-on-click-modal="false"
    @closed="onClosed"
  >
    <el-tabs v-model="activeTab" class="mcp-monitor-tabs" @tab-change="onTabChange">
      <el-tab-pane label="在线会话" name="session">
        <div class="session-pane">
          <div class="toolbar">
            <el-button icon="Refresh" plain type="primary" @click="loadSessions"> 刷新 </el-button>
            <el-button :icon="polling ? 'VideoPause' : 'VideoPlay'" plain @click="togglePolling">
              {{ polling ? "暂停" : "继续" }}
            </el-button>
            <el-checkbox v-model="showIdle" class="toolbar-check"> 显示空闲会话 </el-checkbox>
            <span class="toolbar-tip">
              在线 {{ onlineCount }} 个
              <template v-if="idleCount"> · 空闲 {{ idleCount }} 个</template>
              <template v-if="lastRefreshText"> · 上次刷新 {{ lastRefreshText }}</template>
            </span>
          </div>
          <div class="session-table">
            <el-table v-loading="sessionLoading" :data="displaySessions" border>
              <el-table-column label="客户端" min-width="180">
                <template #default="{ row }">
                  <template v-if="row.clientName || row.clientVersion">
                    <span>{{ row.clientName || "未知" }}</span>
                    <span v-if="row.clientVersion" class="sub-text">{{ row.clientVersion }}</span>
                  </template>
                  <span v-else class="sub-text">未声明</span>
                </template>
              </el-table-column>
              <el-table-column label="传输" width="130">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.transport === 'sse' ? 'warning' : 'primary'">
                    {{ transportText(row.transport) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="连接" width="100">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.connected ? 'success' : 'info'">
                    {{ row.connected ? "已连接" : "空闲" }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="密钥" min-width="180">
                <template #default="{ row }">
                  <div v-if="row.keyName">{{ row.keyName }}</div>
                  <span class="sub-text mono">{{ row.maskedKey || "****" }}</span>
                </template>
              </el-table-column>
              <el-table-column label="归属" min-width="150" prop="user" />
              <el-table-column label="IP" width="150" prop="ip" />
              <el-table-column label="首次活跃" width="170" prop="firstActive" />
              <el-table-column label="最近活跃" width="170" prop="lastActive" />
              <el-table-column label="时长" width="110">
                <template #default="{ row }">{{ sessionDuration(row as McpSession) }}</template>
              </el-table-column>
              <template #empty>
                <div class="empty-tip">
                  {{ showIdle ? "暂无会话" : "暂无在线会话，勾选「显示空闲会话」可查看最近记录" }}
                </div>
              </template>
            </el-table>
          </div>
        </div>
      </el-tab-pane>
      <el-tab-pane label="工具调用" lazy name="call">
        <div class="call-pane">
          <ProTable ref="proTableRef" :columns="callColumns" :request-api="loadCallLogs" :tool-button="['refresh']">
            <template #empty>暂无调用记录</template>
            <template #operation="scope">
              <el-button class="minBtn" icon="View" link type="primary" @click="openDetail(scope.row)" />
            </template>
          </ProTable>
        </div>
      </el-tab-pane>
    </el-tabs>
    <McpCallLogDialog ref="callLogDialogRef" />
  </el-drawer>
</template>
<script lang="tsx" setup>
import { computed, onUnmounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { mcpApi } from "@/api/modules/system/mcp";
import { formatDuration } from "@/views/system/monitor/monitorFormat";
import McpCallLogDialog from "./McpCallLogDialog.vue";

/** 会话轮询间隔（毫秒） */
const POLL_INTERVAL = 5000;
/** 无长连接客户端的在线判定窗口（毫秒）：最近活跃超过该值视为空闲 */
const IDLE_WINDOW_MS = 90_000;

const visible = ref(false);
const serverKey = ref("");
const serverName = ref("");
const activeTab = ref<string>("session");

const sessions = ref<McpSession[]>([]);
const sessionLoading = ref(false);
const polling = ref(true);
const lastRefresh = ref<Date>();
const showIdle = ref(false);
const nowTs = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;

/** 在线：持有 SSE 长连接，或最近 90 秒内有请求（时间基准随每次刷新推进） */
const isOnline = (row: McpSession) => {
  if (row.connected) {
    return true;
  }
  const last = row.lastActive ? new Date(row.lastActive).getTime() : NaN;
  return Number.isFinite(last) && nowTs.value - last < IDLE_WINDOW_MS;
};

const displaySessions = computed(() => (showIdle.value ? sessions.value : sessions.value.filter(isOnline)));
const onlineCount = computed(() => sessions.value.filter(isOnline).length);
const idleCount = computed(() => sessions.value.length - onlineCount.value);

const proTableRef = ref<ProTableInstance>();
const callLogDialogRef = ref<InstanceType<typeof McpCallLogDialog>>();

const lastRefreshText = ref<string>();
const subTextStyle = { fontSize: "12px", color: "var(--el-text-color-secondary)" };

const transportText = (transport?: string) => {
  if (transport === "sse") return "SSE";
  if (transport === "streamable-http") return "HTTP 流式";
  return transport || "--";
};

const sessionDuration = (row: McpSession) => {
  if (!row.firstActive || !row.lastActive) return "--";
  const start = new Date(row.firstActive).getTime();
  const end = new Date(row.lastActive).getTime();
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? formatDuration(end - start) : "--";
};

const loadSessions = async () => {
  if (sessionLoading.value) return;
  sessionLoading.value = true;
  try {
    const res = await mcpApi().sessionList(serverKey.value);
    sessions.value = res.data ?? [];
    nowTs.value = Date.now();
    lastRefresh.value = new Date();
    lastRefreshText.value = lastRefresh.value.toLocaleTimeString();
  } finally {
    sessionLoading.value = false;
  }
};

const startPolling = () => {
  if (!timer && !document.hidden) timer = setInterval(loadSessions, POLL_INTERVAL);
};
const stopPolling = () => {
  if (timer) {
    clearInterval(timer);
    timer = undefined;
  }
};

const togglePolling = () => {
  polling.value = !polling.value;
  if (polling.value) {
    loadSessions();
    startPolling();
  } else {
    stopPolling();
  }
};

const onTabChange = (name: string | number) => {
  if (name === "session") {
    loadSessions();
    if (polling.value) startPolling();
  } else {
    stopPolling();
  }
};

/** 浏览器页签隐藏时停止轮询，回到前台立即刷新一次 */
const onVisibilityChange = () => {
  if (document.hidden) {
    stopPolling();
  } else if (polling.value && visible.value && activeTab.value === "session") {
    loadSessions();
    startPolling();
  }
};

const callColumns = reactive<ColumnProps<McpCallLog>[]>([
  {
    prop: "createTime",
    label: "时间",
    width: 170,
    search: {
      el: "date-picker",
      key: "time",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  {
    prop: "toolName",
    label: "工具",
    minWidth: 200,
    search: { el: "input" }
  },
  {
    prop: "clientName",
    label: "客户端",
    minWidth: 160,
    render: scope => {
      const row = scope.row as McpCallLog;
      if (!row.clientName && !row.clientVersion) {
        return <span style={subTextStyle}>--</span>;
      }
      return <span>{row.clientName || "未知"}{row.clientVersion ? ` ${row.clientVersion}` : ""}</span>;
    }
  },
  {
    prop: "user",
    label: "归属",
    minWidth: 140
  },
  {
    prop: "ok",
    label: "状态",
    width: 90,
    enum: [
      { label: "成功", value: true },
      { label: "失败", value: false }
    ],
    search: { el: "select" },
    render: scope => (
      <el-tag size="small" type={scope.row.ok ? "success" : "danger"}>
        {scope.row.ok ? "成功" : "失败"}
      </el-tag>
    )
  },
  {
    prop: "costMs",
    label: "耗时",
    width: 100,
    render: scope => (scope.row.costMs != null ? `${scope.row.costMs} ms` : "--")
  },
  {
    prop: "rowCount",
    label: "行数",
    width: 80,
    render: scope => <>{scope.row.rowCount ?? "--"}</>
  },
  { prop: "traceId", label: "链路", width: 200, search: { el: "input" } },
  { prop: "ip", label: "IP", width: 150 },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);

const loadCallLogs = (params: McpCallLogQueryParams) => mcpApi().callLogList({ ...params, serverKey: serverKey.value });

const openDetail = (row: McpCallLog) => callLogDialogRef.value?.acceptParams(row);

const open = (server: McpServer) => {
  serverKey.value = server.serverKey;
  serverName.value = server.name;
  sessions.value = [];
  lastRefreshText.value = undefined;
  polling.value = true;
  activeTab.value = "session";
  visible.value = true;
  loadSessions();
  startPolling();
};

const onClosed = () => {
  stopPolling();
  sessions.value = [];
};

document.addEventListener("visibilitychange", onVisibilityChange);
onUnmounted(() => {
  stopPolling();
  document.removeEventListener("visibilitychange", onVisibilityChange);
});

defineExpose({ open });
</script>
<style lang="scss" scoped>
.mcp-monitor-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  :deep(.el-tabs__header) {
    flex-shrink: 0;
  }

  :deep(.el-tabs__content) {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }
}

.session-pane,
.call-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.session-table {
  flex: 1;
  min-height: 0;

  :deep(.el-table) {
    min-height: 0;
  }
}

.call-pane {
  :deep(.pro-table-wrapper) {
    min-height: 0;
  }

  :deep(.table-main .el-table) {
    min-height: 0;
  }
}

.toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;

  .toolbar-check {
    margin-right: 0;
  }
}

.toolbar-tip {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.sub-text {
  margin-left: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.mono {
  margin-left: 0;
  font-family: Consolas, Monaco, monospace;
}

.empty-tip {
  padding: 24px 0;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
/* 抽屉内容区改为纵向弹性布局，让两个页签的表格撑满剩余高度并由表格内部滚动 */
.mcp-monitor-drawer .el-drawer__body {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
