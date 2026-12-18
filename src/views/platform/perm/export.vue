<template>
  <div class="perm-export-page">
    <el-card class="perm-export-card" shadow="never">
      <template #header>
        <span>权限导出</span>
      </template>
      <el-alert
        title="选择要导出的权限类型，开始导出后生成包含所选类型工作表的 Excel 文件；导出为全局任务，同一时间仅允许一个导出进行。"
        type="info"
        :closable="false"
        show-icon
      />
      <el-checkbox-group v-model="selectedTypes" class="type-group" :disabled="exporting">
        <el-checkbox v-for="opt in TYPE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</el-checkbox>
      </el-checkbox-group>
      <el-button
        type="primary"
        :disabled="selectedTypes.length === 0 || exporting"
        :loading="startLoading"
        icon="VideoPlay"
        @click="onStart"
      >
        {{ exporting ? "导出进行中..." : "开始导出" }}
      </el-button>
      <template v-if="exporting">
        <el-divider />
        <div class="current-task">
          <div class="current-task-head">
            <span class="current-task-title">当前任务</span>
            <el-tag effect="light" type="warning">导出中</el-tag>
            <span class="current-task-starter">发起人：{{ currentTask?.userName || "未知" }}</span>
          </div>
          <div class="current-task-progress">
            正在导出：{{ typeLabel(currentTask?.currentType ?? null) }}，已处理 {{ currentTask?.processedRows }} 行
          </div>
        </div>
      </template>
    </el-card>
    <el-card class="history-card" shadow="never">
      <template #header>
        <div class="history-header">
          <span>导出历史</span>
          <el-button icon="Delete" plain type="danger" @click="onClear">一键清空</el-button>
        </div>
      </template>
      <ProTable ref="historyTableRef" :columns="historyColumns" :request-api="permApi().exportHistory">
        <template #types="scope">{{ formatTypes(scope.row.types) }}</template>
        <template #status="scope">
          <el-tag :type="STATUS_MAP[scope.row.status]?.tag ?? 'info'" effect="light">
            {{ STATUS_MAP[scope.row.status]?.label ?? scope.row.status }}
          </el-tag>
        </template>
        <template #error="scope">
          <el-tooltip
            v-if="scope.row.error"
            :enterable="false"
            :content="scope.row.error"
            effect="dark"
            placement="top"
            popper-class="perm-export-error-tip"
          >
            <span class="error-text">{{ scope.row.error }}</span>
          </el-tooltip>
        </template>
        <template #operation="scope">
          <el-tooltip v-if="scope.row.status === 'DONE'" :enterable="false" content="下载文件" effect="dark" placement="top">
            <el-button class="minBtn" icon="Download" link type="primary" @click="permApi().exportDownload(scope.row.id)" />
          </el-tooltip>
        </template>
      </ProTable>
    </el-card>
  </div>
</template>
<script lang="ts" setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref } from "vue";
import { ElMessageBox, ElNotification } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { permApi } from "@/api/modules/platform/perm";

const TYPE_OPTIONS: { value: PermExportType; label: string }[] = [
  { value: "USER_MENU", label: "用户 → 菜单" },
  { value: "MENU_USER", label: "菜单 → 用户" },
  { value: "USER_RES", label: "用户 → 资源" },
  { value: "RES_USER", label: "资源 → 用户" },
  { value: "USER_BIZ", label: "用户 → 业务" },
  { value: "BIZ_USER", label: "业务 → 用户" }
];

const STATUS_MAP: Record<PermExportRecord["status"], { label: string; tag: "warning" | "success" | "danger" }> = {
  RUNNING: { label: "导出中", tag: "warning" },
  DONE: { label: "已完成", tag: "success" },
  FAILED: { label: "失败", tag: "danger" }
};

const selectedTypes = ref<PermExportType[]>([]);
const currentTask = ref<PermExportTask | null>(null);
const startLoading = ref(false);
const exporting = computed(() => currentTask.value?.status === "RUNNING");

const typeLabel = (type: PermExportType | null) =>
  TYPE_OPTIONS.find(opt => opt.value === type)?.label ?? "准备中";
const formatTypes = (types: string) =>
  (types || "")
    .split(",")
    .filter(Boolean)
    .map(t => TYPE_OPTIONS.find(opt => opt.value === t)?.label ?? t)
    .join("、");

