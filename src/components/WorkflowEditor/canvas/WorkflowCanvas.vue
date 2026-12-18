<template>
  <div class="canvas-container" :class="{ 'canvas-grab': dragMode && !panning, 'canvas-grabbing': panning }">
    <div
      :ref="setCanvasRef"
      class="logicflow-canvas"
      :class="{ 'touch-gestures': readonly && touchGestures }"
      @drop="handleDrop"
      @dragover.prevent
    />
    <!-- Vue 节点 Teleport 容器 -->
    <component :is="TeleportComponent" v-if="flowId" :flow-id="flowId" />
    <!-- 框选矩形 -->
    <div
      v-if="boxRect"
      class="box-select-rect"
      :style="{ left: boxRect.x + 'px', top: boxRect.y + 'px', width: boxRect.w + 'px', height: boxRect.h + 'px' }"
    />
    <!-- 画布滚动条（内容超出可视区时显示，可拖动平移画布） -->
    <div v-show="hBar.visible" class="wf-scrollbar horizontal">
      <div
        class="wf-scrollbar-thumb"
        :style="{ width: hBar.size * 100 + '%', left: hBar.pos * 100 + '%' }"
        @pointerdown="onHThumbPointerDown"
      />
    </div>
    <div v-show="vBar.visible" class="wf-scrollbar vertical">
      <div
        class="wf-scrollbar-thumb"
        :style="{ height: vBar.size * 100 + '%', top: vBar.pos * 100 + '%' }"
        @pointerdown="onVThumbPointerDown"
      />
    </div>
    <!-- 流程状态图例（仅在传入 flowStatus 时显示） -->
    <StatusLegend v-if="flowStatus" />
    <!-- 浮动工具条插槽：由宿主决定按钮与显隐（PC 端为 Element Plus tooltip，移动端自备 Vant 工具条） -->
    <slot name="toolbar" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type LogicFlow from "@logicflow/core";
import { snapCoord, useWorkflow, type WorkflowNodeAdapter, type WorkflowNotifyType } from "../hooks/useWorkflow";
import { useFlowStatus } from "../hooks/useFlowStatus";
import { useCanvasScrollbar } from "../hooks/useCanvasScrollbar";
import { useCanvasPan } from "../hooks/useCanvasPan";
import { useCanvasTouchGestures } from "../hooks/useCanvasTouchGestures";
import StatusLegend from "../status/StatusLegend.vue";
import type { FlowInstanceStatus, NodeType, WorkflowDefinition } from "../types";

/**
 * 工作流画布内核（零 UI 库依赖）。
 *
 * <p>只负责 LogicFlow 画布本身：实例生命周期、节点/连线渲染、状态着色、滚动条、
 * 平移与触摸手势、自动适应画布、拖放新增节点、框选。不包含任何 Element Plus /
 * Vant 组件——PC 设计器（index.vue）与移动端只读查看（MobileFlowChart）都复用本组件，
 * 保证两端节点、连线、箭头、配色与手势完全一致。</p>
 */
