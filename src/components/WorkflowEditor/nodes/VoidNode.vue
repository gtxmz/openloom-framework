<template>
  <div class="workflow-node void-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-circle">
      <Icon icon="ep:remove-filled" width="32" />
      <component
        :is="tooltipComponent"
        v-if="tooltipComponent"
        :content="nodeName"
        :disabled="!labelTruncated"
        placement="top"
        :show-after="500"
      >
        <span class="node-label">{{ nodeName }}</span>
      </component>
      <span v-else class="node-label">{{ nodeName }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { NodeStatus } from "../types";
import { getOptionalTooltip } from "../hooks/optionalTooltip";

import { useNoteDim } from "../hooks/useNoteDim";
import { useNodeSelected } from "../hooks/useNodeSelected";

const props = defineProps<{
  node?: any;
  graph?: any;
}>();

const { dimmed } = useNoteDim(props);
const { selected } = useNodeSelected(props);
/** Element Plus 的 ElTooltip（移动端未注册时为 null，直接渲染纯文本） */
const tooltipComponent = getOptionalTooltip();

const localName = ref("");
const nodeName = computed(() => localName.value || props.node?.text?.value || "作废");

/** 名称超过 4 字时圆内会省略，悬停显示全名 */
const labelTruncated = computed(() => nodeName.value.length > 4);

const statusInfo = computed<NodeStatus | null>(() => {
  return props.node?.properties?._status || null;
});

const statusClass = computed(() => {
  return statusInfo.value ? `status-${statusInfo.value.status}` : "";
});

const handleNameUpdate = (event: CustomEvent) => {
  if (event.detail?.nodeId === props.node?.id) {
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
.void-node {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;

  .node-circle {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    gap: 1px;
    align-items: center;
    justify-content: center;
    width: 70px;
    height: 70px;
    box-sizing: border-box;
    color: #fff;
    background: #f56c6c;
    border: 3px double #fff;
    border-radius: 50%;
    box-shadow: 0 2px 8px rgb(245 108 108 / 40%);
  }

  .node-label {
    display: inline-block;
    max-width: 56px;
    overflow: hidden;
    font-size: 11px;
    line-height: 1.1;
    color: #fff;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.status-completed .node-circle {
    background: #67c23a;
    border-color: #b3e19d;
    box-shadow: 0 2px 8px rgb(103 194 58 / 40%);
  }

  &.status-active {
    // 与人工节点一致：整块透明度脉冲。box-shadow 光晕会被 foreignObject 裁剪，几乎看不见
    animation: pulse 1.5s ease-in-out infinite;

    .node-circle {
      background: #e6a23c;
      box-shadow: 0 2px 8px rgb(230 162 60 / 40%);
    }
  }

  &.status-pending {
    .node-circle {
      background: #c0c4cc;
      box-shadow: none;
    }

    .node-label {
      opacity: 0.85;
    }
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
