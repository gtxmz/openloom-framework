import type { OnlineCompExample } from "./types";

const PC_SOURCE = `<template>
  <div class="flow-todo" :class="{ 'is-locked': locked }">
    <div class="flow-todo__bar">
      <span class="flow-todo__title">{{ title }}</span>
      <el-radio-group v-model="state" size="small" @change="reload">
        <el-radio-button value="PENDING">待办</el-radio-button>
        <el-radio-button value="DONE">已办</el-radio-button>
      </el-radio-group>
      <el-input
        v-model="keyword"
        size="small"
        clearable
        placeholder="标题或节点关键字"
        style="width: 180px"
        @keyup.enter="reload"
      />
      <el-button size="small" :loading="loading" @click="reload">刷新</el-button>
    </div>

    <el-table
      v-loading="loading"
      :data="rows"
      size="small"
      highlight-current-row
      style="width: 100%"
      @row-click="openTask"
    >
      <el-table-column prop="instanceTitle" label="流程标题" min-width="180" show-overflow-tooltip />
      <el-table-column prop="businessName" label="业务" width="110" />
      <el-table-column prop="nodeName" label="当前节点" width="110" />
      <el-table-column prop="initiatorName" label="发起人" width="90" />
      <el-table-column prop="createTime" label="到达时间" width="150" />
      <el-table-column label="状态" width="80">
        <template #default="{ row }">
          <el-tag size="small" :type="row.state === 'PENDING' ? 'warning' : 'success'">
            {{ row.state === "PENDING" ? "待办" : "已办" }}
          </el-tag>
        </template>
      </el-table-column>
    </el-table>

    <div class="flow-todo__pager">
      <el-pagination
        v-model:current-page="pageNum"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        size="small"
        background
        @current-change="load"
      />
    </div>
    <el-empty v-if="!rows.length && !loading" description="暂无数据" :image-size="60" />

    <el-drawer v-model="visible" :title="form?.title || '流程任务'" size="480px">
      <div v-loading="detailLoading" class="flow-detail">
        <el-descriptions :column="2" size="small" border>
          <el-descriptions-item label="当前节点">{{ form?.nodeName || "—" }}</el-descriptions-item>
          <el-descriptions-item label="实例状态">{{ instanceStateText }}</el-descriptions-item>
        </el-descriptions>

        <div v-if="businessEntries.length" class="flow-detail__block">
          <div class="flow-detail__caption">业务数据</div>
          <el-descriptions :column="1" size="small" border>
            <el-descriptions-item v-for="entry in businessEntries" :key="entry[0]" :label="entry[0]">
              {{ entry[1] }}
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <div v-if="steps.length" class="flow-detail__block">
          <div class="flow-detail__caption">流程进度</div>
          <el-timeline>
            <el-timeline-item
              v-for="step in steps"
              :key="step.key"
              :timestamp="step.time"
              :type="step.type"
              placement="top"
            >
              <div class="flow-step">
                <span class="flow-step__name">{{ step.name }}</span>
                <span class="flow-step__state">{{ step.stateText }}</span>
                <span v-if="step.operators" class="flow-step__ops">{{ step.operators }}</span>
              </div>
            </el-timeline-item>
          </el-timeline>
        </div>

        <template v-if="canOperate">
          <div class="flow-detail__block">
            <div class="flow-detail__caption">处理意见</div>
            <el-input v-model="comment" type="textarea" :rows="3" placeholder="退回时必填" />
          </div>
          <div v-if="rejectTargets.length > 1" class="flow-detail__block">
            <div class="flow-detail__caption">退回目标</div>
            <el-radio-group v-model="rejectTargetNodeId">
              <el-radio v-for="target in rejectTargets" :key="target.nodeId" :value="target.nodeId">
                {{ target.nodeName }}
              </el-radio>
            </el-radio-group>
          </div>
          <div class="flow-detail__actions">
            <el-button :loading="submitting" type="primary" @click="doApprove">批准</el-button>
            <el-button :loading="submitting" type="danger" plain @click="doReject">退回</el-button>
          </div>
        </template>
        <el-alert
          v-else-if="form?.taskProcessed"
          type="info"
          :closable="false"
          show-icon
          title="该任务已处理，仅展示只读信息"
        />
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface FlowTaskRow {
  id: string | number;
  instanceId?: string | number;
  instanceTitle?: string;
  billNo?: string;
  businessName?: string;
  nodeName?: string;
  initiatorName?: string;
  createTime?: string;
  state?: string;
}

interface FlowNodeStatus {
  nodeId: string;
  status: string;
  operators?: Array<{ userName?: string }>;
  startTime?: string;
  endTime?: string;
}

interface FlowForm {
  instanceId?: string | number;
  myTaskId?: string | number;
  title?: string;
  nodeName?: string;
  state?: string;
  taskProcessed?: boolean;
  data?: Record<string, any>;
  /** 退回候选目标（由后端按节点驳回策略计算；多于一个时须由审批人选择） */
  rejectTargets?: Array<{ nodeId?: string; nodeName?: string }>;
  progress?: {
    definition?: { nodes?: Array<{ id: string; name?: string }> };
    status?: { nodeStatuses?: FlowNodeStatus[] };
  };
}

interface FlowStep {
  key: string;
  name: string;
  stateText: string;
  type: "primary" | "success" | "info" | "warning";
  time: string;
  operators: string;
}

const props = withDefaults(
  defineProps<{
    title?: string;
    pageSize?: number;
    defaultState?: "PENDING" | "DONE";
    disabled?: boolean;
    readonly?: boolean;
  }>(),
  {
    title: "我的待办",
    pageSize: 10,
    defaultState: "PENDING",
    disabled: false,
    readonly: false
  }
);

const emit = defineEmits<{
  operated: [payload: { action: "approve" | "reject"; taskId: string }];
}>();

const locked = computed(() => props.disabled || props.readonly);

const rows = ref<FlowTaskRow[]>([]);
const pageNum = ref(1);
const total = ref(0);
const keyword = ref("");
const state = ref<"PENDING" | "DONE">(props.defaultState);
const loading = ref(false);

const visible = ref(false);
const detailLoading = ref(false);
const submitting = ref(false);
const form = ref<FlowForm | null>(null);
const comment = ref("");
/** 退回目标节点ID（候选唯一时可不传；多候选时由用户选择后提交） */
const rejectTargetNodeId = ref("");
/** 当前节点的退回候选目标 */
const rejectTargets = computed(() => form.value?.rejectTargets ?? []);

const instanceStateText = computed(() => form.value?.state || "—");

const canOperate = computed(
  () => !locked.value && state.value === "PENDING" && !form.value?.taskProcessed && !!form.value?.myTaskId
);

const businessEntries = computed<Array<[string, string]>>(() =>
  Object.entries(form.value?.data ?? {})
    .filter(([key]) => !key.startsWith("__") && key !== "version")
    .slice(0, 8)
    .map(([key, value]) => [key, value == null ? "" : String(value)])
);

const steps = computed<FlowStep[]>(() => {
  const statuses = form.value?.progress?.status?.nodeStatuses ?? [];
  const nodes = form.value?.progress?.definition?.nodes ?? [];
  const nameOf = (nodeId: string) => nodes.find(node => node.id === nodeId)?.name || nodeId;
  return statuses.map(status => ({
    key: status.nodeId,
    name: nameOf(status.nodeId),
    stateText: stateTextOf(status.status),
    type: timelineTypeOf(status.status),
    time: status.endTime || status.startTime || "",
    operators: (status.operators ?? [])
      .map(operator => operator.userName || "")
      .filter(Boolean)
      .join("、")
  }));
});

function stateTextOf(status: string): string {
  if (status === "completed") return "已完成";
  if (status === "active") return "进行中";
  if (status === "skipped") return "已跳过";
  return "未到达";
}

function timelineTypeOf(status: string): FlowStep["type"] {
  if (status === "completed") return "success";
  if (status === "active") return "primary";
  if (status === "skipped") return "info";
  return "warning";
}

async function load() {
  loading.value = true;
  try {
    const result = await sdk.flow.taskPage({
      pageNum: pageNum.value,
      pageSize: props.pageSize,
      keyword: keyword.value || undefined,
      state: state.value
    });
    rows.value = (result.data ?? []) as FlowTaskRow[];
    total.value = Number(result.total ?? 0);
  } catch (e) {
    rows.value = [];
    total.value = 0;
    sdk.ui.error("待办加载失败");
  } finally {
    loading.value = false;
  }
}

function reload() {
  pageNum.value = 1;
  return load();
}

async function openTask(row: FlowTaskRow) {
  visible.value = true;
  detailLoading.value = true;
  form.value = null;
  comment.value = "";
  try {
    form.value = await sdk.flow.taskForm({ taskId: String(row.id), device: "pc" });
    // 退回目标默认选中第一个候选（多候选时由用户改选）
    rejectTargetNodeId.value = form.value?.rejectTargets?.[0]?.nodeId || "";
    if (!form.value?.taskProcessed) void sdk.flow.markTaskRead({ taskId: String(row.id) });
  } catch (e) {
    sdk.ui.error("任务加载失败");
    visible.value = false;
  } finally {
    detailLoading.value = false;
  }
}

async function doApprove() {
  if (!form.value) return;
  try {
    await sdk.ui.confirm("确认批准该任务并推进流程？");
  } catch (e) {
    return;
  }
  await submitOperation("approve");
}

async function doReject() {
  if (!form.value) return;
  if (!comment.value.trim()) {
    sdk.ui.warning("退回必须填写处理意见");
    return;
  }
  if (rejectTargets.value.length > 1 && !rejectTargetNodeId.value) {
    sdk.ui.warning("请选择退回目标");
    return;
  }
  try {
    await sdk.ui.confirm("确认退回该任务？流程将按节点驳回策略回退。");
  } catch (e) {
    return;
  }
  await submitOperation("reject");
}

async function submitOperation(action: "approve" | "reject") {
  if (!form.value) return;
  const taskId = String(form.value.myTaskId);
  const instanceId = String(form.value.instanceId);
  submitting.value = true;
  try {
    const payload = {
      taskId,
      instanceId,
      comment: comment.value || undefined,
      // 退回目标：候选唯一时后端可不传，这里统一带上（多候选时为用户所选）
      targetNodeId: action === "reject" ? rejectTargetNodeId.value || undefined : undefined
    };
    if (action === "approve") await sdk.flow.approve(payload);
    else await sdk.flow.reject(payload);
    sdk.ui.success(action === "approve" ? "已批准" : "已退回");
    emit("operated", { action, taskId });
    visible.value = false;
    await load();
  } catch (e) {
    sdk.ui.error("操作失败");
  } finally {
    submitting.value = false;
  }
}

defineExpose({ load, reload, openTask });

onMounted(() => {
  void load();
});
<\/script>

<style scoped>
.flow-todo {
  padding: 4px;
}
.flow-todo.is-locked {
  opacity: 0.75;
}
.flow-todo__bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.flow-todo__title {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.flow-todo__pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
.flow-detail__block {
  margin-top: 14px;
}
.flow-detail__caption {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.flow-detail__actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}
.flow-step {
  display: flex;
  align-items: center;
  gap: 8px;
}
.flow-step__name {
  font-size: 13px;
  color: #303133;
}
.flow-step__state {
  font-size: 12px;
  color: #909399;
}
.flow-step__ops {
  font-size: 12px;
  color: #606266;
}
</style>
`;