const props = withDefaults(
  defineProps<{
    /** 流程定义数据；传入后自动渲染，变化时重新渲染 */
    modelValue?: WorkflowDefinition | null;
    readonly?: boolean;
    /** 只读模式下允许点选节点（配合 node-click 事件） */
    selectable?: boolean;
    /** 流程实例状态（驱动节点/连线状态着色与图例） */
    flowStatus?: FlowInstanceStatus | null;
    /** 只读画布的触摸手势：单指拖动平移、双指捏合缩放（触屏查看场景） */
    touchGestures?: boolean;
    /** 数据渲染完成后自动适应画布（替代默认的视口左上角对齐） */
    autoFitView?: boolean;
    /** 缩放下限，缺省 0.2（与 LogicFlow 一致）；大流程在小屏需要更小的适配比例 */
    minZoom?: number;
    /**
     * 画布左上角被宿主浮层（状态图例 / 浮动工具栏）占据的留白（屏幕像素）。
     * 初始视图与「适应画布」据此避开浮层，避免流程内容被压住。
     */
    contentInset?: { left: number; top: number };
    /** 消息提示回调（如禁止自连），缺省静默 */
    notify?: (type: WorkflowNotifyType, message: string) => void;
    /**
     * 节点类型适配（缺省标准工作流口径）：数据处理流等场景注入自有节点注册与类型映射，
     * 复用同一画布内核（实例生命周期/滚动条/平移/框选/撤销），不复制工作流外壳
     */
    nodeAdapter?: WorkflowNodeAdapter;
    /** 网格样式：mesh 线状（缺省）/ dot 点状（数据流设计器使用） */
    gridType?: "mesh" | "dot";
    /** 网格尺寸（缺省 20）；传入时节点落点、拖拽结束与方向键移动均以网格为单位 */
    gridSize?: number;
    /** 是否允许拖拽缩放节点（缺省 true）；流程设计器传 false 固定节点尺寸 */
    allowResize?: boolean;
  }>(),
  {
    modelValue: null,
    readonly: false,
    selectable: false,
    flowStatus: null,
    touchGestures: false,
    autoFitView: false,
    minZoom: 0.2,
    contentInset: () => ({ left: 0, top: 0 }),
    notify: undefined,
    nodeAdapter: undefined,
    gridSize: undefined,
    allowResize: true
  }
);

const emit = defineEmits<{
  /** 画布初始化完成：宿主可拿到实例挂载自己的编辑期监听 */
  ready: [payload: { lf: LogicFlow | null; containerRef: HTMLElement | null; flowId: string }];
  /** 节点点击：只读点选模式由 useWorkflow 回调，编辑模式由本组件透传 */
  "node-click": [node: any | null];
  /** 新增节点（拖放或 addNode 方法）：宿主可据此同步选中态/属性面板 */
  "node-added": [node: any];
  /** 节点双击（仅编辑模式） */
  "node-dblclick": [node: any];
  /** 空白点击（仅编辑模式，用于关闭属性面板等） */
  "blank-click": [];
  /** 历史栈变化（驱动撤销/重做按钮态） */
  "history-change": [payload: { canUndo: boolean; canRedo: boolean }];
  /** 拖动模式开关变化（只读态浮动工具条高亮） */
  "drag-mode-change": [active: boolean];
  /** 图数据渲染完成（状态着色与自动适应之后） */
  rendered: [];
}>();

const {
  lf,
  containerRef,
  flowId,
  TeleportComponent,
  initWorkflow,
  renderData,
  getJsonData,
  addNode,
  deleteSelected,
  undo,
  redo,
  zoomIn,
  zoomOut,
  resetZoom,
  fitView: fitViewNative
} = useWorkflow({
  readonly: props.readonly,
  selectable: props.selectable,
  notify: props.notify,
  nodeAdapter: props.nodeAdapter,
  gridType: props.gridType,
  gridSize: props.gridSize,
  allowResize: props.allowResize,
  onSelectNode: node => emit("node-click", node)
});

/** 画布容器模板引用（交给 useWorkflow 与各画布 hook 共用） */
const setCanvasRef = (el: unknown) => {
  containerRef.value = (el as HTMLDivElement | null) ?? null;
};

// 流程状态着色
const { applyStatus } = useFlowStatus({ lf, flowStatus: computed(() => props.flowStatus) });

// 画布滚动条
const {
  hBar,
  vBar,
  onHThumbPointerDown,
  onVThumbPointerDown,
  scrollByDelta,
  alignTopLeft,
  setup: setupScrollbar
} = useCanvasScrollbar({ lf, containerRef, getInset: () => props.contentInset });

// 画布拖动平移（中键 + 只读态左键拖动模式）
const { dragMode, panning, toggleDragMode, resetDragMode, setup: setupCanvasPan } = useCanvasPan({
  lf,
  containerRef,
  readonly: props.readonly
});

