<template>
  <div
    v-if="visible"
    ref="tooltipEl"
    class="node-tooltip"
    :style="tooltipStyle"
    @mouseenter="$emit('tooltip-enter')"
    @mouseleave="$emit('tooltip-leave')"
  >
    <div class="tooltip-header">
      <span class="tooltip-title">{{ nodeName }}</span>
      <el-tag :type="statusTagType" size="small">{{ statusLabel }}</el-tag>
    </div>

    <div v-if="statusInfo" class="tooltip-content">
      <!-- 进度条 -->
      <div v-if="statusInfo.operators && statusInfo.operators.length > 0" class="tooltip-progress">
        <div class="progress-info">
          <span class="progress-text">{{ processedCount }}/{{ totalOperators }} 已处理</span>
          <span class="progress-percent">{{ progressPercent }}%</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progressPercent + '%' }" :class="progressClass" />
        </div>
      </div>

      <!-- 时间信息 -->
      <div v-if="statusInfo.startTime || statusInfo.endTime" class="tooltip-times">
        <span v-if="statusInfo.startTime" class="time-item">
          <Icon icon="ep:clock" width="12" /> {{ statusInfo.startTime }}
        </span>
        <span v-if="statusInfo.endTime" class="time-item end">
          <Icon icon="ep:finished" width="12" /> {{ statusInfo.endTime }}
        </span>
      </div>

      <!-- 操作人列表（可滚动） -->
      <div v-if="statusInfo.operators && statusInfo.operators.length > 0" class="tooltip-operators">
        <div class="operators-scroll">
          <div v-for="(op, index) in statusInfo.operators" :key="`${op.userId}-${index}`" class="operator-item">
            <span class="operator-name">{{ op.userName }}</span>
            <el-tag v-if="op.action" :type="actionTagType(op.action)" size="small" class="action-tag">
              {{ actionLabel(op.action) }}
            </el-tag>
            <span v-if="op.operateTime" class="operator-time">{{ op.operateTime }}</span>
            <div v-if="op.comment" class="operator-comment">{{ toPlainText(op.comment) }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="tooltip-empty">暂无状态信息</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { NodeStatus, OperatorAction } from "../types";
import { dedupeOperatorsByUser } from "../hooks/useFlowStatus";

const emit = defineEmits<{
  "tooltip-enter": [];
  "tooltip-leave": [];
}>();

const props = defineProps<{
  visible: boolean;
  x: number;
  y: number;
  nodeName: string;
  statusInfo: NodeStatus | null;
}>();

const tooltipEl = ref<HTMLElement | null>(null);

const TOOLTIP_WIDTH = 280;
const GAP = 12;

/** 去重后的操作人列表：进度按"人"计算（会签语义），同一人多次操作（保存/作废等）只算一人 */
const uniqueOperators = computed(() => dedupeOperatorsByUser(props.statusInfo?.operators));

const totalOperators = computed(() => uniqueOperators.value.length);

/** 已处理数：按人去重后，最近一次操作有动作的人数（待办人无动作不计入） */
const processedCount = computed(() => {
  return uniqueOperators.value.filter(op => !!op.action).length;
});

/** 根据操作人数量估算 tooltip 高度 */
const estimatedHeight = computed(() => {
  const header = 36;
  const progress = totalOperators.value > 0 ? 36 : 0;
  const times = props.statusInfo?.startTime || props.statusInfo?.endTime ? 24 : 0;
  const opCount = props.statusInfo?.operators?.length || 0;
  const operators = opCount > 0 ? Math.min(opCount * 36, 170) + 8 : 0; // max-height 160 + padding
  return header + progress + times + operators + 10;
});

/** 智能定位：确保 tooltip 始终在可视区域内 */
const tooltipStyle = computed(() => {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1920;
  const vh = typeof window !== "undefined" ? window.innerHeight : 1080;
  const tw = TOOLTIP_WIDTH;
  const th = estimatedHeight.value;

  let left = props.x + GAP;
  let top = props.y + GAP;

  // 右侧溢出 → 翻转到左侧
  if (left + tw > vw - 8) {
    left = props.x - tw - GAP;
  }
  // 底部溢出 → 翻转到上方
  if (top + th > vh - 8) {
    top = props.y - th - GAP;
  }
  // 确保不超出左侧/顶部
  if (left < 8) left = 8;
  if (top < 8) top = 8;

  return { left: `${left}px`, top: `${top}px` };
});

const progressPercent = computed(() => {
  if (totalOperators.value === 0) return 0;
  return Math.round((processedCount.value / totalOperators.value) * 100);
});

const progressClass = computed(() => {
  const p = progressPercent.value;
  if (p >= 100) return "complete";
  if (p >= 50) return "half";
  return "low";
});

const statusLabel = computed(() => {
  const statusMap: Record<string, string> = {
    completed: "已完成",
    active: "处理中",
    pending: "待处理",
    skipped: "已跳过"
  };
  return statusMap[props.statusInfo?.status || ""] || "未知";
});

const statusTagType = computed(() => {
  const typeMap: Record<string, "success" | "warning" | "info" | "danger"> = {
    completed: "success",
    active: "warning",
    pending: "info",
    skipped: "info"
  };
  return typeMap[props.statusInfo?.status || ""] || "info";
});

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

const actionLabel = (action: OperatorAction) => ACTION_LABELS[action] || action;

const ACTION_TAG_TYPES: Record<OperatorAction, "success" | "danger" | "warning" | "info"> = {
  start: "info",
  submit: "info",
  submit_first: "info",
  approve: "success",
  reject: "danger",
  transfer: "warning",
  addSign: "warning",
  cc: "info",
  save: "info",
  void: "danger",
  auto_pass: "success",
  auto_reject: "danger",
  skip: "info",
  fail: "danger",
  level_ascend: "warning",
  level_chain_end: "info"
};

const actionTagType = (action: OperatorAction) => ACTION_TAG_TYPES[action] || "info";

/**
 * 意见纯文本化：本 tooltip 空间小不做富文本渲染，把 HTML 剥离为单段纯文本展示。
 *
 * @param html 富文本 HTML（或存量纯文本意见）
 * @returns 纯文本（连续空白压缩为单空格）
 */
function toPlainText(html?: string): string {
  if (!html) return "";
  const el = document.createElement("div");
  el.innerHTML = html;
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}
</script>

<style scoped lang="scss">
.node-tooltip {
  position: fixed;
  z-index: 2000;
  width: 280px;
  padding: 12px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 12%);
  user-select: none;

  .tooltip-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;

    .tooltip-title {
      font-size: 14px;
      font-weight: 600;
      color: #303133;
    }
  }

  .tooltip-content {
    .tooltip-progress {
      margin-bottom: 10px;

      .progress-info {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 4px;

        .progress-text {
          font-size: 12px;
          color: #606266;
        }

        .progress-percent {
          font-size: 12px;
          font-weight: 600;
          color: #409eff;
        }
      }

      .progress-bar {
        height: 6px;
        background: #f0f2f5;
        border-radius: 3px;
        overflow: hidden;

        .progress-fill {
          height: 100%;
          border-radius: 3px;
          transition: width 0.3s ease;

          &.low {
            background: #e6a23c;
          }

          &.half {
            background: #409eff;
          }

          &.complete {
            background: #67c23a;
          }
        }
      }
    }

    .tooltip-times {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 8px;

      .time-item {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 11px;
        color: #909399;

        &.end {
          color: #67c23a;
        }
      }
    }

    .tooltip-operators {
      .operators-scroll {
        max-height: 160px;
        overflow-y: auto;
        border-radius: 4px;

        /* 自定义滚动条 */
        &::-webkit-scrollbar {
          width: 4px;
        }

        &::-webkit-scrollbar-track {
          background: transparent;
        }

        &::-webkit-scrollbar-thumb {
          background: #dcdfe6;
          border-radius: 2px;
        }

        &::-webkit-scrollbar-thumb:hover {
          background: #c0c4cc;
        }
      }

      .operator-item {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding: 5px 8px;
        border-bottom: 1px solid #f0f2f5;

        &:last-child {
          border-bottom: none;
        }

        .operator-name {
          font-size: 12px;
          font-weight: 500;
          color: #303133;
        }

        .action-tag {
          transform: scale(0.85);
          transform-origin: left center;
        }

        .operator-time {
          margin-left: auto;
          font-size: 11px;
          color: #c0c4cc;
        }

        .operator-comment {
          width: 100%;
          padding-left: 2px;
          font-size: 11px;
          color: #909399;
          line-height: 1.4;
        }
      }
    }
  }

  .tooltip-empty {
    font-size: 12px;
    color: #909399;
  }
}
</style>
