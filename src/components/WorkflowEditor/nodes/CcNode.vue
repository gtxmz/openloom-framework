<template>
  <div class="workflow-node cc-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-header">
      <Icon icon="ep:bell" width="14" height="14" />
    </div>
    <div class="node-body">
      <div class="node-name">{{ nodeName }}</div>
      <div v-if="ccCount > 0" class="cc-count">{{ ccCount }}项抄送</div>
    </div>
    <!-- 状态指示 -->
    <div v-if="statusInfo" class="node-status-indicator" :class="statusInfo.status">
      <span v-if="statusInfo.status === 'completed'" class="status-text">已通知</span>
    </div>
    <!-- 抄送人信息 -->
    <div v-if="showOperators" class="node-operators">
      <span v-for="op in displayOperators" :key="op.userId" class="operator-tag">
        {{ op.userName }}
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
const nodeName = computed(() => localName.value || props.node?.text?.value || "抄送");

const ccCount = computed(() => {
  const cr = props.node?.properties?.customRecipients;
  if (!cr) return 0;
  const groups = [cr.roleCodes, cr.postCodes, cr.deptCodes, cr.accounts];
  return groups.reduce((sum, g) => sum + (Array.isArray(g) ? g.length : 0), 0);
});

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
.cc-node {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #fff;
  border: 2px solid #909399;
  border-radius: 8px;
  /* 边框计入宽高，避免内容超出 foreignObject 被裁剪（右侧/底部显示不全） */
  box-sizing: border-box;
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);

  .node-header {
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 4px 8px;
    font-size: 11px;
    color: #fff;
    background: #909399;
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

    .cc-count {
      margin-top: 2px;
      font-size: 10px;
      color: #909399;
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
    border-color: #409eff;

    .node-header {
      background: #409eff;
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
}

.node-operators {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  align-items: center;
  justify-content: center;
  padding: 2px 4px 4px;

  .operator-tag {
    padding: 1px 6px;
    font-size: 10px;
    color: #606266;
    background: #f5f7fa;
    border-radius: 8px;
  }

  .operator-more {
    font-size: 10px;
    color: #909399;
  }
}
</style>
