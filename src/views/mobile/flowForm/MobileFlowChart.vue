<template>
  <div class="mobile-flow-chart">
    <template v-if="hasContent">
      <WorkflowCanvas
        ref="canvasRef"
        :model-value="definition"
        readonly
        selectable
        touch-gestures
        auto-fit-view
        :min-zoom="0.08"
        :flow-status="status"
        @node-click="handleNodeClick"
      />

      <!-- 缩放工具条：PC 只读浮条依赖 hover tooltip，触屏改用页面自备按钮 -->
      <div class="chart-toolbar">
        <div class="toolbar-btn" @click.stop="callEditor('zoomIn')"><van-icon name="plus" /></div>
        <div class="toolbar-btn" @click.stop="callEditor('zoomOut')"><van-icon name="minus" /></div>
        <div class="toolbar-btn" @click.stop="callEditor('fitView')"><van-icon name="expand-o" /></div>
      </div>
    </template>

    <van-empty v-else image="search" description="暂无流程进度" />

    <!-- 节点详情弹层 -->
    <van-popup v-model:show="detailVisible" position="bottom" round :style="{ height: '56%' }" teleport="body">
      <div v-if="activeNode" class="node-detail">
        <div class="detail-head">
          <span class="detail-title">{{ activeNode.name }}</span>
          <van-tag :type="statusTagType" size="medium">{{ statusLabel }}</van-tag>
        </div>
        <div class="detail-body">
          <div v-if="showPendingNotice" class="detail-notice">流程已结束，该节点尚未到达</div>

          <div v-if="activeStatus?.startTime || activeStatus?.endTime" class="detail-cell">
            <span v-if="activeStatus?.startTime" class="cell-line"><van-icon name="clock-o" /> 到达：{{ activeStatus.startTime }}</span>
            <span v-if="activeStatus?.endTime" class="cell-line is-end"><van-icon name="passed" /> 完成：{{ activeStatus.endTime }}</span>
          </div>

          <div v-if="operators.length" class="detail-operators">
            <div v-for="(op, index) in operators" :key="`${op.userId}-${index}`" class="operator-item">
              <div class="operator-row">
                <span class="operator-name"><MobileUserLink :user-id="op.userId" :name="op.userName" /></span>
                <van-tag v-if="op.action" plain size="medium" class="operator-action">{{ actionLabel(op.action) }}</van-tag>
                <span v-if="op.operateTime" class="operator-time">{{ op.operateTime }}</span>
              </div>
              <div v-if="op.comment" class="operator-comment">{{ toPlainText(op.comment) }}</div>
            </div>
          </div>

          <van-empty v-else-if="!showPendingNotice" image="search" description="暂无操作记录" />
        </div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  FlowInstanceStatus,
  NodeOperator,
  NodeStatus,
  NodeStatusType,
  OperatorAction,
  WorkflowDefinition
} from "@/components/WorkflowEditor/types";
import { dedupeOperatorsByUser, shouldShowNodeTooltip } from "@/components/WorkflowEditor/hooks/useFlowStatus";
import WorkflowCanvas from "@/components/WorkflowEditor/canvas/WorkflowCanvas.vue";
import MobileUserLink from "./MobileUserLink.vue";

/**
 * 移动端只读流程图。
 *
 * <p>直接复用 PC 的 WorkflowCanvas 画布内核（LogicFlow）：节点、连线、箭头、状态配色、
 * 操作人标签与 PC 是同一份实现，不再维护第二套 SVG 绘制。外壳只提供 Vant 工具条与
 * 节点详情弹层——移动端不引入 Element Plus，也不加载 PC 设计器外壳（index.vue）。</p>
 */
const props = defineProps<{
  /** 流程定义（progress.definition） */
  definition?: WorkflowDefinition | null;
  /** 流程实例状态（progress.status） */
  status?: FlowInstanceStatus | null;
}>();

/** 画布内核暴露的视图控制能力 */
interface CanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitView: () => void;
}

const canvasRef = ref<CanvasHandle | null>(null);

const hasContent = computed(() => (props.definition?.nodes?.length ?? 0) > 0);

/** 状态索引（未到达节点不在其中，按 pending 处理） */
const statusMap = computed(() => {
  const map = new Map<string, NodeStatus>();
  for (const ns of props.status?.nodeStatuses ?? []) map.set(ns.nodeId, ns);
  return map;
});

/** 终态流程判定：未到达节点不再提示"待处理"（草稿/在途仍属未结束） */
const endedFlow = computed(() => {
  const state = props.status?.state;
  return !!state && state !== "RUNNING" && state !== "REJECTED" && state !== "DRAFT";
});

