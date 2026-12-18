<template>
  <div class="table-box">
    <ProTable ref="proTableRef" generic="PluginRow" :columns="columns" :request-api="api.list">
      <template #tableHeader>
        <el-tooltip :enterable="false" content="上传插件" effect="dark" placement="top">
          <el-button v-auth="PERMS.PLUGIN_UPLOAD" circle plain type="primary" @click="openUpload">
            <Icon icon="ep:upload" width="20" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" content="插件开发指南" effect="dark" placement="top">
          <el-button circle plain @click="guideRef?.open()">
            <Icon icon="ep:reading" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <template #operation="scope">
        <el-button
          v-if="scope.row.status === 'ENABLED'"
          v-auth="PERMS.PLUGIN_ENABLE"
          class="minBtn"
          :loading="operatingId === scope.row.pluginId"
          link
          type="warning"
          @click="handleDisable(scope.row)"
        >
          停用
        </el-button>
        <el-button
          v-else
          v-auth="PERMS.PLUGIN_ENABLE"
          class="minBtn"
          :disabled="scope.row.status === 'UNINSTALLED'"
          :loading="operatingId === scope.row.pluginId"
          link
          type="primary"
          @click="handleEnable(scope.row)"
        >
          启用
        </el-button>
        <el-button class="minBtn" link type="info" @click="openVersions(scope.row)">版本</el-button>
        <el-button class="minBtn" link type="primary" @click="openNodes(scope.row)">节点</el-button>
        <el-button
          v-auth="PERMS.PLUGIN_UNINSTALL"
          class="minBtn"
          :loading="operatingId === scope.row.pluginId"
          link
          type="danger"
          @click="handleUninstall(scope.row)"
        >
          卸载
        </el-button>
      </template>
    </ProTable>

    <el-dialog v-model="uploadVisible" title="上传插件" width="660px" :close-on-click-modal="false" @closed="resetUpload">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="插件在宿主进程内加载，具备完整代码执行能力，仅超级管理员可操作；上传已启用插件时，更高版本将自动走升级流程。"
        class="upload-tip"
      />
      <el-upload
        ref="uploadRef"
        drag
        :auto-upload="false"
        :limit="1"
        accept=".jar"
        :on-change="onFileChange"
        :on-remove="resetUpload"
        :on-exceed="onExceed"
        class="upload-box"
      >
        <Icon class="upload-icon" icon="ep:upload-filled" width="67" height="67" />
        <div class="el-upload__text">拖拽 jar 到此处，或<em>点击选择</em></div>
        <template #tip>
          <div class="el-upload__tip">仅支持 .jar；单文件不超过 30MB；必须包含 plugin-info.properties 与 solon.plugin 声明</div>
        </template>
      </el-upload>

      <div v-loading="previewLoading" class="preview-area">
        <el-alert
          v-if="preview && !preview.canUpgrade"
          :title="preview.reason || '当前版本不允许安装'"
          type="error"
          :closable="false"
          show-icon
        />
        <el-descriptions v-if="preview" :column="2" border size="small">
          <el-descriptions-item label="插件ID">{{ preview.pluginId }}</el-descriptions-item>
          <el-descriptions-item label="插件名称">{{ preview.name }}</el-descriptions-item>
          <el-descriptions-item label="上传版本">{{ preview.version }}</el-descriptions-item>
          <el-descriptions-item label="当前版本">{{ preview.currentVersion || "首次安装" }}</el-descriptions-item>
          <el-descriptions-item label="作者">{{ preview.author || "--" }}</el-descriptions-item>
          <el-descriptions-item label="大小">{{ getFileSizeStr(preview.size) }}</el-descriptions-item>
          <el-descriptions-item label="SHA-256" :span="2">
            <span class="mono">{{ preview.sha256 || "--" }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="插件描述" :span="2">{{ preview.description || "--" }}</el-descriptions-item>
        </el-descriptions>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-switch
            v-model="enableAfterInstall"
            active-text="安装后立即启用"
            style="margin-right: auto"
            :disabled="!!preview?.currentVersion"
          />
          <el-button @click="uploadVisible = false">取消</el-button>
          <el-button type="primary" :disabled="!preview?.canUpgrade" :loading="installing" @click="handleInstall">
            {{ preview?.currentVersion ? "升级" : "安装" }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <PluginGuideDrawer ref="guideRef" />

    <el-drawer v-model="versionVisible" :title="`版本历史：${currentRow?.name ?? ''}`" size="880px">
      <el-table v-loading="versionLoading" :data="versions" border>
        <el-table-column prop="version" label="版本" width="110" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="versionTagType(row.status)" size="small">{{ versionLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="大小" width="100">
          <template #default="{ row }">{{ getFileSizeStr(row.size) }}</template>
        </el-table-column>
        <el-table-column prop="installTime" label="安装时间" width="170" />
        <el-table-column prop="activeTime" label="激活时间" width="170" />
        <el-table-column prop="removeTime" label="移除时间" width="170" />
        <el-table-column prop="lastError" label="失败原因" min-width="200" show-overflow-tooltip />
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status !== 'ACTIVE' && row.status !== 'REMOVED'"
              v-auth="PERMS.PLUGIN_ENABLE"
              class="minBtn"
              :loading="rollbackVersion === row.version"
              link
              type="warning"
              @click="handleRollback(row as PluginVersionRow)"
            >
              回滚
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-drawer>

    <el-drawer v-model="nodeVisible" :title="`节点实况：${currentRow?.name ?? ''}`" size="760px">
      <el-alert
        v-if="nodeRows.length"
        :closable="false"
        :title="`就绪节点 ${readyNodeCount}/${nodeRows.length}（版本 ${currentRow?.activeVersion || '--'}，状态以各节点实况为准）`"
        class="node-tip"
        show-icon
        :type="readyNodeCount === nodeRows.length ? 'success' : 'warning'"
      />
      <el-table v-loading="nodeLoading" :data="nodeRows" border>
        <el-table-column prop="nodeId" label="节点" min-width="180" show-overflow-tooltip />
        <el-table-column label="在线" width="80">
          <template #default="{ row }">
            <el-tag :type="row.online ? 'success' : 'info'" size="small">{{ row.online ? "在线" : "离线" }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="version" label="版本" width="100" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="nodeTagType(row.state)" size="small">{{ nodeLabel(row.state) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="heartbeatTime" label="心跳时间" width="170" />
        <el-table-column prop="lastError" label="最近错误" min-width="180" show-overflow-tooltip />
      </el-table>
    </el-drawer>
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref } from "vue";
import type { UploadFile, UploadInstance } from "element-plus";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { pluginApi } from "@/api/modules/system/plugin";
import { PERMS } from "@/utils/perms";
import PluginGuideDrawer from "./components/PluginGuideDrawer.vue";

defineOptions({ name: "SystemPlugin" });

const api = pluginApi();
const proTableRef = ref<ProTableInstance>();
const uploadRef = ref<UploadInstance>();
const guideRef = ref<InstanceType<typeof PluginGuideDrawer>>();

const STATUS_META: Record<PluginStatus, { label: string; type: "primary" | "success" | "info" | "warning" | "danger" }> = {
  INSTALLED: { label: "已安装", type: "primary" },
  ENABLED: { label: "已启用", type: "success" },
  DISABLED: { label: "已停用", type: "info" },
  UPGRADING: { label: "升级中", type: "warning" },
  FAILED: { label: "失败", type: "danger" },
  UNINSTALLED: { label: "已卸载", type: "info" }
};

const VERSION_META: Record<PluginVersionStatus, { label: string; type: "primary" | "success" | "info" | "warning" | "danger" }> = {
  INSTALLED: { label: "已安装", type: "primary" },
  ACTIVE: { label: "使用中", type: "success" },
  SUPERSEDED: { label: "已取代", type: "info" },
  FAILED: { label: "失败", type: "danger" },
  REMOVED: { label: "已移除", type: "info" }
};

const NODE_META: Record<PluginNodeState, { label: string; type: "primary" | "success" | "info" | "warning" | "danger" }> = {
  PENDING: { label: "待下载", type: "info" },
  DOWNLOADED: { label: "已就绪", type: "primary" },
  LOADED: { label: "已预载", type: "warning" },
  ACTIVE: { label: "运行中", type: "success" },
  DRAINING: { label: "排空中", type: "warning" },
  FAILED: { label: "失败", type: "danger" },
  MISSING: { label: "资产缺失", type: "danger" },
  UNLOADED: { label: "未加载", type: "info" }
};

const columns = reactive<ColumnProps<PluginRow>[]>([
  { prop: "name", label: "插件名称", minWidth: 160, search: { el: "input" } },
  { prop: "pluginId", label: "插件ID", minWidth: 160, search: { el: "input" } },
  {
    prop: "activeVersion",
    label: "当前版本",
    width: 120,
    render: scope => <span>{scope.row.activeVersion || "--"}</span>
  },
  {
    prop: "status",
    label: "状态",
    width: 110,
    search: { el: "select" },
    enum: Object.entries(STATUS_META)
      .filter(([value]) => value !== "UPGRADING")
      .map(([value, meta]) => ({ label: meta.label, value })),
    render: scope => {
      const meta = STATUS_META[scope.row.status] ?? { label: scope.row.status, type: "info" as const };
      return <el-tag type={meta.type}>{meta.label}</el-tag>;
    }
  },
  {
    prop: "loaded",
    label: "本节点",
    width: 90,
    render: scope =>
      scope.row.loaded ? (
        <el-tag type="success" size="small">已加载</el-tag>
      ) : (
        <el-tag type="info" size="small">未加载</el-tag>
      )
  },
  { prop: "installedTime", label: "安装时间", width: 170 },
  {
    prop: "lastError",
    label: "最近错误",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => <span>{scope.row.lastError || "--"}</span>
  },
  { prop: "operation", label: "操作", width: 210, fixed: "right" }
]);

const getFileSizeStr = (size: number | undefined) => {
  if (size === void 0 || size === null) {
    return "--";
  }
  if (size > 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  } else if (size > 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  } else if (size > 1024) {
    return `${(size / 1024).toFixed(2)} KB`;
  }
  return `${size} 字节`;
};

const reload = () => proTableRef.value?.getTableList();
const operatingId = ref("");

const handleEnable = (row: PluginRow) => {
  ElMessageBox.confirm(`确认启用插件「${row.name}」？启用后其扩展点与路由立即生效。`, "启用确认", {
    confirmButtonText: "启用",
    cancelButtonText: "取消",
    type: "warning"
  }).then(async () => {
    operatingId.value = row.pluginId;
    try {
      await api.enable(row.pluginId);
      ElMessage.success("启用成功");
      reload();
    } finally {
      operatingId.value = "";
    }
  });
};

const handleDisable = (row: PluginRow) => {
  ElMessageBox.confirm(`确认停用插件「${row.name}」？停用后其扩展点与路由立即失效，jar 保留。`, "停用确认", {
    confirmButtonText: "停用",
    cancelButtonText: "取消",
    type: "warning"
  }).then(async () => {
    operatingId.value = row.pluginId;
    try {
      await api.disable(row.pluginId);
      ElMessage.success("停用成功");
      reload();
    } finally {
      operatingId.value = "";
    }
  });
};

const handleUninstall = (row: PluginRow) => {
  ElMessageBox.confirm(`确认卸载插件「${row.name}」？卸载将停止插件并删除当前版本 jar，不可恢复；历史版本文件会被清理。`, "卸载确认", {
    confirmButtonText: "卸载",
    cancelButtonText: "取消",
    type: "error"
  }).then(async () => {
    operatingId.value = row.pluginId;
    try {
      await api.uninstall(row.pluginId);
      ElMessage.success("卸载成功");
      reload();
    } finally {
      operatingId.value = "";
    }
  });
};

const uploadVisible = ref(false);
const previewLoading = ref(false);
const installing = ref(false);
const enableAfterInstall = ref(true);
const currentFile = ref<File>();
const preview = ref<PluginPreview>();

const openUpload = () => {
  resetUpload();
  uploadVisible.value = true;
};

const resetUpload = () => {
  currentFile.value = undefined;
  preview.value = undefined;
  uploadRef.value?.clearFiles();
};

const selectFile = async (raw: File) => {
  currentFile.value = raw;
  preview.value = undefined;
  if (!raw.name.toLowerCase().endsWith(".jar")) {
    ElMessage.warning("请选择 .jar 文件");
    resetUpload();
    return;
  }
  previewLoading.value = true;
  try {
    preview.value = (await api.preview(raw)).data;
  } finally {
    previewLoading.value = false;
  }
};

const onFileChange = (file: UploadFile) => {
  if (file.raw) {
    void selectFile(file.raw);
  }
};

const onExceed = (files: File[]) => {
  uploadRef.value?.clearFiles();
  if (files[0]) {
    void selectFile(files[0]);
  }
};

const handleInstall = async () => {
  if (!currentFile.value) {
    return;
  }
  installing.value = true;
  try {
    await api.install(currentFile.value, preview.value?.currentVersion ? true : enableAfterInstall.value);
    ElMessage.success("操作成功");
    uploadVisible.value = false;
    reload();
  } finally {
    installing.value = false;
  }
};

const versionVisible = ref(false);
const versionLoading = ref(false);
const currentRow = ref<PluginRow>();
const versions = ref<PluginVersionRow[]>([]);

const versionTagType = (status: PluginVersionStatus) =>
  (VERSION_META[status] ?? { type: "info" }).type;
const versionLabel = (status: PluginVersionStatus) => (VERSION_META[status] ?? { label: status }).label;

const openVersions = async (row: PluginRow) => {
  currentRow.value = row;
  versionVisible.value = true;
  versionLoading.value = true;
  try {
    versions.value = (await api.versions(row.pluginId)).data;
  } finally {
    versionLoading.value = false;
  }
};

const rollbackVersion = ref("");

const handleRollback = (row: PluginVersionRow) => {
  const pluginRow = currentRow.value;
  if (!pluginRow) {
    return;
  }
  ElMessageBox.confirm(
    `确认将插件「${pluginRow.name}」回滚到版本「${row.version}」？回滚将切换全局激活版本并广播各节点加载。`,
    "回滚确认",
    { confirmButtonText: "回滚", cancelButtonText: "取消", type: "warning" }
  ).then(async () => {
    rollbackVersion.value = row.version;
    try {
      await api.rollback(pluginRow.pluginId, row.version);
      ElMessage.success("回滚成功");
      reload();
      await openVersions(pluginRow);
    } finally {
      rollbackVersion.value = "";
    }
  });
};

const nodeVisible = ref(false);
const nodeLoading = ref(false);
const nodeRows = ref<PluginNodeRow[]>([]);

const readyNodeCount = computed(
  () => nodeRows.value.filter(item => item.state === "ACTIVE" && item.online !== false).length
);

const nodeTagType = (state: PluginNodeState) => (NODE_META[state] ?? { type: "info" }).type;
const nodeLabel = (state: PluginNodeState) => (NODE_META[state] ?? { label: state }).label;

const openNodes = async (row: PluginRow) => {
  currentRow.value = row;
  nodeVisible.value = true;
  nodeLoading.value = true;
  nodeRows.value = [];
  try {
    nodeRows.value = (await api.nodes(row.pluginId)).data;
  } finally {
    nodeLoading.value = false;
  }
};
</script>

<style scoped>
.upload-icon {
  display: block;
  margin: 0 auto 16px;
  color: var(--el-text-color-placeholder);
}
.upload-tip {
  margin-bottom: 12px;
}
.upload-box {
  width: 100%;
}
.preview-area {
  min-height: 60px;
  margin-top: 12px;
}
.preview-area .el-alert {
  margin-bottom: 12px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
}
.dialog-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.node-tip {
  margin-bottom: 12px;
}
.minBtn {
  padding: 0 4px;
}
</style>