const MOBILE_SOURCE = `<template>
  <div class="m-flow" :class="{ 'is-locked': locked }">
    <van-search v-model="keyword" placeholder="搜索标题或节点" @search="reload" @clear="reload" />
    <div class="m-flow__tabs">
      <span class="m-flow__tab" :class="{ 'is-active': state === 'PENDING' }" @click="switchState('PENDING')">待办</span>
      <span class="m-flow__tab" :class="{ 'is-active': state === 'DONE' }" @click="switchState('DONE')">已办</span>
    </div>

    <van-pull-refresh v-model="refreshing" @refresh="reload">
      <van-list
        v-model:loading="loading"
        :finished="finished"
        :immediate-check="false"
        finished-text="没有更多了"
        @load="loadMore"
      >
        <div v-for="row in rows" :key="row.id" class="m-flow__card" @click="openTask(row)">
          <div class="m-flow__card-head">
            <span class="m-flow__card-title">{{ row.instanceTitle || row.billNo || "未命名流程" }}</span>
            <van-tag :type="row.state === 'PENDING' ? 'warning' : 'success'">
              {{ row.state === "PENDING" ? "待办" : "已办" }}
            </van-tag>
          </div>
          <div class="m-flow__card-sub">{{ row.nodeName }} · {{ row.initiatorName || "—" }}</div>
          <div class="m-flow__card-time">{{ row.createTime || "" }}</div>
        </div>
        <van-empty v-if="!rows.length && !loading" description="暂无数据" />
      </van-list>
    </van-pull-refresh>

    <van-popup v-model:show="visible" position="bottom" round :style="{ height: '88%' }" :close-on-click-overlay="false">
      <div class="m-flow__detail">
        <div class="m-flow__detail-head">
          <span class="m-flow__detail-title">{{ form?.title || "流程任务" }}</span>
          <van-icon name="cross" @click="visible = false" />
        </div>
        <div v-if="detailLoading" class="m-flow__loading">加载中…</div>
        <template v-else>
          <van-cell-group inset>
            <van-cell title="当前节点" :value="form?.nodeName || '—'" />
            <van-cell title="实例状态" :value="form?.state || '—'" />
            <van-cell
              v-for="entry in businessEntries"
              :key="entry[0]"
              :title="entry[0]"
              :value="entry[1]"
            />
          </van-cell-group>

          <div v-if="steps.length" class="m-flow__block">
            <div class="m-flow__caption">流程进度</div>
            <div v-for="step in steps" :key="step.key" class="m-flow__step">
              <span class="m-flow__dot" :class="'is-' + step.type"></span>
              <div class="m-flow__step-main">
                <div class="m-flow__step-name">{{ step.name }}</div>
                <div class="m-flow__step-sub">{{ step.stateText }} {{ step.operators }}</div>
                <div class="m-flow__step-time">{{ step.time }}</div>
              </div>
            </div>
          </div>

          <template v-if="canOperate">
            <div class="m-flow__block">
              <div class="m-flow__caption">处理意见</div>
              <van-field v-model="comment" type="textarea" rows="3" autosize placeholder="退回时必填" />
            </div>
            <div v-if="rejectTargets.length > 1" class="m-flow__block">
              <div class="m-flow__caption">退回目标</div>
              <van-radio-group v-model="rejectTargetNodeId">
                <van-cell
                  v-for="target in rejectTargets"
                  :key="target.nodeId"
                  :title="target.nodeName"
                  clickable
                  @click="rejectTargetNodeId = target.nodeId || ''"
                >
                  <template #right-icon>
                    <van-radio :name="target.nodeId" />
                  </template>
                </van-cell>
              </van-radio-group>
            </div>
            <div class="m-flow__actions">
              <van-button type="primary" block :loading="submitting" @click="doApprove">批准</van-button>
              <van-button type="danger" plain block :loading="submitting" @click="doReject">退回</van-button>
            </div>
          </template>
          <van-notice-bar
            v-else-if="form?.taskProcessed"
            left-icon="info-o"
            text="该任务已处理，仅展示只读信息"
          />
        </template>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface FlowTaskRow {
  id: string | number;
  instanceId?: string | number;
  instanceTitle?: string;
  billNo?: string;
  businessName?: string;
  nodeName?: string;
  initiatorName?: string;
  createTime?: string;
  state?: string;
}

interface FlowNodeStatus {
  nodeId: string;
  status: string;
  operators?: Array<{ userName?: string }>;
  startTime?: string;
  endTime?: string;
}

interface FlowForm {
  instanceId?: string | number;
  myTaskId?: string | number;
  title?: string;
  nodeName?: string;
  state?: string;
  taskProcessed?: boolean;
  data?: Record<string, any>;
  /** 退回候选目标（由后端按节点驳回策略计算；多于一个时须由审批人选择） */
  rejectTargets?: Array<{ nodeId?: string; nodeName?: string }>;
  progress?: {
    definition?: { nodes?: Array<{ id: string; name?: string }> };
    status?: { nodeStatuses?: FlowNodeStatus[] };
  };
}

interface FlowStep {
  key: string;
  name: string;
  stateText: string;
  type: "primary" | "success" | "info" | "warning";
  time: string;
  operators: string;
}

const props = withDefaults(
  defineProps<{
    title?: string;
    pageSize?: number;
    defaultState?: "PENDING" | "DONE";
    disabled?: boolean;
    readonly?: boolean;
  }>(),
  {
    title: "我的待办",
    pageSize: 10,
    defaultState: "PENDING",
    disabled: false,
    readonly: false
  }
);

const emit = defineEmits<{
  operated: [payload: { action: "approve" | "reject"; taskId: string }];
}>();

const locked = computed(() => props.disabled || props.readonly);

const rows = ref<FlowTaskRow[]>([]);
const pageNum = ref(1);
const total = ref(0);
const keyword = ref("");
const state = ref<"PENDING" | "DONE">(props.defaultState);
const loading = ref(false);
const finished = ref(false);
const refreshing = ref(false);

const visible = ref(false);
const detailLoading = ref(false);
const submitting = ref(false);
const form = ref<FlowForm | null>(null);
const comment = ref("");
/** 退回目标节点ID（候选唯一时可不传；多候选时由用户选择后提交） */
const rejectTargetNodeId = ref("");
/** 当前节点的退回候选目标 */
const rejectTargets = computed(() => form.value?.rejectTargets ?? []);

const canOperate = computed(
  () => !locked.value && state.value === "PENDING" && !form.value?.taskProcessed && !!form.value?.myTaskId
);

const businessEntries = computed<Array<[string, string]>>(() =>
  Object.entries(form.value?.data ?? {})
    .filter(([key]) => !key.startsWith("__") && key !== "version")
    .slice(0, 8)
    .map(([key, value]) => [key, value == null ? "" : String(value)])
);

const steps = computed<FlowStep[]>(() => {
  const statuses = form.value?.progress?.status?.nodeStatuses ?? [];
  const nodes = form.value?.progress?.definition?.nodes ?? [];
  const nameOf = (nodeId: string) => nodes.find(node => node.id === nodeId)?.name || nodeId;
  return statuses.map(status => ({
    key: status.nodeId,
    name: nameOf(status.nodeId),
    stateText: stateTextOf(status.status),
    type: timelineTypeOf(status.status),
    time: status.endTime || status.startTime || "",
    operators: (status.operators ?? [])
      .map(operator => operator.userName || "")
      .filter(Boolean)
      .join("、")
  }));
});

function stateTextOf(status: string): string {
  if (status === "completed") return "已完成";
  if (status === "active") return "进行中";
  if (status === "skipped") return "已跳过";
  return "未到达";
}

function timelineTypeOf(status: string): FlowStep["type"] {
  if (status === "completed") return "success";
  if (status === "active") return "primary";
  if (status === "skipped") return "info";
  return "warning";
}

async function loadMore() {
  loading.value = true;
  try {
    const result = await sdk.flow.taskPage({
      pageNum: pageNum.value,
      pageSize: props.pageSize,
      keyword: keyword.value || undefined,
      state: state.value
    });
    const pageRows = (result.data ?? []) as FlowTaskRow[];
    rows.value = pageNum.value === 1 ? pageRows : [...rows.value, ...pageRows];
    total.value = Number(result.total ?? 0);
    finished.value = rows.value.length >= total.value;
    pageNum.value += 1;
  } catch (e) {
    finished.value = true;
    sdk.ui.error("待办加载失败");
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

async function reload() {
  pageNum.value = 1;
  rows.value = [];
  finished.value = false;
  await loadMore();
}

function switchState(next: "PENDING" | "DONE") {
  if (state.value === next) return;
  state.value = next;
  void reload();
}

async function openTask(row: FlowTaskRow) {
  visible.value = true;
  detailLoading.value = true;
  form.value = null;
  comment.value = "";
  try {
    form.value = await sdk.flow.taskForm({ taskId: String(row.id), device: "mobile" });
    // 退回目标默认选中第一个候选（多候选时由用户改选）
    rejectTargetNodeId.value = form.value?.rejectTargets?.[0]?.nodeId || "";
    if (!form.value?.taskProcessed) void sdk.flow.markTaskRead({ taskId: String(row.id) });
  } catch (e) {
    sdk.ui.error("任务加载失败");
    visible.value = false;
  } finally {
    detailLoading.value = false;
  }
}

async function doApprove() {
  if (!form.value) return;
  try {
    await sdk.ui.confirm("确认批准该任务并推进流程？");
  } catch (e) {
    return;
  }
  await submitOperation("approve");
}

async function doReject() {
  if (!form.value) return;
  if (!comment.value.trim()) {
    sdk.ui.warning("退回必须填写处理意见");
    return;
  }
  if (rejectTargets.value.length > 1 && !rejectTargetNodeId.value) {
    sdk.ui.warning("请选择退回目标");
    return;
  }
  try {
    await sdk.ui.confirm("确认退回该任务？流程将按节点驳回策略回退。");
  } catch (e) {
    return;
  }
  await submitOperation("reject");
}

async function submitOperation(action: "approve" | "reject") {
  if (!form.value) return;
  const taskId = String(form.value.myTaskId);
  const instanceId = String(form.value.instanceId);
  submitting.value = true;
  try {
    const payload = {
      taskId,
      instanceId,
      comment: comment.value || undefined,
      // 退回目标：候选唯一时后端可不传，这里统一带上（多候选时为用户所选）
      targetNodeId: action === "reject" ? rejectTargetNodeId.value || undefined : undefined
    };
    if (action === "approve") await sdk.flow.approve(payload);
    else await sdk.flow.reject(payload);
    sdk.ui.success(action === "approve" ? "已批准" : "已退回");
    emit("operated", { action, taskId });
    visible.value = false;
    await reload();
  } catch (e) {
    sdk.ui.error("操作失败");
  } finally {
    submitting.value = false;
  }
}

defineExpose({ reload, openTask });

onMounted(() => {
  void reload();
});
<\/script>

<style scoped>
.m-flow {
  padding-bottom: 8px;
}
.m-flow.is-locked {
  opacity: 0.75;
}
.m-flow__tabs {
  display: flex;
  gap: 16px;
  padding: 0 12px 8px;
}
.m-flow__tab {
  padding-bottom: 4px;
  font-size: 14px;
  color: #969799;
  border-bottom: 2px solid transparent;
}
.m-flow__tab.is-active {
  color: #1989fa;
  border-bottom-color: #1989fa;
}
.m-flow__card {
  margin: 0 8px 8px;
  padding: 12px;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}
.m-flow__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.m-flow__card-title {
  font-size: 14px;
  color: #323233;
}
.m-flow__card-sub {
  margin-top: 4px;
  font-size: 12px;
  color: #646566;
}
.m-flow__card-time {
  margin-top: 2px;
  font-size: 12px;
  color: #969799;
}
.m-flow__detail {
  padding: 14px;
  height: 100%;
  box-sizing: border-box;
  overflow-y: auto;
}
.m-flow__detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.m-flow__detail-title {
  font-size: 15px;
  font-weight: 600;
  color: #323233;
}
.m-flow__loading {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: #969799;
}
.m-flow__block {
  margin-top: 14px;
}
.m-flow__caption {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #323233;
}
.m-flow__step {
  display: flex;
  gap: 8px;
  padding: 6px 0;
}
.m-flow__dot {
  width: 8px;
  height: 8px;
  margin-top: 5px;
  border-radius: 50%;
  background: #c8c9cc;
}
.m-flow__dot.is-success {
  background: #07c160;
}
.m-flow__dot.is-primary {
  background: #1989fa;
}
.m-flow__dot.is-warning {
  background: #ff976a;
}
.m-flow__step-name {
  font-size: 13px;
  color: #323233;
}
.m-flow__step-sub,
.m-flow__step-time {
  font-size: 12px;
  color: #969799;
}
.m-flow__actions {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}
</style>
`;

