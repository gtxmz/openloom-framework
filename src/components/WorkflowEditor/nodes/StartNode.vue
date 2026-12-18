<template>
  <div class="workflow-node start-node" :class="[statusClass, { 'is-dimmed': dimmed, 'is-selected': selected }]">
    <div class="node-circle">
      <Icon icon="ep:video-play" width="32" />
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
    <!-- 操作人信息 -->
    <div v-if="showOperators" class="node-operators">
      <span v-for="op in displayOperators" :key="op.userId" class="operator-tag">
        {{ op.userName }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { NodeStatus } from "../types";
import { dedupeOperatorsByUser } from "../hooks/useFlowStatus";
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
const nodeName = computed(() => localName.value || props.node?.text?.value || "开始");

/** 名称超过 4 字时圆内会省略，悬停显示全名 */
const labelTruncated = computed(() => nodeName.value.length > 4);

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
.start-node {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;

  // 必须用 margin 而非父级 padding：节点内容按 100% 尺寸渲染，
  // 父级 padding 会让内容盒比模型高度多出 padding，量测回写后节点持续上移
  .node-circle {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    gap: 1px;
    align-items: center;
    justify-content: center;
    width: 70px;
    height: 70px;
    color: #fff;
    background: #67c23a;
    border-radius: 50%;
    box-shadow: 0 2px 8px rgb(103 194 58 / 40%);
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
  }

  &.status-active {
    // 与人工节点一致：整块透明度脉冲。box-shadow 光晕会被 foreignObject 裁剪，几乎看不见
    animation: pulse 1.5s ease-in-out infinite;

    .node-circle {
      background: #409eff;
      box-shadow: 0 2px 8px rgb(64 158 255 / 40%);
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

.node-operators {
  position: absolute;
  top: 100%;
  left: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  justify-content: center;
  width: 100%;
  margin-top: 2px;

  .operator-tag {
    padding: 0 5px;
    font-size: 9px;
    color: #409eff;
    background: #ecf5ff;
    border-radius: 6px;
  }
}
</style>