function callEditor(method: "zoomIn" | "zoomOut" | "fitView") {
  canvasRef.value?.[method]();
}

/* ==================== 节点详情弹层 ==================== */

interface DetailNode {
  id: string;
  name: string;
}

const detailVisible = ref(false);
const activeNode = ref<DetailNode | null>(null);

/** 画布点选回调：node 为 LogicFlow 节点数据，null 表示点击空白 */
function handleNodeClick(node: any | null) {
  if (!node?.id) return;
  const definitionNode = props.definition?.nodes?.find(item => item.id === node.id);
  activeNode.value = { id: node.id, name: definitionNode?.name || node.text?.value || "未命名节点" };
  detailVisible.value = true;
}

const activeStatus = computed<NodeStatus | null>(() => {
  if (!activeNode.value) return null;
  return statusMap.value.get(activeNode.value.id) ?? null;
});

const showPendingNotice = computed(() => {
  const status = activeStatus.value;
  if (!status) return endedFlow.value;
  return !shouldShowNodeTooltip(status, props.status?.state) && status.status === "pending";
});

const operators = computed<NodeOperator[]>(() => dedupeOperatorsByUser(activeStatus.value?.operators));

const statusLabel = computed(() => {
  if (showPendingNotice.value) return "未执行";
  const status = activeStatus.value?.status ?? "pending";
  return STATUS_LABELS[status] ?? "未知";
});

const statusTagType = computed<"success" | "warning" | "default" | "primary">(() => {
  const status: NodeStatusType = activeStatus.value?.status ?? "pending";
  if (status === "completed") return "success";
  if (status === "active") return "warning";
  if (status === "skipped") return "default";
  return "primary";
});

const STATUS_LABELS: Record<NodeStatusType, string> = {
  completed: "已完成",
  active: "处理中",
  pending: "待处理",
  skipped: "已跳过"
};

const ACTION_LABELS: Record<OperatorAction, string> = {
  start: "发起",
  submit: "重新提交",
  submit_first: "提交",
  approve: "批准",
  reject: "退回",
  transfer: "转办",
  addSign: "加签",
  cc: "抄送",
  save: "保存",
  void: "作废",
  auto_pass: "超时自动通过",
  auto_reject: "超时自动退回",
  skip: "自动跳过",
  fail: "异常终止",
  level_ascend: "转交上级",
  level_chain_end: "逐级结束"
};

function actionLabel(action: OperatorAction): string {
  return ACTION_LABELS[action] ?? action;
}

/** 意见纯文本化：弹层空间有限，HTML 剥离为单段文本展示 */
function toPlainText(html?: string): string {
  if (!html) return "";
  const el = document.createElement("div");
  el.innerHTML = html;
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}
</script>

<style scoped lang="scss">
.mobile-flow-chart {
  position: relative;
  flex: 1;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  background: #f7f8fa;

  // 画布内核根节点贴合容器（PC 设计器根节点带边框/最小高度，移动端不需要）
  :deep(.canvas-container) {
    background: #f7f8fa;
  }
}

.chart-toolbar {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 2px 10px rgb(0 0 0 / 12%);

  .toolbar-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    font-size: 18px;
    color: #606266;
    border-bottom: 1px solid #f0f2f5;

    &:last-child {
      border-bottom: none;
    }

    &:active {
      background: #f2f3f5;
    }
  }
}

.node-detail {
  display: flex;
  flex-direction: column;
  height: 100%;

  .detail-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 16px 16px 12px;
    border-bottom: 1px solid #f0f2f5;

    .detail-title {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .detail-body {
    flex: 1;
    min-height: 0;
    padding: 12px 16px 20px;
    overflow-y: auto;
  }

  .detail-notice {
    margin-bottom: 10px;
    padding: 8px 10px;
    font-size: 12px;
    color: #909399;
    background: #f7f8fa;
    border-radius: 6px;
  }

  .detail-cell {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-bottom: 10px;
    margin-bottom: 10px;
    border-bottom: 1px solid #f0f2f5;

    .cell-line {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: #909399;

      &.is-end {
        color: #67c23a;
      }
    }
  }

  .operator-item {
    padding: 10px 0;
    border-bottom: 1px solid #f5f6f7;

    &:last-child {
      border-bottom: none;
    }
  }

  .operator-row {
    display: flex;
    align-items: center;
    gap: 6px;

    .operator-name {
      font-size: 14px;
      font-weight: 500;
    }

    .operator-action {
      flex-shrink: 0;
    }

    .operator-time {
      margin-left: auto;
      font-size: 11px;
      color: #c0c4cc;
    }
  }

  .operator-comment {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.5;
    color: #606266;
    word-break: break-word;
  }
}
</style>