// 当前任务每约2秒轮询一次（可能由他人发起，不区分归属统一展示）
let pollTimer: ReturnType<typeof setInterval> | undefined;
const startPolling = () => {
  if (!pollTimer) pollTimer = setInterval(refreshCurrent, 2000);
};
const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
};
const refreshCurrent = async () => {
  try {
    const { data } = await permApi().exportCurrent();
    const prev = currentTask.value;
    currentTask.value = data;
    if (prev?.status === "RUNNING" && (!data || data.status !== "RUNNING")) {
      //运行中任务已结束：停轮询、刷历史并提示（flag 已移除时 data 为 null）
      stopPolling();
      if (data?.status === "DONE") {
        ElNotification({ title: "导出完成", message: "导出文件已生成，可在导出历史中下载", type: "success" });
      } else if (data) {
        ElNotification({ title: "导出失败", message: data.error || "导出失败，详见导出历史", type: "error" });
      } else {
        ElNotification({ title: "提示", message: "导出已结束，可在导出历史中查看结果", type: "info" });
      }
      historyTableRef.value?.search();
    }
    if (data?.status === "RUNNING") startPolling();
  } catch {
    //全局拦截器已弹错，这里仅停止轮询避免重复报错
    stopPolling();
  }
};

const historyTableRef = ref<ProTableInstance>();
const historyColumns = reactive<ColumnProps<PermExportRecord>[]>([
  { prop: "createTime", label: "导出时间", width: 170 },
  { prop: "userName", label: "发起人", minWidth: 100 },
  { prop: "types", label: "导出类型", minWidth: 240 },
  { prop: "status", label: "状态", width: 90 },
  { prop: "processedRows", label: "导出行数", width: 110 },
  { prop: "error", label: "失败原因", minWidth: 240 },
  { prop: "operation", label: "操作", width: 80, fixed: "right" }
]);

const onStart = async () => {
  startLoading.value = true;
  try {
    const { data } = await permApi().exportStart(selectedTypes.value);
    currentTask.value = {
      taskId: data,
      types: [...selectedTypes.value],
      status: "RUNNING",
      currentType: null,
      processedRows: 0,
      error: null,
      userId: "",
      userName: ""
    };
    startPolling();
  } finally {
    startLoading.value = false;
  }
};

const onClear = () => {
  ElMessageBox.confirm("确定清空全部导出历史吗？对应的历史文件将一并删除，运行中的导出不受影响。", "清空历史", {
    type: "warning"
  })
    .then(async () => {
      await permApi().exportClear();
      historyTableRef.value?.search();
    })
    .catch(() => {});
};

// 进入页面（含页签切回）恢复当前任务订阅，离开/销毁时停止轮询
onMounted(refreshCurrent);
onActivated(refreshCurrent);
onDeactivated(stopPolling);
onUnmounted(stopPolling);
</script>
<style lang="scss" scoped>
// 页面根打通高度链（ProTable 根 height:100% 依赖有高度的父级），矮窗口下历史表格在卡片内滚动而不被裁切
.perm-export-page {
  display: flex;
  flex-direction: column;
  height: 100%;

  .perm-export-card {
    flex-shrink: 0;
  }

  .history-card {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;

    :deep(.el-card__body) {
      flex: 1;
      min-height: 0;
    }
  }
}

.perm-export-card {
  width: 640px;
  margin-bottom: 12px;

  .type-group {
    display: flex;
    flex-wrap: wrap;
    margin: 16px 0;

    .el-checkbox {
      width: 180px;
      margin-right: 0;
    }
  }

  .current-task {
    .current-task-head {
      display: flex;
      align-items: center;
      gap: 8px;

      .current-task-title {
        font-weight: 600;
      }

      .current-task-starter {
        color: var(--el-text-color-secondary);
      }
    }

    .current-task-progress {
      margin-top: 10px;
      color: var(--el-text-color-secondary);
    }
  }
}

.history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.error-text {
  display: block;
  overflow: hidden;
  color: var(--el-color-danger);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<style lang="scss">
// 失败原因提示会挂载到 body 下，不能用 scoped 样式；内容较长时限宽换行
.perm-export-error-tip {
  max-width: 560px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
