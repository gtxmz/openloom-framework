<template>
  <div class="workflow-node parallel-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-diamond">
      <div class="diamond-content">
        <Icon icon="carbon:direction-fork" width="28" class="diamond-icon" />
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
const nodeName = computed(() => localName.value || props.node?.text?.value || "");

/** 名称超过 2 字时菱形内会省略，悬停显示全名 */
const labelTruncated = computed(() => nodeName.value.length > 2);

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
.parallel-node {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;

  .node-diamond {
    position: relative;
    width: 50px;
    height: 50px;
    box-sizing: border-box;
    color: #409eff;
    background: #fff;
    border: 2px solid #409eff;
    transform: rotate(45deg);
    border-radius: 6px;
    box-shadow: 0 2px 8px rgb(64 158 255 / 30%);

    // 反向旋转的内层：图标与名称在菱形内水平正立
    .diamond-content {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
      align-items: center;
      justify-content: center;
      transform: rotate(-45deg);
    }

    .diamond-icon {
      transform: rotate(90deg);
    }

    .node-label {
      display: inline-block;
      max-width: 26px;
      overflow: hidden;
      font-size: 11px;
      line-height: 1.1;
      color: inherit;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &.status-completed .node-diamond {
    border-color: #67c23a;
    color: #67c23a;
    box-shadow: 0 2px 8px rgb(103 194 58 / 30%);
  }

  &.status-active {
    // 与人工节点一致：整块透明度脉冲。box-shadow 光晕会被 foreignObject 裁剪，几乎看不见
    animation: pulse 1.5s ease-in-out infinite;

    .node-diamond {
      border-color: #e6a23c;
      color: #e6a23c;
      box-shadow: 0 2px 8px rgb(230 162 60 / 30%);
    }
  }

  &.status-pending {
    .node-diamond {
      color: #c0c4cc;
      border-color: #c0c4cc;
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
