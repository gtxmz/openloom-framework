<template>
  <div class="workflow-node annotation-node" :class="{ 'is-selected': selected, 'is-dimmed': dimmed }">
    <div v-if="hasContent" class="annotation-note__content" v-html="contentHtml" />
    <div v-else class="annotation-note__empty">内容为空，在右侧属性面板点击编辑</div>
    <template v-if="editable">
      <span class="note-handle is-top" @pointerdown.stop.prevent="onHandleDown('top', $event)" @mousedown.stop.prevent />
      <span
        class="note-handle is-right"
        @pointerdown.stop.prevent="onHandleDown('right', $event)"
        @mousedown.stop.prevent
      />
      <span
        class="note-handle is-bottom"
        @pointerdown.stop.prevent="onHandleDown('bottom', $event)"
        @mousedown.stop.prevent
      />
      <span class="note-handle is-left" @pointerdown.stop.prevent="onHandleDown('left', $event)" @mousedown.stop.prevent />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { useNoteDim } from "../hooks/useNoteDim";
import { useNodeSelected } from "../hooks/useNodeSelected";

/**
 * 备注节点：黄色便签，纯装饰，不参与执行与连线。
 *
 * 内容为富文本（properties.content），在属性面板编辑；四边手柄单轴、四角手柄双向调整宽高，
 * 尺寸按画布网格取整并经 properties.width/height 持久化。
 */

/** 最小尺寸：6×3 格（14px 网格） */
const NOTE_MIN_WIDTH = 84;
const NOTE_MIN_HEIGHT = 42;

const props = defineProps<{
  node?: any;
  graph?: any;
}>();

/** 富文本内容（经画布事件中心同步，模型属性变化不触发重渲染） */
const content = ref("");
/** 选中或悬停其它备注节点时半透明 */
const { dimmed } = useNoteDim(props);
/** 是否为当前选中节点（模型 setSelected 广播，覆盖点击/框选/程序选中/取消） */
const { selected } = useNodeSelected(props);

/** 消毒后的富文本 HTML */
const contentHtml = computed(() => sanitizeHtml(content.value));

/** 去掉标签与空白后是否仍有可见内容 */
const hasContent = computed(() => {
  const text = content.value
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return text.length > 0;
});

/** 画布只读（isSilentMode）时不提供缩放手柄 */
const editable = computed(() => !props.graph?.editConfigModel?.isSilentMode);

const syncContent = () => {
  const value = props.node?.properties?.content;
  content.value = typeof value === "string" ? value : "";
};

const handlePropertiesChange = (event?: { id?: string }) => {
  if (event?.id && props.node?.id && event.id !== props.node.id) return;
  syncContent();
};

/** 备注节点悬停广播：其余节点（含其它备注）半透明，突出当前备注 */
const broadcastHover = (hovering: boolean) => {
  props.graph?.eventCenter?.emit("wf:note-hover", { id: props.node?.id, hovering });
};

/**
 * 悬停改为画布节点事件驱动：内核全局样式让节点 HTML 层事件穿透
 * （.custom-vue-node-content * / foreignObject 均 pointer-events:none），
 * 组件自身的 pointerenter 不会触发，悬停落在节点透明 rect 上。
 */
const handleNodeMouseEnter = (event?: { data?: { id?: string } }) => {
  if (event?.data?.id && event.data.id === props.node?.id) broadcastHover(true);
};

const handleNodeMouseLeave = (event?: { data?: { id?: string } }) => {
  if (event?.data?.id && event.data.id === props.node?.id) broadcastHover(false);
};

type ResizeDir = "top" | "right" | "bottom" | "left";

interface ResizeState {
  dir: ResizeDir;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
}

let resizeState: ResizeState | null = null;
/** 拖拽前的节点可拖动状态（结束后原样恢复） */
let prevDraggable = true;

/** 尺寸按画布网格取整，保证备注宽高恒为网格整数倍 */
const snapSize = (value: number, gridSize: number) => Math.round(value / gridSize) * gridSize;

const onHandleDown = (dir: ResizeDir, event: PointerEvent) => {
  if (!props.node) return;
  event.preventDefault();
  event.stopPropagation();
  resizeState = {
    dir,
    startX: event.clientX,
    startY: event.clientY,
    startW: props.node.width,
    startH: props.node.height
  };
  // 拖拽手柄期间禁用 LogicFlow 的节点拖动，避免画布同时平移
  prevDraggable = props.node.draggable !== false;
  props.node.draggable = false;
  document.addEventListener("pointermove", onHandleMove);
  document.addEventListener("pointerup", onHandleUp);
  document.addEventListener("pointercancel", onHandleUp);
};

