<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="true"
      :request-api="taskApi().getList"
      :default-sort="{ prop: 'lastRunTime', order: 'descending' }"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader="scope">
        <el-button circle plain type="primary" @click="openDialog()">
          <Icon icon="carbon:task-add" width="20" />
        </el-button>
        <el-popconfirm title="确定删除选中的任务？" width="200" @confirm="batchDelete(scope.selectedListIds)">
          <template #reference>
            <span>
              <el-button :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
        <el-tooltip :enterable="false" content="查看内置任务列表" effect="dark" placement="top">
          <el-button circle plain type="warning" @click="openBuildInListDialog()">
            <Icon icon="carbon:task-view" width="20" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" content="查看计划执行记录" effect="dark" placement="top">
          <el-button circle plain type="info" @click="openFireDialog()">
            <Icon icon="carbon:list-checked" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-tooltip :enterable="false" content="脚本版本历史" effect="dark" placement="top">
          <el-button
            class="minBtn"
            icon="Files"
            link
            type="primary"
            @click="openVersionDialog(scope.row)"
          />
        </el-tooltip>
        <el-popconfirm
          :hide-after="0"
          :title="`确定立即执行一次任务[${scope.row.name}]？`"
          width="200"
          @confirm="runOnce(scope.row)"
        >
          <template #reference>
            <span class="minBtn">
              <el-tooltip :enterable="false" content="立即执行一次任务" effect="dark" placement="top">
                <el-button class="minBtn" link type="warning">
                  <Icon icon="mdi:numeric-1-circle-outline" />
                </el-button>
              </el-tooltip>
            </span>
          </template>
        </el-popconfirm>
        <el-tooltip :enterable="false" content="查看任务日志" effect="dark" placement="top">
          <el-button class="minBtn" link type="info" @click="toJobLog(scope.row)">
            <Icon icon="carbon:document" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" content="查看该任务的计划执行记录" effect="dark" placement="top">
          <el-button class="minBtn" link type="info" @click="openFireDialog(scope.row.name)">
            <Icon icon="carbon:list-checked" />
          </el-button>
        </el-tooltip>
        <el-tooltip v-if="scope.row.taskType === 'DATA_FLOW'" :enterable="false" content="数据流记录" effect="dark" placement="top">
          <el-button class="minBtn" link type="primary" @click="toFlowRun(scope.row)">
            <Icon icon="carbon:flow" />
          </el-button>
        </el-tooltip>
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除任务[${scope.row.name}]？`"
          width="200"
          @confirm="batchDelete([scope.row.id || ''])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button :loading="deletingId === scope.row.id" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <TaskDialog ref="taskDialogRef" @on-data-change="reload" />
    <!-- 脚本版本历史（查看 / 恢复；恢复=生成新版本并重新调度，任务配置不变） -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="脚本版本历史"
      :fetch-versions="fetchTaskVersions"
      :restore="restoreTaskVersion"
      :page-size="20"
      :pagination="false"
      restore-scope-text="该版本的脚本内容将写入任务并立即重新调度，任务名称 / cron / 超时 / 并发等配置均不变"
      keep-scope-text="不删除任何历史版本；恢复本身会生成一个新版本（版本号继续递增），所选历史版本内容不变"
      footer-tip="最多保留最近 20 个版本；修改脚本才会生成版本，仅修改 cron 等配置不影响版本号。"
      @changed="reload"
    />
    <BuildInListDialog ref="buildInListDialogRef" />
    <FireDialog ref="fireDialogRef" />
  </div>
</template>

<script lang="tsx" setup>
import { taskApi } from "@/api/modules/system/task";
import { hasPerms, PERMS } from "@/utils/perms";
import ProTable from "@/components/ProTable/index.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import TaskDialog from "./taskDialog.vue";
import BuildInListDialog from "./buildInListDialog.vue";
import FireDialog from "./fireDialog.vue";
import { Icon } from "@iconify/vue/offline";
import { reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { ElMessage, ElMessageBox } from "element-plus";
import { router } from "@/routers";

const proTableRef = ref<ProTableInstance>();
const taskDialogRef = ref<InstanceType<typeof TaskDialog>>();
const buildInListDialogRef = ref<InstanceType<typeof BuildInListDialog>>();
const fireDialogRef = ref<InstanceType<typeof FireDialog>>();
const columns = reactive<ColumnProps<Task>[]>([
  { type: "selection", fixed: "left", width: 50 },
  {
    prop: "name",
    minWidth: 140,
    label: "任务名",
    search: { el: "input" }
  },
  {
    prop: "taskType",
    label: "类型",
    width: 110,
    render: scope =>
      scope.row.taskType === "DATA_FLOW" ? <el-tag type="success">数据处理流</el-tag> : <el-tag type="info">脚本</el-tag>
  },
  {
    prop: "cronExpression",
    label: "cron表达式",
    minWidth: 140,
    render: scope => scope.row.cronExpression || <span>-</span>
  },
  {
    prop: "version",
    label: "脚本版本",
    width: 100,
    render: scope => {
      return scope.row.version ? <el-tag type="info">v{scope.row.version}</el-tag> : <span>-</span>;
    }
  },
  {
    prop: "lastRunTime",
    label: "上次运行时间",
    sortable: true,
    width: 160,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  {
    prop: "nextRunTime",
    label: "下次运行时间",
    sortable: true,
    width: 160,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  {
    prop: "company",
    minWidth: 140,
    label: "公司/租户",
    search: { el: "input" }
  },
  {
    prop: "user",
    minWidth: 140,
    label: "用户",
    search: { el: "input" }
  },
  {
    prop: "concurrent",
    label: "允许并发",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定对任务[${scope.row.name}]${scope.row.concurrent ? "禁用" : "启用"}并发执行？`}
          onConfirm={() => changeConcurrent(scope.row)}
          width={200}
          hide-after={0}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.concurrent}
                active-value={true}
                inactive-value={false}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "scheduleMode",
    label: "调度语义",
    width: 150,
    search: { el: "select" },
    enum: [
      { label: "全集群单次", value: "CLUSTER_SINGLE" },
      { label: "每节点各一次", value: "ALL_NODES" },
      { label: "仅主节点", value: "LEADER_ONLY" }
    ],
    changeSortable: true,
    render: scope => {
      return (
        <el-select
          model-value={scope.row.scheduleMode || "CLUSTER_SINGLE"}
          size="small"
          onChange={(val: TaskScheduleMode) => changeScheduleMode(scope.row, val)}
        >
          <el-option label="全集群单次" value="CLUSTER_SINGLE" />
          <el-option label="每节点各一次" value="ALL_NODES" />
          <el-option label="仅主节点" value="LEADER_ONLY" />
        </el-select>
      );
    }
  },
  {
    prop: "enable",
    label: "状态",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    changeSortable: true,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}任务[${scope.row.name}]？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "operation", label: "操作", width: 250, fixed: "right" }
]);
const deletingId = ref("");
const versionDialogVisible = ref(false);
/** 当前查看版本历史的任务 id（版本接口按任务查询） */
const versionTaskId = ref("");
const openVersionDialog = (row: Task) => {
  versionTaskId.value = row.id || "";
  versionDialogVisible.value = true;
};
/** 版本列表（接口不分页，最多 20 条，直接整体下发） */
const fetchTaskVersions = () => taskApi().getVersions(versionTaskId.value);
/** 恢复历史脚本：后端生成新版本并重新调度，弹窗触发 changed 后由列表刷新 */
const restoreTaskVersion = (version: number) => taskApi().restoreVersion(versionTaskId.value, version);
const openBuildInListDialog = () => {
  buildInListDialogRef.value?.open();
};
//打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: Task = {} as Task) => {
  taskDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    }
  });
};
const runOnce = (row: Task) => {
  taskApi()
    .runOnce(row.id!)
    .then(() => {
      ElMessage.success("任务已开始执行，请到日志页面查看运行结果");
      proTableRef.value?.getTableList();
    });
};
const toJobLog = (row: Task) => {
  const jobId = row.id || "0";
  router.push("/system/task/log/id/" + jobId);
};
/** 数据处理流任务的数据流记录（按宿主归属查询） */
const toFlowRun = (row: Task) => {
  router.push({ path: "/system/dyapi/run", query: { ownerType: "TASK", ownerId: row.id, ownerName: row.name } });
};
const changeStatus = (row: Task) => {
  row.enable = !row.enable;
  taskApi()
    .changeStatus(row.id!, row.enable)
    .then(() => {
      ElMessage.success("操作成功！");
      proTableRef.value?.getTableList();
    })
    .catch(() =>
      setTimeout(() => {
        row.enable = !row.enable;
      }, 200)
    );
};
const changeConcurrent = (row: Task) => {
  row.concurrent = !row.concurrent;
  taskApi()
    .changeConcurrent(row.id!, row.concurrent)
    .then(() => {
      ElMessage.success("操作成功！");
      proTableRef.value?.getTableList();
    })
    .catch(() =>
      setTimeout(() => {
        row.concurrent = !row.concurrent;
      }, 200)
    );
};
const scheduleModeLabel: Record<TaskScheduleMode, string> = {
  CLUSTER_SINGLE: "全集群单次",
  ALL_NODES: "每节点各一次",
  LEADER_ONLY: "仅主节点"
};
const changeScheduleMode = (row: Task, val: TaskScheduleMode) => {
  const old = row.scheduleMode || "CLUSTER_SINGLE";
  if (val === old) {
    return;
  }
  ElMessageBox.confirm(`确定将任务[${row.name}]的调度语义改为「${scheduleModeLabel[val]}」？`, "提示", {
    type: "warning"
  })
    .then(() => {
      row.scheduleMode = val;
      taskApi()
        .changeScheduleMode(row.id!, val)
        .then(() => {
          ElMessage.success("操作成功！");
          proTableRef.value?.getTableList();
        })
        .catch(() => {
          row.scheduleMode = old;
          proTableRef.value?.getTableList();
        });
    })
    .catch(() => {
      row.scheduleMode = old;
      proTableRef.value?.getTableList();
    });
};
const openFireDialog = (jobKey?: string) => {
  fireDialogRef.value?.open(jobKey);
};
const reload = () => {
  proTableRef.value?.getTableList();
};
const batchDelete = (ids: string[]) => {
  taskApi()
    .delete(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      proTableRef.value?.getTableList();
    });
};
</script>
<style lang="scss" scoped>
button + span {
  margin-left: 12px;
}
span + button {
  margin-left: 12px;
}
</style>
