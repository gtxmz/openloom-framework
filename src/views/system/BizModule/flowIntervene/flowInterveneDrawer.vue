<template>
  <el-drawer
    v-model="visible"
    title="流程干预"
    size="70%"
    destroy-on-close
    :close-on-click-modal="false"
    class="flow-intervene-drawer"
  >
    <div v-loading="loading" class="intervene-body">
      <!-- 左主区：流程图（只读 + 点选目标节点） -->
      <div class="intervene-canvas">
        <WorkflowEditor readonly :model-value="definition" :flow-status="status" selectable @node-click="onNodeClick" />
      </div>

      <!-- 右操作面板 -->
      <div class="intervene-panel">
        <div class="panel-section">
          <div class="section-title is-actions">
            <span>实例信息</span>
            <el-button type="primary" link size="small" @click="showSnapshot">查看定义</el-button>
          </div>
          <div class="info-item">
            <span class="info-label">流程标题</span>
            <span class="info-value" :title="row?.title">{{ row?.title || "-" }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">工作流名称</span>
            <span class="info-value" :title="workflowDisplay">{{ workflowDisplay }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">发起人</span>
            <span class="info-value">{{ row?.initiatorName || "-" }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">当前状态</span>
            <el-tag v-if="stateInfo" :type="stateInfo.type">{{ stateInfo.label }}</el-tag>
            <span v-else class="info-value">{{ state || "-" }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">当前节点</span>
            <span class="info-value" :title="row?.currentNodeNames">{{ row?.currentNodeNames || "-" }}</span>
          </div>
        </div>

        <div class="panel-section">
          <div class="section-title">目标节点</div>
          <div v-if="selectedNode" class="selected-node">
            <span class="node-name" :title="selectedNode.name">{{ selectedNode.name }}</span>
            <el-tag :type="selectedNode.kind === 'other' ? 'info' : 'primary'" size="small">
              {{ selectedNode.kind === "manual" ? "人工节点" : selectedNode.kind === "start" ? "开始节点" : "不可跳转" }}
            </el-tag>
          </div>
          <div v-else class="selected-empty">在左侧流程图中点选目标节点</div>
          <el-alert
            v-if="selectedNode && selectedNode.kind === 'other'"
            title="仅支持强制跳转至人工节点或开始节点"
            type="warning"
            :closable="false"
            class="node-alert"
          />
          <el-alert
            v-else-if="isCurrentNode"
            title="目标节点与当前节点一致，无需跳转"
            type="info"
            :closable="false"
            class="node-alert"
          />
          <el-alert
            v-else-if="selectedNode && selectedNode.kind === 'start'"
            title="跳转至开始节点将退回发起人重新提交"
            type="info"
            :closable="false"
            class="node-alert"
          />
        </div>

        <div class="panel-section">
          <div class="section-title">干预意见</div>
          <el-input v-model="comment" type="textarea" :rows="3" maxlength="500" placeholder="请输入干预意见（必填）" />
        </div>

        <div class="panel-section panel-actions">
          <el-button type="primary" :disabled="!canJump" :loading="jumping" @click="handleForceJump">强制跳转</el-button>
          <el-button type="danger" plain :disabled="!isAlive" :loading="ending" @click="handleForceEnd">强制结束</el-button>
        </div>

        <!-- 流转记录（泛微版式共享组件，服务端分页） -->
        <div class="panel-section records-section">
          <div class="section-title">流转记录</div>
          <FlowRecordList :instance-id="row?.id ?? ''" :refresh-token="recordsRefreshToken" />
        </div>
      </div>
    </div>
    <DefinitionSnapshotDialog ref="snapshotRef" />
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import WorkflowEditor from "@/components/WorkflowEditor/index.vue";
import { parseWorkflowNodeType } from "@/components/WorkflowEditor/plugins/registerNodes";
import type { WorkflowDefinition, FlowInstanceStatus } from "@/components/WorkflowEditor/types";
import FlowRecordList from "../FlowRecordList.vue";
import DefinitionSnapshotDialog from "./definitionSnapshotDialog.vue";
import { flowApi } from "@/api/modules/system/flow";
import { FLOW_STATE_MAP as STATE_MAP, flowInstanceDisplayName } from "@/utils/flowState";

defineOptions({ name: "FlowInterveneDrawer" });

const emit = defineEmits<{ refresh: [] }>();

const visible = ref(false);
const loading = ref(false);
const row = ref<Record<string, any> | null>(null);

const definition = ref<WorkflowDefinition | null>(null);
const status = ref<FlowInstanceStatus | null>(null);
/** 流转记录刷新信号：抽屉打开与干预操作完成后自增，通知记录组件重新拉取 */
const recordsRefreshToken = ref(0);
const state = ref("");

const selectedNode = ref<{ id: string; name: string; kind: "manual" | "start" | "other" } | null>(null);
const comment = ref("");

const jumping = ref(false);
const ending = ref(false);

const snapshotRef = ref<InstanceType<typeof DefinitionSnapshotDialog> | null>(null);

/** 查看实例当前流程定义（与流程图为同一真源，实时读取引用版本）；businessId 供弹窗加载视图列表回显人工节点视图配置 */
const showSnapshot = () =>
  snapshotRef.value?.acceptParams({ id: row.value?.id, title: row.value?.title, businessId: row.value?.businessId });

const stateInfo = computed(() => STATE_MAP[state.value] || null);
/** 进行中：强制跳转仅对进行中实例开放 */
const isRunning = computed(() => state.value === "RUNNING");
/** 在途（进行中/已退回）：强制结束对在途实例开放，已退回实例同样需要清理待办的入口 */
const isAlive = computed(() => state.value === "RUNNING" || state.value === "REJECTED");
/** 实例当前停留节点集合（progress 的 nodeStatuses 中 active 项） */
const activeNodeIds = computed(() => new Set((status.value?.nodeStatuses ?? []).filter(n => n.status === "active").map(n => n.nodeId)));
const isCurrentNode = computed(() => !!selectedNode.value && activeNodeIds.value.has(selectedNode.value.id));
/** 工作流名称展示：业务名-工作流名称 */
const workflowDisplay = computed(() => flowInstanceDisplayName(row.value?.businessName, row.value?.workflowName) || "-");
const canJump = computed(
  () => isRunning.value && !!selectedNode.value && selectedNode.value.kind !== "other" && !isCurrentNode.value
);

/** 点选节点：人工节点/开始节点可作跳转目标，开始节点语义为退回发起人重新提交 */
const onNodeClick = (node: any | null) => {
  if (!node) {
    selectedNode.value = null;
    return;
  }
  const type = parseWorkflowNodeType(node.type) || node.properties?._nodeType || "";
  selectedNode.value = {
    id: node.id,
    name: node.text?.value || "未命名节点",
    kind: type === "manual" ? "manual" : type === "start" ? "start" : "other"
  };
};

/** 加载流程图进度（流转记录由 FlowRecordList 按实例ID自行分页拉取） */
const loadDetail = () => {
  if (!row.value?.id) return;
  loading.value = true;
  flowApi()
    .progress({ instanceId: row.value.id })
    .then(progress => {
      definition.value = (progress.data.definition as WorkflowDefinition) ?? null;
      status.value = (progress.data.status ?? null) as unknown as FlowInstanceStatus | null;
    })
    .finally(() => (loading.value = false));
};

const acceptParams = (params: Record<string, any>) => {
  row.value = params;
  state.value = params.state || "";
  comment.value = "";
  selectedNode.value = null;
  definition.value = null;
  status.value = null;
  recordsRefreshToken.value++;
  visible.value = true;
  loadDetail();
};

/** 校验干预意见必填 */
const ensureComment = (): boolean => {
  if (!comment.value.trim()) {
    ElMessage.warning("请输入干预意见");
    return false;
  }
  return true;
};

/** 强制跳转：令牌直达选中的目标节点（人工节点/开始节点） */
const handleForceJump = () => {
  if (!row.value || !selectedNode.value) return;
  if (!ensureComment()) return;
  const tip =
    selectedNode.value.kind === "start"
      ? "确定强制跳转到开始节点？实例将退回发起人重新提交，在途待办将被取消。"
      : `确定强制跳转到节点「${selectedNode.value.name}」？该实例在途待办将被取消。`;
  ElMessageBox.confirm(tip, "强制跳转确认", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      jumping.value = true;
      flowApi()
        .forceJump({ instanceId: row.value!.id, targetNodeId: selectedNode.value!.id, comment: comment.value })
        .then(() => {
          ElMessage.success("强制跳转成功");
          selectedNode.value = null;
          recordsRefreshToken.value++;
          emit("refresh");
          loadDetail();
        })
        .finally(() => (jumping.value = false));
    })
    .catch(() => {});
};

/** 强制结束：实例置为"强制结束"终态 */
const handleForceEnd = () => {
  if (!row.value) return;
  if (!ensureComment()) return;
  const tip =
    state.value === "REJECTED"
      ? "该流程已退回发起人，确定强制结束？待重提交任务将被取消且不可恢复。"
      : "确定强制结束该流程实例？全部待办将被取消且不可恢复。";
  ElMessageBox.confirm(tip, "强制结束确认", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => {
      ending.value = true;
      flowApi()
        .forceEnd({ instanceId: row.value!.id, comment: comment.value })
        .then(() => {
          ElMessage.success("已强制结束");
          state.value = "FORCE_FINISHED";
          recordsRefreshToken.value++;
          emit("refresh");
          loadDetail();
        })
        .finally(() => (ending.value = false));
    })
    .catch(() => {});
};

defineExpose({ acceptParams });
</script>

<style lang="scss">
/* el-drawer 默认 teleport 到 body，scoped 选择器在抽屉内部不可靠，统一用非 scoped + 前缀限定 */
.flow-intervene-drawer {
  .el-drawer__body {
    padding: 12px;
    overflow: hidden;
  }

  .intervene-body {
    display: flex;
    gap: 12px;
    height: 100%;
  }

  .intervene-canvas {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow: hidden;
    border: 1px solid var(--el-border-color-light);
    border-radius: 4px;
  }

  .intervene-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 340px;
    flex-shrink: 0;
  }

  .panel-section {
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }

  .section-title {
    margin-bottom: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .section-title.is-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .info-item {
    display: flex;
    gap: 8px;
    align-items: baseline;
    margin-bottom: 6px;
    font-size: 13px;

    &:last-child {
      margin-bottom: 0;
    }

    .info-label {
      flex-shrink: 0;
      color: var(--el-text-color-secondary);
    }

    .info-value {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--el-text-color-primary);
    }
  }

  .selected-node {
    display: flex;
    gap: 8px;
    align-items: center;

    .node-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
      color: var(--el-text-color-primary);
    }
  }

  .selected-empty {
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }

  .node-alert {
    margin-top: 8px;
    padding: 4px 8px;
  }

  .panel-actions {
    display: flex;
    gap: 8px;

    .el-button {
      flex: 1;
      margin: 0;
      padding-left: 8px;
      padding-right: 8px;
    }
  }

  .records-section {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
}
</style>
