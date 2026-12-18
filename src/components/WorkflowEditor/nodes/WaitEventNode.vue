<template>
  <div class="workflow-node wait-event-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-header">
      <Icon icon="ep:timer" width="14" height="14" />
    </div>
    <div class="node-body">
      <div class="node-name">{{ displayName }}</div>
      <div v-if="eventName" class="event-name" :title="eventName">{{ eventName }}</div>
      <div v-else class="event-name empty">未配置事件</div>
    </div>
    <!-- 状态指示 -->
    <div v-if="statusInfo" class="node-status-indicator" :class="statusInfo.status">
      <span v-if="statusInfo.status === 'completed'" class="status-text">已完成</span>
      <span v-else-if="statusInfo.status === 'active'" class="status-text">执行中</span>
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
const localEventName = ref("");

const displayName = computed(() => localName.value || props.node?.text?.value || "等待事件");

// Teleport 渲染模式不响应 MobX 属性变更，用本地 ref + 事件同步
const eventName = computed(() => localEventName.value);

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

// 监听 node:properties-change 事件（面板修改事件名称时触发）
const handlePropertiesChange = (data: any) => {
  if (data?.id === props.node?.id) {
    localEventName.value = props.node?.properties?.eventName || "";
  }
};

onMounted(() => {
  localName.value = props.node?.text?.value || "";
  localEventName.value = props.node?.properties?.eventName || "";
  document.addEventListener("wf:text-update", handleNameUpdate as EventListener);
  props.graph?.eventCenter?.on("node:properties-change", handlePropertiesChange);
});

onBeforeUnmount(() => {
  document.removeEventListener("wf:text-update", handleNameUpdate as EventListener);
  props.graph?.eventCenter?.off("node:properties-change", handlePropertiesChange);
});
</script>

<style scoped lang="scss">
.wait-event-node {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #fff;
  border: 2px solid #08979c;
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
    background: #08979c;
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

    .event-name {
      max-width: 100%;
      margin-top: 2px;
      overflow: hidden;
      font-size: 10px;
      color: #08979c;
      text-overflow: ellipsis;
      white-space: nowrap;

      &.empty {
        color: #f56c6c;
      }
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
