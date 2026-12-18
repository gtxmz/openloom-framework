<template>
  <div class="df-note" :class="{ 'is-selected': selected, 'is-dimmed': dimmed }">
    <div v-if="hasContent" class="df-note__content" v-html="contentHtml" />
    <div v-else class="df-note__empty">内容为空，在右侧属性面板点击编辑</div>
    <template v-if="editable">
      <span
        class="df-note__handle is-top"
        @pointerdown.stop.prevent="onHandleDown('top', $event)"
        @mousedown.stop.prevent
      />
      <span
        class="df-note__handle is-right"
        @pointerdown.stop.prevent="onHandleDown('right', $event)"
        @mousedown.stop.prevent
      />
      <span
        class="df-note__handle is-bottom"
        @pointerdown.stop.prevent="onHandleDown('bottom', $event)"
        @mousedown.stop.prevent
      />
      <span
        class="df-note__handle is-left"
        @pointerdown.stop.prevent="onHandleDown('left', $event)"
        @mousedown.stop.prevent
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { sanitizeHtml } from "@/utils/sanitizeHtml";
import { NOTE_MIN_SIZE } from "../canvas/registerDataFlowNodes";

/**
 * 备注说明节点：纯装饰，不参与执行与节点记录。
 *
 * 背景 #FDF9BE，内容为富文本（仅文字与格式），通过属性面板编辑；
 * 四边手柄可单轴调整宽高（画布只读时隐藏），尺寸由节点模型写入 properties 持久化。
 */
const props = defineProps<{
  /** LogicFlow VueNode 注册库注入的节点模型实例（非 Vue 响应式） */
  node?: any;
  /** LogicFlow 图模型 */
  graph?: any;
}>();

/** 富文本内容（经画布事件中心同步，模型属性变化不触发重渲染） */
const content = ref("");
/** 是否为当前选中节点（宿主经画布事件中心广播） */
const selected = ref(false);
/** 是否有其它备注节点正在悬停（有则本备注同样半透明） */
const hoverDimmed = ref(false);
/** 是否选中了其它备注节点（有则本备注同样半透明） */
const selectDimmed = ref(false);
const dimmed = computed(() => hoverDimmed.value || selectDimmed.value);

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

const handleSelectChange = (event?: { id?: string | null; decorative?: boolean }) => {
  selected.value = Boolean(event?.id && event.id === props.node?.id);
  selectDimmed.value = Boolean(event?.id && event.decorative && event.id !== props.node?.id);
};

/** 备注节点悬停广播：其余节点（含其它备注）半透明，突出当前备注 */
const broadcastHover = (hovering: boolean) => {
  props.graph?.eventCenter?.emit("df:note-hover", { id: props.node?.id, hovering });
};

/**
 * 悬停改为画布节点事件驱动：内核全局样式让节点 HTML 层事件穿透
 * （.custom-vue-node-content * / foreignObject 均 pointer-events:none），
 * 组件的 pointerenter 不会触发，悬停落在节点透明 rect 上。
 */
const handleNodeMouseEnter = (event?: { data?: { id?: string } }) => {
  if (event?.data?.id && event.data.id === props.node?.id) broadcastHover(true);
};

const handleNodeMouseLeave = (event?: { data?: { id?: string } }) => {
  if (event?.data?.id && event.data.id === props.node?.id) broadcastHover(false);
};

/** 其它备注节点悬停时本备注同样半透明 */
const handleNoteHover = (event?: { id?: string; hovering?: boolean }) => {
  hoverDimmed.value = Boolean(event?.hovering && event.id !== props.node?.id);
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
 * 单轴缩放：目标尺寸取起点尺寸 + 总位移（不逐帧累积），
 * 经 LogicFlow 的 resize() 官方通道更新（与四角控制点同一刷新链路），
 * 内部按 delta/2 平移节点中心，使拖拽边对侧固定。
 */
const onHandleMove = (event: PointerEvent) => {
  if (!resizeState || !props.node) return;
  event.preventDefault();
  const scale = Number(props.graph?.transformModel?.SCALE) || 1;
  const { dir, startX, startY, startW, startH } = resizeState;
  const dx = (event.clientX - startX) / scale;
  const dy = (event.clientY - startY) / scale;

  let targetW = dir === "left" ? startW - dx : dir === "right" ? startW + dx : props.node.width;
  let targetH = dir === "top" ? startH - dy : dir === "bottom" ? startH + dy : props.node.height;
  targetW = Math.max(NOTE_MIN_SIZE.width, Math.round(targetW));
  targetH = Math.max(NOTE_MIN_SIZE.height, Math.round(targetH));

  const deltaW = targetW - props.node.width;
  const deltaH = targetH - props.node.height;
  if (Math.abs(deltaW) < 0.5 && Math.abs(deltaH) < 0.5) return;

  // 右/下扩为正移、左/上扩为负移（resize 内部再除以 2）
  const deltaX = dir === "right" ? deltaW : dir === "left" ? -deltaW : 0;
  const deltaY = dir === "bottom" ? deltaH : dir === "top" ? -deltaH : 0;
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
  const selectedIds: string[] = (graph?.getSelectElements?.()?.nodes ?? []).map((item: any) => item.id);
  selected.value = Boolean(props.node?.id && selectedIds.includes(props.node.id));
  // 挂载晚于宿主广播（如拖入即选中）时，从画布模型补齐变暗状态
  selectDimmed.value = Boolean(
    graph?.__dfSelectedDecorative && graph?.__dfSelectedId && graph.__dfSelectedId !== props.node?.id
  );
  graph?.eventCenter?.on("node:properties-change", handlePropertiesChange);
  graph?.eventCenter?.on("df:node-select", handleSelectChange);
  graph?.eventCenter?.on("df:note-hover", handleNoteHover);
  graph?.eventCenter?.on("node:mouseenter", handleNodeMouseEnter);
  graph?.eventCenter?.on("node:mouseleave", handleNodeMouseLeave);
});

onBeforeUnmount(() => {
  props.graph?.eventCenter?.off("node:properties-change", handlePropertiesChange);
  props.graph?.eventCenter?.off("df:node-select", handleSelectChange);
  props.graph?.eventCenter?.off("df:note-hover", handleNoteHover);
  props.graph?.eventCenter?.off("node:mouseenter", handleNodeMouseEnter);
  props.graph?.eventCenter?.off("node:mouseleave", handleNodeMouseLeave);
  document.removeEventListener("pointermove", onHandleMove);
  document.removeEventListener("pointerup", onHandleUp);
  document.removeEventListener("pointercancel", onHandleUp);
});
</script>

<style scoped lang="scss">
.df-note {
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
  transition: opacity 0.15s ease;

  &.is-dimmed {
    opacity: 0.3;
  }

  &.is-selected {
    border-color: #409eff;
    box-shadow: 0 0 0 1px #409eff;
  }
}

.df-note__content {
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

.df-note__empty {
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

.df-note__handle {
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
