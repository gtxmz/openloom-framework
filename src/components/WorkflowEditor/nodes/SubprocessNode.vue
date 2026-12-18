<template>
  <div class="workflow-node subprocess-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-header">
      <Icon icon="ep:files" width="14" height="14" />
    </div>
    <div class="node-body">
      <div class="node-name">{{ nodeName }}</div>
      <div v-if="subprocessId" class="node-ref">{{ subprocessId }}</div>
    </div>
    <div class="node-footer" />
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
const nodeName = computed(() => localName.value || props.node?.text?.value || "子流程");

const subprocessId = computed(() => props.node?.properties?.definitionId || "");

const statusInfo = computed<NodeStatus | null>(() => {
  return props.node?.properties?._status || null;
});

const statusClass = computed(() => {
  return statusInfo.value ? `status-${statusInfo.value.status}` : "";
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
.subprocess-node {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #fff;
  border: 2px solid #67c23a;
  border-radius: 8px;
  /* 边框计入宽高，避免内容超出 foreignObject 被裁剪（右侧显示不全） */
  box-sizing: border-box;
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);

  .node-header {
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 4px 8px;
    font-size: 11px;
    color: #fff;
    background: #67c23a;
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

    .node-ref {
      margin-top: 2px;
      font-size: 10px;
      color: #909399;
    }
  }

  .node-footer {
    height: 0;
    background: transparent;
    border-radius: 0 0 6px 6px;
  }

  // 状态样式
  &.status-completed {
    border-color: #67c23a;

    .node-header,
    .node-footer {
      background: #67c23a;
    }
  }

  &.status-active {
    border-color: #e6a23c;
    /* 整个节点闪烁（透明度脉冲）：box-shadow 动画会被 foreignObject 裁剪而不可见，改用 opacity */
    animation: pulse 1.5s ease-in-out infinite;

    .node-header,
    .node-footer {
      background: #e6a23c;
    }
  }

  &.status-pending {
    border-color: #c0c4cc;
    box-shadow: none;

    .node-header,
    .node-footer {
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
