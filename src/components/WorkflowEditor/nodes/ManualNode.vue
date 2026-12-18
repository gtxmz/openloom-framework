<template>
  <div class="workflow-node manual-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-header">
      <Icon icon="ep:stamp" width="14" height="14" />
    </div>
    <div class="node-body">
      <div class="node-name">{{ nodeName }}</div>
    </div>
    <!-- 状态指示 -->
    <div v-if="statusInfo" class="node-status-indicator" :class="statusInfo.status">
      <span v-if="statusInfo.status === 'completed'" class="status-text">已完成</span>
      <span v-else-if="statusInfo.status === 'active'" class="status-text pulse">处理中</span>
    </div>
    <!-- 操作人信息 -->
    <div v-if="showOperators" class="node-operators">
      <span v-for="op in displayOperators" :key="op.userId" class="operator-tag" :class="op.action">
        {{ op.userName }}
        <span v-if="op.action === 'approve'" class="action-icon">✓</span>
        <span v-else-if="op.action === 'reject'" class="action-icon">✗</span>
      </span>
      <span v-if="moreOperatorsCount > 0" class="operator-more">+{{ moreOperatorsCount }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { NodeStatus } from "../types";
import { dedupeOperatorsByUser } from "../hooks/useFlowStatus";

import { useNoteDim } from "../hooks/useNoteDim";
import { useNodeSelected } from "../hooks/useNodeSelected";

const props = defineProps<{
  node?: any;
  graph?: any;
}>();

const { dimmed } = useNoteDim(props);
const { selected } = useNodeSelected(props);
const localName = ref("");

const nodeName = computed(() => localName.value || props.node?.text?.value || "人工节点");

const statusInfo = computed<NodeStatus | null>(() => {
  return props.node?.properties?._status || null;
});

const statusClass = computed(() => {
  return statusInfo.value ? `status-${statusInfo.value.status}` : "";
});

const showOperators = computed(() => {
  return statusInfo.value?.operators && statusInfo.value.operators.length > 0;
});

/** 去重后的操作人列表：同一人多次操作（保存/作废等）仅显示一次，保留最近动作 */
const uniqueOperators = computed(() => dedupeOperatorsByUser(statusInfo.value?.operators));

const displayOperators = computed(() => {
  // 显示最后操作的 2 人（最近操作优先）
  return uniqueOperators.value.slice(-2);
});

const moreOperatorsCount = computed(() => {
  const total = uniqueOperators.value.length;
  return total > 2 ? total - 2 : 0;
});

// 监听名称变更事件
const handleNameUpdate = (event: CustomEvent) => {
  if (event.detail.nodeId === props.node?.id) {
    localName.value = event.detail.text;
  }
};

onMounted(() => {
  localName.value = props.node?.text?.value || "";
  document.addEventListener("wf:text-update", handleNameUpdate as EventListener);
});

onBeforeUnmount(() => {
  document.removeEventListener("wf:text-update", handleNameUpdate as EventListener);
});
</script>

<style scoped lang="scss">
.manual-node {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #fff;
  border: 2px solid #409eff;
  border-radius: 8px;
  /* 边框计入宽高，避免内容超出 foreignObject 被裁剪（右侧/底部显示不全） */
  box-sizing: border-box;
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);

  .node-header {
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 4px 8px;
    font-size: 11px;
    color: #fff;
    background: #409eff;
    border-radius: 6px 6px 0 0;
  }

  .node-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 4px;

    .node-name {
      font-size: 13px;
      font-weight: 500;
      color: #303133;
    }
  }

  // 状态样式
  &.status-completed {
    border-color: #67c23a;

    .node-header {
      background: #67c23a;
    }
  }

  &.status-active {
    border-color: #e6a23c;
    /* 整个节点闪烁（透明度脉冲）：box-shadow 动画会被 foreignObject 裁剪而不可见，改用 opacity */
    animation: pulse 1.5s ease-in-out infinite;

    .node-header {
      background: #e6a23c;
    }
  }

  &.status-skipped {
    opacity: 0.5;
    border-color: #c0c4cc;

    .node-header {
      background: #c0c4cc;
    }
  }

  &.status-pending {
    border-color: #c0c4cc;
    box-shadow: none;

    .node-header {
      background: #c0c4cc;
    }

    .node-name {
      color: #909399;
    }
  }
}

.node-status-indicator {
  position: absolute;
  top: 4px;
  right: 8px;
  padding: 1px 6px;
  font-size: 10px;
  color: #fff;
  border-radius: 8px;

  &.completed {
    background: #67c23a;
  }

  &.active {
    background: #e6a23c;
  }
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.5;
  }
}

.node-operators {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  align-items: center;
  justify-content: center;
  padding: 2px 4px 4px;

  .operator-tag {
    display: inline-flex;
    gap: 2px;
    align-items: center;
    padding: 1px 6px;
    font-size: 10px;
    color: #606266;
    background: #f5f7fa;
    border-radius: 8px;

    &.approve {
      color: #67c23a;
      background: #f0f9eb;
    }

    &.reject {
      color: #f56c6c;
      background: #fef0f0;
    }

    .action-icon {
      font-size: 10px;
    }
  }

  .operator-more {
    font-size: 10px;
    color: #909399;
  }
}
</style>