/**
 * 缩放：目标尺寸取起点尺寸 + 总位移（不逐帧累积），按网格取整后
 * 经 LogicFlow 的 resize() 官方通道更新，内部按 delta/2 平移节点中心，使拖拽边对侧固定。
 * 四边手柄只动一个轴；四角双向缩放由 LogicFlow 原生控制点承担（与数据处理流备注一致）。
 */
const onHandleMove = (event: PointerEvent) => {
  if (!resizeState || !props.node) return;
  event.preventDefault();
  const scale = Number(props.graph?.transformModel?.SCALE) || 1;
  const gridSize = Number(props.graph?.gridSize ?? props.graph?.graphModel?.gridSize) || 14;
  const { dir, startX, startY, startW, startH } = resizeState;
  const dx = (event.clientX - startX) / scale;
  const dy = (event.clientY - startY) / scale;
  const isLeft = dir === "left";
  const isRight = dir === "right";
  const isTop = dir === "top";
  const isBottom = dir === "bottom";

  let targetW = isLeft ? startW - dx : isRight ? startW + dx : props.node.width;
  let targetH = isTop ? startH - dy : isBottom ? startH + dy : props.node.height;
  targetW = Math.max(NOTE_MIN_WIDTH, snapSize(targetW, gridSize));
  targetH = Math.max(NOTE_MIN_HEIGHT, snapSize(targetH, gridSize));

  const deltaW = targetW - props.node.width;
  const deltaH = targetH - props.node.height;
  if (Math.abs(deltaW) < 0.5 && Math.abs(deltaH) < 0.5) return;

  // 右/下扩为正移、左/上扩为负移（resize 内部再除以 2）
  const deltaX = isRight ? deltaW : isLeft ? -deltaW : 0;
  const deltaY = isBottom ? deltaH : isTop ? -deltaH : 0;
  props.node.resize({ width: targetW, height: targetH, deltaX, deltaY });
};

const onHandleUp = () => {
  resizeState = null;
  if (props.node) props.node.draggable = prevDraggable;
  document.removeEventListener("pointermove", onHandleMove);
  document.removeEventListener("pointerup", onHandleUp);
  document.removeEventListener("pointercancel", onHandleUp);
};

onMounted(() => {
  syncContent();
  const graph: any = props.graph;
  graph?.eventCenter?.on("node:properties-change", handlePropertiesChange);
  graph?.eventCenter?.on("node:mouseenter", handleNodeMouseEnter);
  graph?.eventCenter?.on("node:mouseleave", handleNodeMouseLeave);
});

onBeforeUnmount(() => {
  const graph: any = props.graph;
  graph?.eventCenter?.off("node:properties-change", handlePropertiesChange);
  graph?.eventCenter?.off("node:mouseenter", handleNodeMouseEnter);
  graph?.eventCenter?.off("node:mouseleave", handleNodeMouseLeave);
  document.removeEventListener("pointermove", onHandleMove);
  document.removeEventListener("pointerup", onHandleUp);
  document.removeEventListener("pointercancel", onHandleUp);
});
</script>

<style scoped lang="scss">
.annotation-node {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
  background: #fdf9be;
  border: 1px solid #e2d97e;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 8%);
  cursor: move;
}

.annotation-note__content {
  flex: 1 1 auto;
  min-width: 0;
  padding: 6px 8px;
  overflow: hidden;
  font-size: 13px;
  line-height: 1.5;
  color: #4d4a1f;
  word-break: break-word;
  pointer-events: none;

  :deep(p) {
    margin: 0 0 4px;
  }

  :deep(p:last-child) {
    margin-bottom: 0;
  }

  :deep(ul),
  :deep(ol) {
    margin: 0 0 4px;
    padding-left: 18px;
  }

  :deep(table) {
    border-collapse: collapse;

    td,
    th {
      padding: 2px 6px;
      border: 1px solid #d8cf74;
    }
  }
}

.annotation-note__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 12px;
  font-size: 12px;
  line-height: 1.4;
  color: #9a9456;
  text-align: center;
  pointer-events: none;
}

.note-handle {
  position: absolute;
  z-index: 2;
  /* 内核全局样式（.custom-vue-node-content *）让节点 HTML 层事件穿透，
     手柄需显式恢复命中，否则无光标反馈且无法拖拽 */
  pointer-events: auto;

  &.is-top {
    top: 0;
    right: 8px;
    left: 8px;
    height: 8px;
    cursor: ns-resize;
  }

  &.is-bottom {
    right: 8px;
    bottom: 0;
    left: 8px;
    height: 8px;
    cursor: ns-resize;
  }

  &.is-left {
    top: 8px;
    bottom: 8px;
    left: 0;
    width: 8px;
    cursor: ew-resize;
  }

  &.is-right {
    top: 8px;
    right: 0;
    bottom: 8px;
    width: 8px;
    cursor: ew-resize;
  }
}
</style>
