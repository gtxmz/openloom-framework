<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    align-center
    destroy-on-close
    draggable
    width="1400px"
  >
    <el-tabs v-model="activeTab" class="task-tabs" :class="{ 'task-tabs--plain': !isDataFlowTask }" type="border-card">
      <el-tab-pane label="任务配置" name="config">
    <el-scrollbar always class="task-config-scroll">
      <el-form ref="taskDialogFormRef" :model="state.form" :rules="rules" label-width="120px">
        <el-row :gutter="20" style="margin: 0">
          <el-col :span="12">
            <el-form-item label="任务名称" prop="name">
              <el-input v-model="state.form.name" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="任务类型" prop="taskType">
              <el-radio-group v-model="state.form.taskType" :disabled="viewMode">
                <el-radio value="SCRIPT">Java 脚本</el-radio>
                <el-radio value="DATA_FLOW">数据处理流</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="cron" prop="cronExpression">
              <CrontabInput v-model="state.form.cronExpression" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item prop="concurrent">
              <template #label>
                <span class="icon-container">
                  允许并发
                  <IconHelp>若不允许并发，则只要任务没有执行完成<br />后续触发的任务将会忽略，不会执行</IconHelp>
                </span>
              </template>
              <el-switch v-model="state.form.concurrent" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item prop="runOnce">
              <template #label>
                <span class="icon-container">
                  立即执行一次
                  <IconHelp>任务更新后会立马执行一次，后续按照cron表达式触发执行</IconHelp>
                </span>
              </template>
              <el-switch v-model="state.form.runOnce" :disabled="viewMode" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item prop="scheduleMode">
              <template #label>
                <span class="icon-container">
                  调度语义
                  <IconHelp>
                    全集群单次：每次触发全集群只执行一次（默认）<br />
                    每节点各一次：每个在线节点各执行一次<br />
                    仅主节点：仅当前主节点执行，切换后由新主节点接管
                  </IconHelp>
                </span>
              </template>
              <el-select v-model="state.form.scheduleMode" :disabled="viewMode" style="width: 100%">
                <el-option label="全集群单次" value="CLUSTER_SINGLE" />
                <el-option label="每节点各一次" value="ALL_NODES" />
                <el-option label="仅主节点" value="LEADER_ONLY" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="启用" prop="enable">
              <el-switch v-model="state.form.enable" :disabled="viewMode" :before-change="beforeEnableChange" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item prop="compId">
              <template #label>
                <span class="icon-container"> 公司/租户<IconHelp>将该任务执行时增加公司/租户的上下文限制</IconHelp> </span>
              </template>
              <el-select
                v-model="state.form.compId"
                :disabled="viewMode"
                clearable
                placeholder="下拉选择"
                @change="state.form.userId = ''"
              >
                <el-option v-for="item in compList" :key="item.id" :label="item.code + ',' + item.name" :value="item.id!" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item prop="userId">
              <template #label>
                <span class="icon-container">
                  用户
                  <IconHelp>
                    将该任务执行时增加人员信息上下文<br />
                    权限控制将基于该用户<br />
                    先选择公司/租户后才能选择人员
                  </IconHelp>
                </span>
              </template>
              <SelectUser v-model="state.form.userId" :compId="state.form.compId" :disabled="!state.form.compId || viewMode" />
            </el-form-item>
          </el-col>
          <el-col v-if="isScriptTask" :span="12">
            <el-form-item prop="timeout">
              <template #label>
                <span class="icon-container">
                  执行超时
                  <IconHelp>脚本执行超时时间（秒），超过即中断并记录失败；留空按场景默认（300 秒）</IconHelp>
                </span>
              </template>
              <el-input-number v-model="state.form.timeout" :disabled="viewMode" :min="1" :max="86400" :step="1" placeholder="默认" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item prop="zone">
              <template #label>
                <span class="icon-container">
                  调度时区
                  <IconHelp>cron 触发时刻与下次运行时间按该时区计算<br />留空按 Asia/Shanghai</IconHelp>
                </span>
              </template>
              <el-select
                v-model="state.form.zone"
                :disabled="viewMode"
                allow-create
                clearable
                default-first-option
                filterable
                placeholder="默认 Asia/Shanghai"
                style="width: 100%"
              >
                <el-option v-for="tz in ZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="isScriptTask" :span="24">
            <el-form-item prop="script">
              <template #label>
                <span class="icon-container">
                  Java脚本<IconHelp>脚本执行前添加了log变量，可以在脚本中直接使用log.info等方法</IconHelp>
                </span>
              </template>
              <MonacoEditor v-model="state.form.script" :disabled="viewMode" height="500" :completion-provider="taskContextProvider" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="description">
              <el-input v-model="state.form.description" :disabled="viewMode" :rows="3" type="textarea" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane v-if="isDataFlowTask" label="流程设计" name="flow" lazy>
        <div class="task-flow-pane">
          <DataFlowDesignPanel
            ref="flowPanelRef"
            :model-value="flowModel"
            :node-types="flowNodeTypes"
            :datasources="flowDatasources"
            scene="TASK"
            :owner-id="state.form.id ?? ''"
            @update:model-value="onFlowChange"
          />
        </div>
      </el-tab-pane>
    </el-tabs>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { createContextCompletionProvider } from "@/components/MonacoEditor/contextCompletion";