// 只读画布触摸手势（单指拖动平移 + 双指捏合缩放）
const { setup: setupTouchGestures } = useCanvasTouchGestures({
  lf,
  containerRef,
  enabled: () => props.readonly && props.touchGestures
});

watch(dragMode, active => emit("drag-mode-change", active));

/** LogicFlow 原生 fitView 的边距口径：offset 20 即四周各 10px */
const FIT_PADDING = 10;

/**
 * 适应画布：内容在扣除宿主浮层留白后的可用区域内居中。
 *
 * <p>无留白时沿用 LogicFlow 原生实现（移动端、小屏只读查看保持既有表现）；
 * 有留白时自行计算缩放与平移，避免内容被左上角的图例 / 工具栏压住。</p>
 */
const fitView = () => {
  const instance = lf.value;
  const container = containerRef.value;
  const { left, top } = props.contentInset;
  if (!instance || !container || (left <= 0 && top <= 0)) {
    fitViewNative();
    return;
  }

  const gm = instance.graphModel as any;
  if (!gm.nodes?.length) return;

  const availW = container.clientWidth - left;
  const availH = container.clientHeight - top;
  if (availW <= FIT_PADDING * 2 || availH <= FIT_PADDING * 2) {
    fitViewNative();
    return;
  }

  const rect = gm.getVirtualRectSize();
  const ratio = Math.min(
    (availW - FIT_PADDING * 2) / Math.max(rect.width, 1),
    (availH - FIT_PADDING * 2) / Math.max(rect.height, 1)
  );
  const tm = gm.transformModel;
  const centerX = left + availW / 2;
  const centerY = top + availH / 2;
  tm.zoom(ratio, [centerX, centerY]);
  // zoom 只定缩放，再把内容中心平移到可用区中心
  const [contentX, contentY] = tm.CanvasPointToHtmlPoint([rect.x, rect.y]);
  tm.translate(centerX - contentX, centerY - contentY);
};

/** 恢复默认视角：缩放回 100% 并平移回初始对齐位置 */
const resetView = () => {
  resetZoom();
  alignTopLeft();
};

/**
 * 只读查看：图渲染完成后自动适应画布。
 *
 * <p>延后两帧执行，确保滚动条的「视口对齐左上角」与状态着色都已应用，避免被覆盖。</p>
 */
const scheduleAutoFitView = () => {
  if (!props.autoFitView) return;
  requestAnimationFrame(() => requestAnimationFrame(() => fitView()));
};

/**
 * 滚轮处理：滚轮用于上下/左右滚动画布（编辑与只读模式统一），
 * 滚动范围钳制在内容包围盒内，到顶/到底后不再继续滚动。
 */
const handleWheel = (ev: WheelEvent) => {
  ev.preventDefault();
  // deltaMode: 0=像素，1=行，2=页；统一换算为像素
  const factor = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? containerRef.value?.clientHeight || 600 : 1;
  scrollByDelta(ev.deltaX * factor, ev.deltaY * factor);
};

/** 新增节点并广播 node-added（拖放与编程插入共用，宿主据此同步选中态与属性面板） */
const addNodeAndNotify = (type: NodeType, x: number, y: number) => {
  const data = addNode(type, x, y);
  if (data) emit("node-added", data);
  return data;
};

/** 拖放新增节点（节点库拖入） */
const handleDrop = (event: DragEvent) => {
  if (props.readonly) return;
  const type = event.dataTransfer?.getData("nodeType") as NodeType;
  if (!type || !lf.value) return;
  // 客户端坐标 → 画布坐标（画布平移/缩放后两者不一致，必须经 transformModel 换算）
  const { canvasOverlayPosition } = lf.value.getPointByClient({ x: event.clientX, y: event.clientY });
  addNodeAndNotify(type, canvasOverlayPosition.x, canvasOverlayPosition.y);
};