const FLOW_TODO_META = JSON.stringify(
  {
    respondsTo: ["disabled", "readonly"],
    defaultSchema: {
      props: { title: "我的待办", pageSize: 10, defaultState: "PENDING" }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "我的待办" },
      {
        name: "defaultState",
        label: "默认列表",
        type: "select",
        defaultValue: "PENDING",
        options: [
          { label: "待办", value: "PENDING" },
          { label: "已办", value: "DONE" }
        ]
      },
      { name: "pageSize", label: "每页条数", type: "number", defaultValue: 10, min: 1, max: 50, step: 1 }
    ],
    eventConfigs: [
      {
        name: "operated",
        label: "审批操作完成",
        description: "批准或退回成功后触发",
        params: [
          { name: "action", type: "string", description: "approve / reject" },
          { name: "taskId", type: "string", description: "任务 ID" }
        ]
      }
    ],
    methods: [
      { name: "reload", label: "刷新列表", description: "按当前状态与关键字重新拉取待办" },
      { name: "openTask", label: "打开任务", description: "参数：待办行；加载任务表单并打开详情" }
    ]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "flow-todo",
  name: "工作流待办",
  code: "flow-todo",
  description: "双端待办列表：sdk.flow 待办分页、任务表单、流程进度时间线与批准/退回二次确认。",
  meta: FLOW_TODO_META,
  sourcePc: PC_SOURCE,
  sourceMobile: MOBILE_SOURCE
};

export default example;