import { taskApi } from "@/api/modules/system/task";
import { dataFlow } from "@/api/modules/system/dataFlow";
import { datasourceApi } from "@/api/modules/system/datasource";
import DataFlowDesignPanel from "@/components/DataFlowEditor/DataFlowDesignPanel.vue";
import type { DfDefinition, DfNodeTypeMeta } from "@/components/DataFlowEditor/types/meta";
import CrontabInput from "@/components/Crontab/index.vue";
import { companyApi } from "@/api/modules/system/company";
import SelectUser from "@/components/SelectUser/index.vue";
import IconHelp from "@/components/IconHelp/index.vue";

const taskDialogFormRef = ref<FormInstance>();
const [state, reset] = useResettableReactive<TaskDialogProps>({
  form: {
    id: "",
    name: "",
    description: "",
    script: "",
    taskType: "SCRIPT",
    flowDefinition: undefined,
    zone: undefined,
    cronExpression: "",
    enable: false,
    concurrent: true,
    runOnce: false,
    scheduleMode: "CLUSTER_SINGLE",
    timeout: undefined
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const loading = ref(false);
const compList = ref<Company[]>([]);
const viewMode = ref(true);
const isScriptTask = computed(() => (state.form.taskType ?? "SCRIPT") === "SCRIPT");
const isDataFlowTask = computed(() => state.form.taskType === "DATA_FLOW");

// ==================== 调度时区 ====================
/** 时区候选（可输入任意 IANA 时区，留空按 Asia/Shanghai） */
const ZONE_OPTIONS = ["Asia/Shanghai", "UTC", "Asia/Tokyo", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles"];

// ==================== 流程设计（数据处理流任务） ====================
const activeTab = ref<"config" | "flow">("config");
const flowPanelRef = ref<InstanceType<typeof DataFlowDesignPanel>>();
/** 画布定义（页签未渲染时的唯一真相；页签打开后以画布实时定义为准） */
const flowModel = ref<DfDefinition | null>(null);
const flowNodeTypes = ref<DfNodeTypeMeta[]>([]);
const flowDatasources = ref<Array<{ name: string; label?: string; dbType?: string }>>([]);

/** 解析已存流程定义（损坏按未配置处理） */
const parseFlow = (text?: string): DfDefinition | null => {
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** 加载画布元数据：节点库按 TASK 场景下发（不含「接口输出」），数据源同名清单 */
const loadFlowMeta = async () => {
  if (flowNodeTypes.value.length === 0) {
    try {
      flowNodeTypes.value = (await dataFlow().nodeTypes("TASK")).data || [];
    } catch (_) {
      flowNodeTypes.value = [];
    }
  }
  if (flowDatasources.value.length === 0) {
    try {
      const list = (await datasourceApi().getList()).data || [];
      flowDatasources.value = list
        .filter(ds => ds.enable)
        .map(ds => ({ name: ds.name, label: ds.defaults ? "默认数据源" : ds.dbTypeName, dbType: ds.dbType }));
    } catch (_) {
      flowDatasources.value = [];
    }
  }
};

/** 画布变更同步到表单快照 */
const onFlowChange = (definition: DfDefinition) => {
  flowModel.value = definition;
};
/** 任务脚本上下文补全：脚本执行前注入 log，候选给出变量与三个日志级别的方法片段 */
const taskContextProvider = createContextCompletionProvider(
  [
    { insertText: "log", detail: "Logger", documentation: "任务脚本日志器，输出写入服务端日志文件" },
    {
      insertText: "log.info(${1:message})",
      label: "log.info",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 info 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    },
    {
      insertText: "log.warn(${1:message})",
      label: "log.warn",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 warn 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    },
    {
      insertText: "log.error(${1:message})",
      label: "log.error",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 error 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    }
  ],
  [".", "$"]
);
//表单验证规则（cron 非必填：未填写时任务强制停用，仅支持手动立即执行；脚本仅脚本任务必填）
const rules = computed<FormRules<Task>>(() => ({
  name: [{ required: true, message: "任务名称不能为空", trigger: "blur" }],
  ...(isScriptTask.value ? { script: [{ required: true, message: "任务脚本不能为空", trigger: "blur" }] } : {})
}));
/** cron 为空时不允许启用（与后端口径一致） */
const beforeEnableChange = () => {
  if (!state.form.cronExpression) {
    ElMessage.warning("请先设置cron表达式再启用任务");
    return false;
  }
  return true;
};
//清空 cron 后任务自动转为未启用
watch(
  () => state.form.cronExpression,
  val => {
    if (!val && !viewMode.value) {
      state.form.enable = false;
    }
  }
);
//切到数据处理流任务时预载画布元数据（节点库按 TASK 场景过滤）
watch(
  () => state.form.taskType,
  val => {
    activeTab.value = "config";
    if (val === "DATA_FLOW") {
      loadFlowMeta();
    }
  }
);
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const acceptParams = (params: TaskDialogProps) => {
  state.dialog.mode = params.dialog.mode;
  viewMode.value = params.dialog.mode === "view";
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
    if (!state.form.taskType) state.form.taskType = "SCRIPT";
    if (!state.form.scheduleMode) state.form.scheduleMode = "CLUSTER_SINGLE";
  } else {
    reset();
    if (params.form !== ({} as Task)) {
      Object.keys(params.form).forEach(key => {
        state.form[key] = deepClone(params.form[key]);
      });
    }
    if (!state.form.taskType) state.form.taskType = "SCRIPT";
    if (!state.form.scheduleMode) state.form.scheduleMode = "CLUSTER_SINGLE";
  }
  taskDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
  activeTab.value = "config";
  flowModel.value = isDataFlowTask.value ? parseFlow(state.form.flowDefinition) : null;
  if (isDataFlowTask.value) {
    loadFlowMeta();
  }
};
const onSubmit = () => {
  if (isDataFlowTask.value) {
    const definition = flowPanelRef.value?.getDefinition() ?? flowModel.value;
    if (!definition || !definition.nodes?.length) {
      activeTab.value = "flow";
      ElMessage.warning("请先在「流程设计」中编排流程（至少一个节点）");
      return;
    }
    const flowError = flowPanelRef.value?.validate?.() ?? "";
    if (flowError) {
      activeTab.value = "flow";
      ElMessage.warning(flowError);
      return;
    }
    state.form.flowDefinition = JSON.stringify(definition);
  }
  loading.value = true;
  taskDialogFormRef.value?.validate(async valid => {
    if (valid) {
      const payload: Task = { ...state.form };
      //数据处理流任务不提交脚本内容；脚本任务不携带流程定义
      if (payload.taskType === "DATA_FLOW") {
        payload.script = "";
      } else {
        payload.flowDefinition = undefined;
      }
      taskApi()
        .addOrUpdate(payload)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => (loading.value = false));
    } else {
      loading.value = false;
    }
  });
};
onMounted(() => {
  // 任务管理仅超管可用，公司/租户列表取超管接口
  companyApi()
    .getList({})
    .then(res => {
      compList.value = res.data;
    });
});
defineExpose({
  acceptParams
});
</script>

<style lang="scss" scoped>
.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
}
.task-tabs {
  // 固定总高：脚本模式无表头、数据流模式多一行表头，内容区用 flex 自适应，切换类型时对话框高度不变
  display: flex;
  flex-direction: column;
  height: 700px;
  box-sizing: border-box;

  :deep(.el-tabs__header) {
    flex: none;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    padding: 0;
  }

  :deep(.el-tab-pane) {
    height: 100%;
  }

  // 页签内容区不加内边距，上下留白按页签各自控制
  &:not(.task-tabs--plain) .task-config-scroll {
    height: calc(100% - 32px);
    margin: 16px 0;
  }

  &.task-tabs--plain {
    // border-card 的边框在根节点上，只隐藏表头时需一并去掉外框
    border: none;

    :deep(.el-tabs__header) {
      display: none;
    }
  }
}
.task-config-scroll {
  height: 100%;
}
.task-flow-pane {
  // 工具条 52px 高、按钮 32px 垂直居中，自带上下各 10px 留白；
  // 顶部再加外边距会让按钮上方空一截、下方对不齐，故顶部留 0
  height: calc(100% - 16px);
  margin: 0 0 16px;
  padding: 0 12px;
  box-sizing: border-box;
}
:deep(.el-cascader) {
  width: 100%;
}
:deep(.el-form--small .el-form-item) {
  margin-bottom: 5px;
}
:deep(.pop_btn) {
  margin: 0;
}
:deep(.popup-result) {
  margin: 10px 0;
}
:deep(.pop_btn button) {
  height: 32px;
}
:deep(.el-dialog__header) {
  height: 24px;
}
</style>