// ==================== 左键框选 ====================

let boxSelecting = false;
let boxStartX = 0;
let boxStartY = 0;
const boxRect = ref<{ x: number; y: number; w: number; h: number } | null>(null);

/**
 * 按下这些元素时不启动框选：它们都是画布上可交互的图形，
 * 拖拽它们（连线端点调整点、锚点、缩放手柄等）会与框选手势冲突——
 * 鼠标移动过程中画出虚线选框，松开后误把选框覆盖的节点全部选中。
 */
const NON_BOX_SELECT_SELECTOR = [
  ".lf-node-content", // 节点内容
  ".lf-edge", // 连线
  ".lf-node-anchor", // 节点锚点
  ".lf-node-anchor-hover", // 锚点悬停放大态
  ".lf-edge-adjust-point", // 连线端点调整点
  ".lf-node-select-decorate", // 节点选中装饰框
  ".lf-element-text", // 元素文本
  '[class*="lf-resize-control"]' // 节点缩放手柄
].join(", ");

const handleBoxPointerDown = (ev: PointerEvent) => {
  // 只读模式下禁止框选
  if (props.readonly) return;
  // 仅左键且点在画布空白处（不在节点/连线上）
  if (ev.button !== 0) return;
  const target = ev.target as HTMLElement;
  // 只在点击 logicflow-canvas 或 svg[name=canvas-overlay] 时启动框选
  if (!target.closest(".logicflow-canvas")) return;
  if (target.closest(NON_BOX_SELECT_SELECTOR)) return;
  const svgOverlay = target.closest('svg[name="canvas-overlay"]');
  if (!svgOverlay && !target.classList.contains("logicflow-canvas")) return;

  boxSelecting = true;
  const containerRect = containerRef.value!.getBoundingClientRect();
  boxStartX = ev.clientX - containerRect.left;
  boxStartY = ev.clientY - containerRect.top;
  boxRect.value = { x: boxStartX, y: boxStartY, w: 0, h: 0 };
};

const handleBoxPointerMove = (ev: PointerEvent) => {
  if (!boxSelecting) return;
  const containerRect = containerRef.value!.getBoundingClientRect();
  const curX = ev.clientX - containerRect.left;
  const curY = ev.clientY - containerRect.top;
  boxRect.value = {
    x: Math.min(boxStartX, curX),
    y: Math.min(boxStartY, curY),
    w: Math.abs(curX - boxStartX),
    h: Math.abs(curY - boxStartY)
  };
};

/**
 * 键盘方向键微调选中节点位置（编辑态）：
 * 选中节点后按 ↑↓←→ 每次移动 1px，按住 Shift 每次移动 10px；
 * 传入 gridSize 时（数据流）以网格为单位移动（Shift 为 5 格），移动后吸附到网格点。
 * 依赖 LogicFlow 内置 keyboard（Mousetrap 绑定在画布容器上），
 * 在属性面板输入框内打字时不会误触发（Mousetrap 会排除 input/textarea/select）。
 * 放在画布内核统一实现，工作流与数据流共用，避免两份实现行为分叉。
 */
