<template>
  <div class="workflow-node task-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-header">
      <Icon icon="ep:cpu" width="14" height="14" />
    </div>
    <div class="node-body">
      <div class="node-name">{{ displayName }}</div>
      <div v-if="scriptCount > 0" class="script-count">{{ scriptCount }}个脚本</div>
    </div>
    <!-- 状态指示 -->
    <div v-if="statusInfo" class="node-status-indicator" :class="statusInfo.status">
      <span v-if="statusInfo.status === 'completed'" class="status-text">已完成</span>
      <span v-else-if="statusInfo.status === 'active'" class="status-text pulse">执行中</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { NodeStatus } from "../types";

import { useNoteDim } from "../hooks/useNoteDim";
import { useNodeSelected } from "../hooks/useNodeSelected";

const props = defineProps<{
  node?: any;
  graph?: any;
}>();

const { dimmed } = useNoteDim(props);
const { selected } = useNodeSelected(props);
const localName = ref("");

const displayName = computed(() => localName.value || props.node?.text?.value || "任务节点");

const scriptCount = computed(() => {
  const ids = props.node?.properties?.scriptIds;
  return Array.isArray(ids) ? ids.length : 0;
});

const statusInfo = computed<NodeStatus | null>(() => {
  return props.node?.properties?._status || null;
});

const statusClass = computed(() => {
  return statusInfo.value ? `status-${statusInfo.value.status}` : "";
});

// 监听名称变更事件（由属性面板触发）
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
.task-node {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #fff;
  border: 2px solid #7c5ce0;
  border-radius: 8px;
  box-sizing: border-box;
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);

  .node-header {
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 4px 8px;
    font-size: 11px;
    color: #fff;
    background: #7c5ce0;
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

    .script-count {
      margin-top: 2px;
      font-size: 10px;
      color: #909399;
    }
  }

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
</style>