const setupArrowKeyMove = () => {
  const instance = lf.value;
  if (!instance) return;
  const gridSnap = props.gridSize && props.gridSize > 0 ? props.gridSize : undefined;
  const step = gridSnap ?? 1;
  const bigStep = gridSnap ? gridSnap * 5 : 10;
  const moveSelected = (dx: number, dy: number, size: number) => (e: KeyboardEvent) => {
    if (!lf.value) return;
    // 编辑文本（双击改名）时不触发
    if (lf.value.graphModel.textEditElement) return;
    const selected = lf.value.getSelectElements(false);
    const nodeIds = ((selected.nodes || []) as any[]).map(node => node.id).filter(Boolean);
    if (nodeIds.length === 0) return;
    lf.value.graphModel.moveNodes(nodeIds, dx * size, dy * size);
    // 起始位置不在网格时，按网格步长移动后仍可能偏离网格点，这里兜底吸附
    if (gridSnap) {
      nodeIds.forEach((id: string) => {
        const model = lf.value?.getNodeModelById(id) as any;
        if (!model) return;
        model.moveTo(snapCoord(model.x, gridSnap), snapCoord(model.y, gridSnap));
      });
    }
    e.preventDefault();
  };
  // 方向键每次移动 1px（网格模式为 1 格）；Mousetrap 对带修饰键的组合不会命中单键绑定，故 Shift 组合需单独绑定
  instance.keyboard.on("up", moveSelected(0, -1, step));
  instance.keyboard.on("down", moveSelected(0, 1, step));
  instance.keyboard.on("left", moveSelected(-1, 0, step));
  instance.keyboard.on("right", moveSelected(1, 0, step));
  instance.keyboard.on("shift+up", moveSelected(0, -1, bigStep));
  instance.keyboard.on("shift+down", moveSelected(0, 1, bigStep));
  instance.keyboard.on("shift+left", moveSelected(-1, 0, bigStep));
  instance.keyboard.on("shift+right", moveSelected(1, 0, bigStep));
};

const handleBoxPointerUp = (ev: PointerEvent) => {
  if (!boxSelecting || !lf.value) return;
  boxSelecting = false;
  const rect = boxRect.value;
  boxRect.value = null;

  // 太小的拖拽不算框选（可能是点击）
  if (!rect || (rect.w < 5 && rect.h < 5)) return;

  // 将屏幕坐标转换为画布坐标，选中框内所有节点
  const gm = lf.value.graphModel;
  const containerElRect = containerRef.value!.getBoundingClientRect();
  const topLeft = gm.getPointByClient({ x: containerElRect.left + rect.x, y: containerElRect.top + rect.y });
  const bottomRight = gm.getPointByClient({
    x: containerElRect.left + rect.x + rect.w,
    y: containerElRect.top + rect.y + rect.h
  });

  const minX = Math.min(topLeft.canvasOverlayPosition.x, bottomRight.canvasOverlayPosition.x);
  const maxX = Math.max(topLeft.canvasOverlayPosition.x, bottomRight.canvasOverlayPosition.x);
  const minY = Math.min(topLeft.canvasOverlayPosition.y, bottomRight.canvasOverlayPosition.y);
  const maxY = Math.max(topLeft.canvasOverlayPosition.y, bottomRight.canvasOverlayPosition.y);

  // 清除之前的选中
  gm.clearSelectElements();

  // 选中框内的所有节点
  const nodes = gm.nodes as any[];
  nodes.forEach(node => {
    const halfW = node.width / 2;
    const halfH = node.height / 2;
    if (node.x + halfW >= minX && node.x - halfW <= maxX && node.y + halfH >= minY && node.y - halfH <= maxY) {
      gm.selectNodeById(node.id, true);
    }
  });
};

// 宿主数据变化 → 重新渲染
watch(
  () => props.modelValue,
  value => {
    if (lf.value) renderData(value);
  },
  { deep: true }
);

onMounted(async () => {
  await nextTick();
  initWorkflow();

  // 方向键移动选中节点（只读查看不启用）
  if (!props.readonly) setupArrowKeyMove();

  // 缩放下限：大流程在小屏 fitView 需要的比例可能低于 LogicFlow 默认的 0.2
  if (props.minZoom > 0 && lf.value) {
    lf.value.graphModel.transformModel.setZoomMiniSize(props.minZoom);
  }

  setupScrollbar();
  setupCanvasPan();
  setupTouchGestures();

  if (lf.value) {
    lf.value.on("graph:rendered", () => {
      // 图渲染完成后重新应用在途流程状态（节点状态/已走边高亮）
      applyStatus(props.flowStatus);
      // 只读查看：渲染后适应画布（须晚于滚动条的左上角对齐）
      scheduleAutoFitView();
      emit("rendered");
    });

    lf.value.on("history:change", ({ data }: any) => {
      emit("history-change", { canUndo: data?.undoAble ?? false, canRedo: data?.redoAble ?? false });
    });

    // 编辑模式的节点点击/双击/空白点击透传（只读点选由 useWorkflow.onSelectNode 回调）
    lf.value.on("node:click", ({ data }: any) => {
      if (!props.readonly) emit("node-click", data);
    });
    lf.value.on("node:dbclick", ({ data }: any) => {
      if (props.readonly) return;
      emit("node-dblclick", data);
    });
    lf.value.on("blank:click", () => {
      if (!props.readonly) emit("blank-click");
    });
  }

  // 滚轮上下/左右滚动画布（编辑与只读模式统一，带边界钳制）
  containerRef.value?.addEventListener("wheel", handleWheel, { passive: false });
  // 左键框选节点
  containerRef.value?.addEventListener("pointerdown", handleBoxPointerDown);
  document.addEventListener("pointermove", handleBoxPointerMove);
  document.addEventListener("pointerup", handleBoxPointerUp);

  if (props.modelValue) renderData(props.modelValue);

  emit("ready", { lf: lf.value, containerRef: containerRef.value, flowId: flowId.value });
});

onBeforeUnmount(() => {
  containerRef.value?.removeEventListener("wheel", handleWheel);
  containerRef.value?.removeEventListener("pointerdown", handleBoxPointerDown);
  document.removeEventListener("pointermove", handleBoxPointerMove);
  document.removeEventListener("pointerup", handleBoxPointerUp);
});

defineExpose({
  lf,
  containerRef,
  flowId,
  renderData,
  getJsonData,
  addNode: addNodeAndNotify,
  deleteSelected,
  undo,
  redo,
  zoomIn,
  zoomOut,
  resetZoom,
  fitView,
  resetView,
  toggleDragMode,
  resetDragMode
});
</script>

<style scoped lang="scss">
.canvas-container {
  position: relative;
  flex: 1;
  width: 100%;
  height: 100%;
  overflow: hidden;

  // 拖动模式激活（未拖动时）显示手型光标；!important 压过只读态容器默认光标
  &.canvas-grab,
  &.canvas-grab * {
    cursor: grab !important;
  }

  // 拖动平移期间（中键或左键拖动），整个容器（含子元素）显示手型抓取光标
  &.canvas-grabbing,
  &.canvas-grabbing * {
    cursor: grabbing !important;
  }

  .logicflow-canvas {
    width: 100%;
    height: 100%;

    // 触摸手势开启时接管浏览器手势，避免单指拖动被识别为页面滚动、双指被识别为页面缩放
    &.touch-gestures {
      touch-action: none;
    }
  }

  .box-select-rect {
    position: absolute;
    border: 2px dashed var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    opacity: 0.6;
    pointer-events: none;
    z-index: 10;
  }

  // 画布滚动条（覆盖式，内容超出可视区时显示）
  .wf-scrollbar {
    position: absolute;
    z-index: 20;
    border-radius: 5px;
    background: rgb(0 0 0 / 6%);

    &.horizontal {
      right: 14px;
      bottom: 4px;
      left: 4px;
      height: 8px;
    }

    &.vertical {
      top: 4px;
      right: 4px;
      bottom: 14px;
      width: 8px;
    }

    .wf-scrollbar-thumb {
      position: absolute;
      border-radius: 4px;
      background: rgb(0 0 0 / 25%);
      cursor: pointer;
      transition: background 0.15s;

      &:hover {
        background: rgb(0 0 0 / 40%);
      }
    }

    &.horizontal .wf-scrollbar-thumb {
      top: 1px;
      bottom: 1px;
    }

    &.vertical .wf-scrollbar-thumb {
      left: 1px;
      right: 1px;
    }
  }
}
</style>

<!-- 非 scoped 样式：覆盖 LogicFlow 内部结构（两端共用，必须随内核一起加载） -->
<style lang="scss">
/*
 * 节点内容容器填满 foreignObject（即模型宽高），保证 Vue 节点组件
 * 居中填满节点区域，与锚点（模型边缘）对齐。
 */
.custom-vue-node-content {
  width: 100%;
  height: 100%;
  /*
   * 节点选中时 LogicFlow 把选中框样式（stroke:#409eff; stroke-width:2）作为呈现属性
   * 写到 foreignObject 上，stroke 是继承属性，会穿透进 HTML 内容里的图标 <svg><path>
   * （path 仅声明 fill=currentColor），细笔画被整条描蓝，表现为"选中后内部图标也是选中样式"。
   * 在内容根节点显式复位，斩断继承链；图标自身声明的 stroke 不受影响。
   */
  stroke: none;
}

/*
 * 自定义节点的 HTML 内容（foreignObject 内）不拦截鼠标事件，
 * 让事件穿透到底层 SVG，保证锚点（拖拽连线）和节点选中/拖动正常工作。
 */
.custom-vue-node-content,
.custom-vue-node-content * {
  pointer-events: none;
}

/*
 * foreignObject 元素本身也需要禁止捕获事件，
 * 否则其矩形区域会拦截鼠标事件，导致节点缩放（resize）拖拽柄无法响应。
 * 事件会穿透到同级的透明 rect（pointer-events 默认 auto），仍可选中/拖拽节点。
 *
 * overflow: visible 让节点内容可以溢出包围盒显示（开始节点的操作人标签挂在节点下方，
 * 不占包围盒）；foreignObject 默认裁剪会让这部分内容不可见。
 */
.lf-node-content foreignObject {
  pointer-events: none;
  overflow: visible;
}

/*
 * 节点四角缩放拖拽柄的光标反馈：
 * 左上/右下角为左上-右下斜向箭头，右上/左下角为右上-左下斜向箭头，
 * 提示用户此处可拖拽缩放而非移动节点。
 */
.lf-resize-control-nw,
.lf-resize-control-se {
  cursor: nwse-resize;
}

.lf-resize-control-ne,
.lf-resize-control-sw {
  cursor: nesw-resize;
}

/*
 * LogicFlow 默认给 .lf-edge-append（连线加宽点击区域）设了 cursor: pointer，
 * 鼠标经过连线时显示手型光标，体验不友好。覆盖为 default 保持默认箭头。
 */
.lf-edge-append {
  cursor: default;
}

/*
 * 连线条件标签（.lf-line-text）可拖动调整位置，
 * 悬停时显示移动光标提示用户可拖拽。
 */
.lf-line-text {
  cursor: move;
}

/*
 * 备注节点被选中或悬停时，其余流程节点半透明（节点组件经 useNoteDim 加上 is-dimmed）。
 * .workflow-node 仅流程设计器节点使用，数据流节点根 class 为 df-node，不受影响。
 */
.workflow-node.is-dimmed {
  opacity: 0.3;
  transition: opacity 0.15s ease;
}

/*
 * 节点选中态：外扩描边环，不改动节点自身边框与阴影。
 *
 * 直接依赖 LogicFlow 原生写入 <g class="lf-node"> 的 lf-node-selected class（isSelected 时必有），
 * 不经过 Vue 事件广播，任何节点都能稳定显示；
 * 选择器带 .lf-node 提高特异性，压过各节点组件 scoped 里的 box-shadow。
 *
 * 备注节点除外：其模型开放了原生缩放（resizable），选中/悬停时由 LogicFlow 渲染
 * 虚线外框 + 四角控制点（与数据处理流备注一致），不再叠加实线描边。
 */
.lf-node.lf-node-selected .workflow-node:not(.annotation-node) {
  outline: 2px solid #409eff;
  outline-offset: 2px;
}
</style>
