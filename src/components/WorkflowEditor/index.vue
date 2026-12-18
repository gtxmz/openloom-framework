<template>
  <div class="workflow-editor" :class="{ readonly }">
    <!-- 顶部工具栏 -->
    <div v-if="!readonly" class="editor-toolbar">
      <div class="toolbar-left">
        <span class="editor-title">工作流设计器</span>
      </div>
      <div class="toolbar-right">
        <!-- 撤销/重做 -->
        <el-tooltip v-if="isToolbarActionVisible('undo')" content="撤销" placement="top" :show-after="500">
          <div class="toolbar-btn" :class="{ disabled: !canUndo }" @click="canUndo && handleUndo()">
            <Icon icon="carbon:undo" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip v-if="isToolbarActionVisible('redo')" content="重做" placement="top" :show-after="500">
          <div class="toolbar-btn" :class="{ disabled: !canRedo }" @click="canRedo && handleRedo()">
            <Icon icon="carbon:redo" width="20" />
          </div>
        </el-tooltip>
        <el-divider v-if="showDividerBetween(toolbarGroups.history, toolbarGroups.zoom)" direction="vertical" />
        <!-- 缩放 -->
        <el-tooltip v-if="isToolbarActionVisible('zoomIn')" content="放大" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="zoomIn">
            <Icon icon="ep:zoom-in" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip v-if="isToolbarActionVisible('zoomOut')" content="缩小" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="zoomOut">
            <Icon icon="ep:zoom-out" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip v-if="isToolbarActionVisible('fitView')" content="适应画布" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="fitView">
            <Icon icon="ep:full-screen" width="20" />
          </div>
        </el-tooltip>
        <el-divider v-if="showDividerBetween(toolbarGroups.zoom, toolbarGroups.file)" direction="vertical" />
        <!-- 功能按钮 -->
        <el-tooltip v-if="isToolbarActionVisible('exportJson')" content="导出JSON" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="exportJson">
            <Icon icon="ep:download" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip v-if="isToolbarActionVisible('importJson')" content="导入JSON" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="importJsonVisible = true">
            <Icon icon="ep:upload" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip v-if="isToolbarActionVisible('deleteSelected')" content="删除选中" placement="top" :show-after="500">
          <div class="toolbar-btn danger" @click="deleteSelected">
            <Icon icon="ep:delete" width="20" />
          </div>
        </el-tooltip>
        <el-divider v-if="showDividerBetween(toolbarGroups.file, toolbarGroups.save)" direction="vertical" />
        <el-tooltip v-if="isToolbarActionVisible('validate')" content="校验流程" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="handleValidate">
            <Icon icon="ep:circle-check" width="20" />
          </div>
        </el-tooltip>
        <!-- 保存（loading 状态由父组件通过 saving 属性控制） -->
        <el-tooltip v-if="isToolbarActionVisible('save')" content="保存" placement="top" :show-after="500">
          <div class="toolbar-btn" :class="{ 'is-loading': saving }" @click="handleSave">
            <Icon v-if="!saving" icon="carbon:save" width="20" />
            <el-icon v-else class="is-loading"><Loading /></el-icon>
          </div>
        </el-tooltip>
      </div>
    </div>

    <div class="editor-body">
      <!-- 左侧节点面板 -->
      <div v-if="!readonly && visibleNodeMetas.length > 0" class="node-palette">
        <div class="palette-title">节点库</div>
        <div
          v-for="meta in visibleNodeMetas"
          :key="meta.type"
          class="palette-item"
          :class="{ disabled: isPaletteDisabled(meta.type) }"
          :draggable="!isPaletteDisabled(meta.type) ? 'true' : 'false'"
          :title="isPaletteDisabled(meta.type) ? '画布中已存在该节点' : ''"
          @dragstart="handleDragStart($event, meta.type)"
        >
          <Icon
            :icon="meta.icon"
            width="18"
            height="18"
            :color="isPaletteDisabled(meta.type) ? undefined : meta.color"
            :rotate="meta.type === 'parallel' ? 1 : undefined"
          />
          <span class="item-label">{{ meta.label }}</span>
        </div>
      </div>

      <!-- 中间画布：内核组件（LogicFlow 画布/手势/滚动条/图例），零 UI 库依赖，移动端复用同一份 -->
      <WorkflowCanvas
        ref="canvasRef"
        :model-value="modelValue"
        :readonly="readonly"
        :selectable="selectable"
        :flow-status="flowStatus"
        :touch-gestures="touchGestures"
        :auto-fit-view="autoFitView"
        :min-zoom="minZoom"
        :content-inset="canvasContentInset"
        :notify="notifyMessage"
        :grid-size="14"
        :allow-resize="allowResize"
        @node-click="handleCanvasNodeClick"
        @node-dblclick="handleCanvasNodeDblclick"
        @blank-click="handleCanvasBlankClick"
        @history-change="handleHistoryChange"
        @drag-mode-change="dragMode = $event"
        @ready="handleCanvasReady"
      >
        <template #toolbar>
          <!-- 只读态浮动快捷工具条（竖排于图例下方）；属性抽屉打开时隐藏避免遮挡 -->
          <div
            v-if="toolbarVisible"
            class="canvas-toolbar"
            :style="`top: ${toolbarTop}px; left: ${OVERLAY_OFFSET}px; --wf-overlay-size: ${OVERLAY_SIZE}px`"
          >
            <el-tooltip content="放大" placement="right" :show-after="500">
              <div class="toolbar-btn" @click="zoomIn">
                <Icon icon="ep:zoom-in" width="20" />
              </div>
            </el-tooltip>
            <el-tooltip content="缩小" placement="right" :show-after="500">
              <div class="toolbar-btn" @click="zoomOut">
                <Icon icon="ep:zoom-out" width="20" />
              </div>
            </el-tooltip>
            <el-tooltip :content="dragMode ? '退出拖动' : '拖动'" placement="right" :show-after="500">
              <div class="toolbar-btn" :class="{ active: dragMode }" @click="toggleDragMode">
                <Icon icon="mdi:arrow-all" width="20" />
              </div>
            </el-tooltip>
            <el-tooltip content="适应画布" placement="right" :show-after="500">
              <div class="toolbar-btn" @click="fitView">
                <Icon icon="ep:full-screen" width="20" />
              </div>
            </el-tooltip>
            <el-tooltip content="恢复默认" placement="right" :show-after="500">
              <div class="toolbar-btn" @click="handleResetView">
                <Icon icon="carbon:zoom-reset" width="20" />
              </div>
            </el-tooltip>
          </div>
          <!-- 选中连线后的浮动操作条（编辑态）：个别连线自动效果不佳时把它锁定，退出自动重算 -->
          <div
            v-if="!readonly && !configPreview && selectedEdgeId"
            class="canvas-toolbar edge-toolbar"
            :style="`top: ${OVERLAY_OFFSET}px; right: ${OVERLAY_OFFSET}px`"
          >
            <el-tooltip
              :content="selectedEdgeLocked ? '解锁走线：恢复按锚点自动生成路径' : '锁定走线：保留当前折线形状，节点移动时只跟随两端'"
              placement="left"
              :show-after="500"
              popper-class="wf-edge-tooltip"
            >
              <div class="toolbar-btn" :class="{ active: selectedEdgeLocked }" @click="toggleEdgeLock">
                <Icon :icon="selectedEdgeLocked ? 'mdi:lock-open-variant' : 'mdi:lock-outline'" width="20" />
              </div>
            </el-tooltip>
          </div>
        </template>
      </WorkflowCanvas>
    </div>

    <!-- 节点属性配置抽屉（右侧弹出）；嵌套在外层全屏对话框内时须 append-to-body，否则其 body 会被外层 .el-dialog__body{overflow:hidden} 罩住无法滚动 -->
    <el-drawer
      v-model="dialogVisible"
      :title="getNodeType(dialogNode) ? `属性配置 - ${getNodeTypeName(dialogNode)}` : '属性配置'"
      size="640px"
      append-to-body
      :close-on-click-modal="true"
      :close-on-press-escape="true"
      destroy-on-close
      class="node-property-drawer"
      @closed="handleDialogClosed"
    >
      <div v-if="dialogNode" class="dialog-body">
        <!-- 人工节点配置 -->
        <ManualPanel
          v-if="getNodeType(dialogNode) === 'manual'"
          :node="dialogNode"
          :lf="lf"
          :view-list="viewList"
          :data-model="dataModel"
          :roles="roleOptions"
          :disabled="configPreview"
        />
        <!-- 抄送节点配置 -->
        <CcPanel
          v-else-if="getNodeType(dialogNode) === 'cc'"
          :node="dialogNode"
          :lf="lf"
          :disabled="configPreview"
        />
        <!-- 条件节点配置 -->
        <ConditionPanel
          v-else-if="getNodeType(dialogNode) === 'condition'"
          :node="dialogNode"
          :lf="lf"
          :data-model="dataModel"
          :disabled="configPreview"
        />
        <!-- 聚合节点配置 -->
        <MergePanel
          v-else-if="getNodeType(dialogNode) === 'merge'"
          :node="dialogNode"
          :lf="lf"
          :disabled="configPreview"
        />
        <!-- 子流程节点配置 -->
        <SubprocessPanel
          v-else-if="getNodeType(dialogNode) === 'subprocess'"
          :node="dialogNode"
          :lf="lf"
          :businesses="subprocessBusinesses"
          :loader="subprocessLoader"
          :data-model="dataModel"
          :disabled="configPreview"
        />
        <!-- 任务节点配置 -->
        <TaskPanel
          v-else-if="getNodeType(dialogNode) === 'task'"
          :node="dialogNode"
          :lf="lf"
          :script-list="scriptList"
          :disabled="configPreview"
        />
        <!-- 等待事件节点配置 -->
        <WaitEventPanel
          v-else-if="getNodeType(dialogNode) === 'waitEvent'"
          :node="dialogNode"
          :lf="lf"
          :disabled="configPreview"
        />
        <!-- 备注节点配置 -->
        <AnnotationPanel
          v-else-if="getNodeType(dialogNode) === 'annotation'"
          :node="dialogNode"
          :lf="lf"
          :disabled="configPreview"
        />
        <!-- 开始节点配置 -->
        <StartPanel
          v-else-if="getNodeType(dialogNode) === 'start'"
          :node="dialogNode"
          :lf="lf"
          :view-list="viewList"
          :data-model="dataModel"
          :roles="roleOptions"
          :disabled="configPreview"
        />
        <!-- 通用节点配置 -->
        <div v-else class="common-panel">
          <el-form label-width="80px">
            <el-form-item label="节点名称">
              <el-input v-model="commonNodeName" :disabled="configPreview" @change="handleNodeNameChange" />
            </el-form-item>
          </el-form>
        </div>
      </div>
    </el-drawer>

    <!-- 节点状态 Tooltip -->
    <NodeTooltip
      :visible="tooltipVisible"
      :x="tooltipX"
      :y="tooltipY"
      :node-name="tooltipNodeName"
      :status-info="tooltipStatusInfo"
      @tooltip-enter="handleTooltipEnter"
      @tooltip-leave="handleTooltipLeave"
    />

    <!-- 导入JSON对话框 -->
    <el-dialog v-model="importJsonVisible" title="导入工作流JSON" width="600px" draggable :close-on-click-modal="false">
      <el-input v-model="importJsonText" type="textarea" :rows="15" placeholder="请粘贴工作流JSON数据" />
      <template #footer>
        <el-button @click="importJsonVisible = false">取消</el-button>
        <el-button type="primary" @click="handleImportJson">确定导入</el-button>
      </template>
    </el-dialog>

    <!-- 右键菜单（节点/连线） -->
    <ContextMenu :visible="menuVisible" :x="menuX" :y="menuY" :items="menuItems" @close="closeMenu" />

    <!-- 跳转条件对话框 -->
    <ConditionDialog
      v-model:visible="conditionVisible"
      :label="conditionLabel"
      :expression="conditionExpression"
      :data-model="dataModel"
      @confirm="handleConditionConfirm"
    />

    <!-- 导出JSON对话框 -->
    <JsonExportDialog
      v-model:visible="jsonExportVisible"
      :content="jsonExportContent"
      :errors="jsonExportErrors"
      file-name="workflow"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { onBeforeRouteLeave, useRoute, type RouteLocationNormalizedLoadedGeneric } from "vue-router";
import { Loading } from "@element-plus/icons-vue";
import { Icon } from "@iconify/vue/offline";
import { ElMessage, ElMessageBox } from "element-plus";
import { ElementState } from "@logicflow/core";
import type LogicFlow from "@logicflow/core";
import { useTabsStore } from "@/stores/modules/tabs";
import { roleApi } from "@/api/modules/platform/role";
import { deptApi } from "@/api/modules/platform/dept";
import { postApi } from "@/api/modules/platform/post";
import { userApi } from "@/api/modules/platform/user";
import { shouldShowNodeTooltip } from "./hooks/useFlowStatus";
import type { OrgRefSets } from "./hooks/useValidate";
import { validateFieldPermWarnings, validatePrevAssigneeWarnings, validateWorkflow } from "./hooks/useValidate";
import { NODE_META_LIST, createDefaultWorkflow } from "./config";
import { parseWorkflowNodeType } from "./plugins/registerNodes";
import WorkflowCanvas from "./canvas/WorkflowCanvas.vue";
import { OVERLAY_GAP, OVERLAY_OFFSET, OVERLAY_SIZE, resolveOverlayInset } from "./canvasOverlay";
import ManualPanel from "./panels/ManualPanel.vue";
import StartPanel from "./panels/StartPanel.vue";
import CcPanel from "./panels/CcPanel.vue";
import ConditionPanel from "./panels/ConditionPanel.vue";
import MergePanel from "./panels/MergePanel.vue";
import SubprocessPanel from "./panels/SubprocessPanel.vue";
import TaskPanel from "./panels/TaskPanel.vue";
import AnnotationPanel from "./panels/AnnotationPanel.vue";
import WaitEventPanel from "./panels/WaitEventPanel.vue";
import ConditionDialog from "./panels/ConditionDialog.vue";
import JsonExportDialog from "./panels/JsonExportDialog.vue";
import ContextMenu from "./menu/ContextMenu.vue";
import NodeTooltip from "./status/NodeTooltip.vue";
import type {
  WorkflowDefinition,
  FlowInstanceStatus,
  NodeType,
  NodeStatus,
  WorkflowMenuItem,
  ToolbarActionType,
  SubprocessBusinessOption,
  SubprocessDataLoader,
  ScriptOption,
  ViewOption,
  DataModel,
  WorkflowRoleOption
} from "./types";
import { UNIQUE_NODE_TYPES } from "./types";

// Props
const props = withDefaults(
  defineProps<{
    modelValue?: WorkflowDefinition | null;
    readonly?: boolean;
    flowStatus?: FlowInstanceStatus | null;
    /** 是否正在保存，由父组件控制 */
    saving?: boolean;
    /** 只读模式下允许点选节点（配合 @node-click 事件，用于流程干预选择目标节点等场景） */
    selectable?: boolean;
    /** 配置预览模式（配合 selectable 使用）：只读画布上点击节点弹出只读属性面板，用于流程定义查看 */
    configPreview?: boolean;
    /** 节点库中要显示的节点类型；不传则显示全部 */
    nodeTypes?: NodeType[];
    /** 工具栏中要显示的按钮；不传则显示全部 */
    toolbarActions?: ToolbarActionType[];
    /** 子流程所属业务列表（供子流程节点跨业务选择） */
    subprocessBusinesses?: SubprocessBusinessOption[];
    /** 子流程配置数据加载回调（宿主注入：候选工作流与映射字段树） */
    subprocessLoader?: SubprocessDataLoader;
    /** 可选任务节点业务脚本列表（供任务节点选择，触发事件=任务节点且启用） */
    scriptList?: ScriptOption[];
    /** 可选视图列表（供人员节点选择PC端/移动端视图） */
    viewList?: ViewOption[];
    /** 数据模型字段列表（供人工节点“模型字段”审批人选择） */
    dataModel?: DataModel[];
    /** 只读画布的触摸手势：单指拖动平移、双指捏合缩放（触屏查看场景） */
    touchGestures?: boolean;
    /** 只读查看：数据渲染完成后自动适应画布（替代默认的视口左上角对齐） */
    autoFitView?: boolean;
    /** 只读态是否显示右下角浮动工具条；窄屏由宿主自备工具条时关闭 */
    showCanvasToolbar?: boolean;
    /** 缩放下限，缺省 0.2（与 LogicFlow 一致）；大流程在小屏需要更小的适配比例 */
    minZoom?: number;
    /** 是否启用 LogicFlow 原生缩放控制点（仅备注节点开放，其余节点模型层固定不可缩放）；缺省开启 */
    allowResize?: boolean;
  }>(),
  {
    modelValue: null,
    readonly: false,
    flowStatus: null,
    saving: false,
    selectable: false,
    configPreview: false,
    nodeTypes: () => NODE_META_LIST.map(meta => meta.type),
    toolbarActions: () => ["undo", "redo", "exportJson", "importJson", "deleteSelected", "save", "validate"],
    subprocessBusinesses: () => [],
    scriptList: () => [],
    viewList: () => [],
    dataModel: () => [],
    touchGestures: false,
    autoFitView: false,
    showCanvasToolbar: true,
    minZoom: 0.2,
    allowResize: true
  }
);

// Emits
const emit = defineEmits<{
  "update:modelValue": [value: WorkflowDefinition | null];
  /** 保存事件，父组件可通过 @save 监听并获取当前工作流定义数据 */
  save: [data: WorkflowDefinition | null];
  /** 只读点选模式（selectable）下的节点点击事件：node 为节点数据，null 表示空白处点击取消选中 */
  nodeClick: [node: any | null];
}>();

// ==================== 画布内核（WorkflowCanvas）状态与代理 ====================

/** 画布内核暴露的视图/数据能力 */
interface WorkflowCanvasHandle {
  renderData: (data: WorkflowDefinition | null) => void;
  getJsonData: () => WorkflowDefinition | null;
  addNode: (type: NodeType, x: number, y: number) => void;
  deleteSelected: () => void;
  undo: () => void;
  redo: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  fitView: () => void;
  resetView: () => void;
  toggleDragMode: () => void;
  resetDragMode: () => void;
}

const canvasRef = ref<WorkflowCanvasHandle | null>(null);

/** LogicFlow 实例：画布内核初始化完成后注入，属性面板、校验、右键菜单等编辑期逻辑共用 */
const lf = shallowRef<LogicFlow | null>(null);
/** 画布容器 DOM：右键菜单与「滚动关闭菜单」监听挂在该元素上 */
const containerRef = ref<HTMLElement | null>(null);

const selectedNode = ref<any>(null);
/** 只读态点选的节点 id：与编辑态 selectedNode 一起作为备注选中变暗广播的来源 */
const activeNodeId = ref<string | null>(null);
/** 当前选中的连线 id（编辑态浮动操作条据此显隐） */
const selectedEdgeId = ref<string | null>(null);
/** 选中的连线是否处于锁定走线状态 */
const selectedEdgeLocked = ref(false);
const dialogNode = ref<any>(null);
const canUndo = ref(false);
const canRedo = ref(false);
/** 只读态「拖动模式」开关镜像（由画布内核事件同步，驱动浮动工具条高亮） */
const dragMode = ref(false);

/** 浮动工具条显隐：只读态 + 宿主允许显示 + 属性抽屉未打开 */
const toolbarVisible = computed(() => props.readonly && props.showCanvasToolbar && !dialogVisible.value);

/** 画布初始视图需要让出的左上角留白（图例与竖排工具条占据的区域） */
const canvasContentInset = computed(() => resolveOverlayInset(!!props.flowStatus, toolbarVisible.value));

/** 竖排工具条顶部位置：图例显示时排在其下方，否则贴画布上沿 */
const toolbarTop = computed(() => (props.flowStatus ? OVERLAY_OFFSET + OVERLAY_SIZE + OVERLAY_GAP : OVERLAY_OFFSET));

const renderData = (data: WorkflowDefinition | null) => canvasRef.value?.renderData(data);
const getJsonData = (): WorkflowDefinition | null => canvasRef.value?.getJsonData() ?? null;
const deleteSelected = () => canvasRef.value?.deleteSelected();
const zoomIn = () => canvasRef.value?.zoomIn();
const zoomOut = () => canvasRef.value?.zoomOut();
const fitView = () => canvasRef.value?.fitView();
const toggleDragMode = () => canvasRef.value?.toggleDragMode();
const resetDragMode = () => canvasRef.value?.resetDragMode();

/** 消息提示注入画布内核：内核层零 UI 库依赖，PC 端由 Element Plus 承接 */
const notifyMessage = (type: "warning" | "success" | "error" | "info", message: string) => {
  ElMessage({ type, message });
};

/** 画布初始化完成：接管实例并挂载编辑期专属监听 */
const handleCanvasReady = (payload: { lf: LogicFlow | null; containerRef: HTMLElement | null }) => {
  lf.value = payload.lf;
  containerRef.value = payload.containerRef;
  refreshUniqueNodeFlags();
  // 初始渲染后恢复驳回线样式
  applyRejectEdgeStyles();
  if (props.readonly) return;
  // 连线选中态：驱动「锁定走线」浮动按钮
  payload.lf?.on("edge:click", ({ data }: any) => {
    syncSelectedEdge(data?.id ?? null);
  });
  payload.lf?.on("edge:delete", ({ data }: any) => {
    if (data?.id === selectedEdgeId.value) syncSelectedEdge(null);
  });
  // 右键菜单：使用原生 contextmenu 监听（不依赖 LogicFlow 事件代理，多选时同样可靠）
  containerRef.value?.addEventListener("contextmenu", handleContainerContextMenu);
  containerRef.value?.addEventListener("wheel", closeMenu);
};

/**
 * 同步选中的连线。
 *
 * 边模型的 properties 不是响应式的，锁定状态单独存一份 ref，
 * 切换锁定后显式刷新，避免浮动按钮图标滞后。
 */
const syncSelectedEdge = (edgeId: string | null) => {
  selectedEdgeId.value = edgeId;
  const edge = edgeId ? (lf.value?.getEdgeModelById(edgeId) as any) : null;
  selectedEdgeLocked.value = Boolean(edge?.properties?.manualRoute);
};

/** 切换选中连线的锁定走线状态：锁定后保留当前折线，解锁后恢复自动路由 */
const toggleEdgeLock = () => {
  const edgeId = selectedEdgeId.value;
  if (!edgeId || !lf.value) return;
  const edge = lf.value.getEdgeModelById(edgeId) as any;
  if (!edge) {
    syncSelectedEdge(null);
    return;
  }
  const locked = !edge.properties?.manualRoute;
  lf.value.setProperties(edgeId, { manualRoute: locked });
  edge.resyncFromAnchors?.();
  syncSelectedEdge(edgeId);
  notifyMessage("success", locked ? "已锁定走线，拖动节点时保留当前形状" : "已解锁走线，恢复自动路由");
};

/** 画布节点点击：只读点选透传宿主；配置预览打开只读属性面板；编辑态同步选中节点 */
const handleCanvasNodeClick = (node: any | null) => {
  activeNodeId.value = node?.id ?? null;
  if (props.readonly) {
    if (props.configPreview) dialogNode.value = node;
    if (props.selectable) emit("nodeClick", node);
    return;
  }
  selectedNode.value = node;
  syncSelectedEdge(null);
};

/** 画布节点双击（仅编辑态）：打开属性配置抽屉 */
const handleCanvasNodeDblclick = (node: any) => {
  if (props.readonly) return;
  selectedNode.value = node;
  dialogNode.value = node;
};

/** 画布空白点击（仅编辑态）：取消选中并关闭属性面板 */
const handleCanvasBlankClick = () => {
  activeNodeId.value = null;
  selectedNode.value = null;
  dialogNode.value = null;
  syncSelectedEdge(null);
};

/**
 * 广播当前选中节点：选中备注节点时其余节点半透明（节点组件经 useNoteDim 消费）。
 * 节点已从画布删除时按未选中处理，避免残留 id 让其它节点一直变暗。
 */
const broadcastNodeSelect = () => {
  const instance: any = lf.value;
  if (!instance) return;
  const id = selectedNode.value?.id ?? activeNodeId.value ?? null;
  const model = id ? instance.graphModel?.getNodeModelById?.(id) : null;
  const annotation = Boolean(model && parseWorkflowNodeType(model.type) === "annotation");
  instance.__wfSelectedId = annotation ? id : null;
  instance.__wfSelectedAnnotation = annotation;
  instance.eventCenter?.emit("wf:node-select", { id: annotation ? id : null, annotation });
};

watch([selectedNode, activeNodeId], broadcastNodeSelect);

/** 历史栈变化：同步撤销/重做按钮态 */
const handleHistoryChange = (payload: { canUndo: boolean; canRedo: boolean }) => {
  canUndo.value = payload.canUndo;
  canRedo.value = payload.canRedo;
};

// 节点库显示过滤（父组件通过 nodeTypes prop 控制）
const visibleNodeMetas = computed(() => {
  const allowed = new Set(props.nodeTypes);
  return NODE_META_LIST.filter(meta => allowed.has(meta.type));
});

// 工具栏按钮显示集合（父组件通过 toolbarActions prop 控制）
const isToolbarActionVisible = (action: ToolbarActionType): boolean => {
  return props.toolbarActions.includes(action);
};

// 工具栏分组及分隔条可见性：相邻分组均有可见按钮时才显示分隔条，避免出现孤立分隔条
const toolbarGroups = {
  history: ["undo", "redo"] as ToolbarActionType[],
  zoom: ["zoomIn", "zoomOut", "fitView"] as ToolbarActionType[],
  file: ["exportJson", "importJson", "deleteSelected"] as ToolbarActionType[],
  save: ["validate", "save"] as ToolbarActionType[]
};
const isGroupVisible = (group: ToolbarActionType[]) => group.some(a => isToolbarActionVisible(a));
const showDividerBetween = (left: ToolbarActionType[], right: ToolbarActionType[]) =>
  isGroupVisible(left) && isGroupVisible(right);

// 开始/结束节点唯一性：画布中已存在时禁用对应节点库条目
const hasStartNode = ref(false);
const hasEndNode = ref(false);

const refreshUniqueNodeFlags = () => {
  if (!lf.value) return;
  const nodes = lf.value.graphModel.nodes as any[];
  hasStartNode.value = nodes.some(n => parseWorkflowNodeType(n.type) === "start");
  hasEndNode.value = nodes.some(n => parseWorkflowNodeType(n.type) === "end");
};

/** 节点库条目是否应被禁用（开始/结束节点已存在） */
const isPaletteDisabled = (type: NodeType): boolean => {
  if (type === "start") return hasStartNode.value;
  if (type === "end") return hasEndNode.value;
  return false;
};

// Tooltip 状态
const tooltipVisible = ref(false);
const tooltipX = ref(0);
const tooltipY = ref(0);
const tooltipNodeName = ref("");
const tooltipStatusInfo = ref<NodeStatus | null>(null);
let tooltipHideTimer: ReturnType<typeof setTimeout> | null = null;

/** 鼠标移入 tooltip 时取消隐藏定时器 */
const handleTooltipEnter = () => {
  if (tooltipHideTimer) {
    clearTimeout(tooltipHideTimer);
    tooltipHideTimer = null;
  }
};

/** 鼠标移出 tooltip 时延迟隐藏 */
const handleTooltipLeave = () => {
  tooltipHideTimer = setTimeout(() => {
    tooltipVisible.value = false;
    tooltipHideTimer = null;
  }, 300);
};

// 导入JSON
const importJsonVisible = ref(false);
const importJsonText = ref("");

// 导出JSON（对话框 + JSON 查看器）
const jsonExportVisible = ref(false);
const jsonExportContent = ref("");
const jsonExportErrors = ref<string[]>([]);

// 右键菜单状态
const menuVisible = ref(false);
const menuX = ref(0);
const menuY = ref(0);
const menuItems = ref<WorkflowMenuItem[]>([]);
const menuTargetId = ref("");

// 跳转条件对话框状态
const conditionVisible = ref(false);
const conditionEdgeId = ref("");
const conditionLabel = ref("");
const conditionExpression = ref("");

// 获取节点类型
const getNodeType = (node: any): NodeType | null => {
  if (!node) return null;
  return parseWorkflowNodeType(node.type) || node.properties?._nodeType || null;
};

/** 获取节点类型中文名称（用于对话框标题） */
const getNodeTypeName = (node: any): string => {
  const type = getNodeType(node);
  if (!type) return "";
  const nameMap: Record<NodeType, string> = {
    start: "开始节点",
    end: "归档节点",
    void: "作废节点",
    manual: "人工节点",
    condition: "条件路由",
    parallel: "并行路由",
    merge: "聚合路由",
    cc: "抄送节点",
    subprocess: "子流程",
    task: "任务节点",
    waitEvent: "等待事件",
    annotation: "备注"
  };
  return nameMap[type] || "";
};

/** 对话框可见性：由 dialogNode 驱动 */
const dialogVisible = computed({
  get: () => (!props.readonly || props.configPreview) && !!dialogNode.value,
  set: (val: boolean) => {
    if (!val) {
      dialogNode.value = null;
    }
  }
});

/** 对话框关闭后取消节点选中 */
const handleDialogClosed = () => {
  dialogNode.value = null;
  selectedNode.value = null;
  if (lf.value) {
    lf.value.clearSelectElements();
  }
};

// 通用节点名称（用于通用面板的双向绑定）
const commonNodeName = ref("");

// 监听对话框节点变化，同步通用面板的名称
watch(
  () => dialogNode.value,
  node => {
    if (node) {
      commonNodeName.value = node.text?.value || "";
    }
  },
  { immediate: true }
);

// 节点名称变更
const handleNodeNameChange = (value: string) => {
  const node = dialogNode.value || selectedNode.value;
  if (!node || !lf.value) return;
  lf.value.updateText(node.id, value);
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: node.id, text: value } }));
};

// 拖拽开始（唯一性节点已存在时禁止拖拽）：放置由画布内核处理
const handleDragStart = (event: DragEvent, type: NodeType) => {
  if (isPaletteDisabled(type)) {
    event.preventDefault();
    return;
  }
  event.dataTransfer?.setData("nodeType", type);
};

/** 字段权限角色选项（设计器内加载一次，人工/开始节点面板共用） */
const roleOptions = ref<WorkflowRoleOption[]>([]);
/** 角色列表是否加载成功：失败时跳过角色有效性校验，避免把未知角色全部判为无效 */
const rolesLoaded = ref(false);
/** 岗位/部门编码集合（null=未加载成功，校验时跳过该维度的有效性判定） */
const postCodes = ref<ReadonlySet<string> | null>(null);
const deptCodes = ref<ReadonlySet<string> | null>(null);

/** 递归收集组织树编码（含子节点） */
const collectTreeCodes = (nodes: SimpleTreeType[] | undefined, into: Set<string>) => {
  for (const node of nodes ?? []) {
    if (node.code) into.add(node.code);
    if (node.children) collectTreeCodes(node.children, into);
  }
};

const loadTreeCodes = async (
  loader: () => Promise<{ data?: SimpleTreeType[] }>,
  target: typeof postCodes
) => {
  try {
    const res = await loader();
    const set = new Set<string>();
    collectTreeCodes(res.data, set);
    target.value = set;
  } catch {
    target.value = null;
  }
};

const loadRoleOptions = async () => {
  try {
    const res = await roleApi().getSimpleRoleList();
    roleOptions.value = (res.data ?? []).map(role => ({
      id: String(role.id),
      code: String(role.code ?? ""),
      name: role.name
    }));
    rolesLoaded.value = true;
  } catch {
    rolesLoaded.value = false;
  }
  //岗位/部门用于校验自定义审批人/抄送人/上一节点范围里的编码引用是否存在
  void loadTreeCodes(() => postApi().getSimpleTree(), postCodes);
  void loadTreeCodes(() => deptApi().getSimpleTree(), deptCodes);
};

/**
 * 当前流程已确认存在的被引用人员账号（大写）。
 * 人员账号没有全量列表接口，改为只对流程里实际引用的账号做批量存在性查询；
 * null=尚未查询或查询失败，校验时跳过人员维度（不把未知当无效）
 */
const referencedAccounts = ref<ReadonlySet<string> | null>(null);

/**
 * 组织业务键集合：工作流内角色/岗位/部门按编码、人员按账号引用。
 * 各维度未加载成功时为 null，校验时跳过该维度（不把未知当无效）
 */
const orgRefs = computed<OrgRefSets>(() => ({
  roleCodes: rolesLoaded.value
    ? new Set(roleOptions.value.map(role => role.code).filter(code => !!code))
    : null,
  postCodes: postCodes.value,
  deptCodes: deptCodes.value,
  accounts: referencedAccounts.value
}));

/** 收集流程中被引用的人员账号（大写去重）：人工节点自定义审批人、抄送人、子流程固定发起人 */
const collectReferencedAccounts = (data: WorkflowDefinition): string[] => {
  const accounts = new Set<string>();
  const addAccounts = (values: unknown) => {
    if (!Array.isArray(values)) return;
    for (const value of values) {
      const account = String(value ?? "").trim();
      if (account) accounts.add(account.toUpperCase());
    }
  };
  for (const node of data.nodes ?? []) {
    const props = (node.properties ?? {}) as Record<string, unknown>;
    if (node.type === "manual") {
      addAccounts((props.customAssignees as Record<string, unknown> | undefined)?.accounts);
    } else if (node.type === "cc") {
      addAccounts((props.customRecipients as Record<string, unknown> | undefined)?.accounts);
    } else if (node.type === "subprocess") {
      const initiatorAccount = String(props.initiatorAccount ?? "").trim();
      if (initiatorAccount) accounts.add(initiatorAccount.toUpperCase());
    }
  }
  return [...accounts];
};

/** 查询被引用账号在当前环境的存在情况；查询失败置 null，校验时跳过人员账号维度 */
const refreshReferencedAccounts = async (data: WorkflowDefinition) => {
  const accounts = collectReferencedAccounts(data);
  if (accounts.length === 0) {
    referencedAccounts.value = new Set();
    return;
  }
  try {
    const res = await userApi().getUsersByAccounts(accounts);
    const found = (res.data ?? [])
      .map(user => String(user.account ?? "").toUpperCase())
      .filter(account => !!account);
    referencedAccounts.value = new Set(found);
  } catch {
    referencedAccounts.value = null;
  }
};

// 校验流程
const handleValidate = async () => {
  const data = getJsonData();
  if (!data) {
    ElMessage.warning("画布为空，请先设计流程");
    return;
  }
  await refreshReferencedAccounts(data);
  const errors = validateWorkflow(data, props.dataModel, orgRefs.value);
  if (errors.length > 0) {
    showValidationList(`流程校验失败（${errors.length} 个问题）`, errors);
    return;
  }
  //警告不阻断保存：必填字段只读在字段已由前序节点填好时是合法配置，由设计者自行判断
  const warnings = [...validateFieldPermWarnings(data, props.dataModel), ...validatePrevAssigneeWarnings(data)];
  if (warnings.length > 0) {
    showValidationList(`流程校验通过，但有 ${warnings.length} 条提醒`, warnings);
    return;
  }
  ElMessage.success("流程校验通过");
};

/** 弹出带确认按钮的提示框，每条问题独立一行（不会自动消失） */
const showValidationList = (title: string, lines: string[]) => {
  ElMessageBox.alert(
    `<div style="max-height: 300px; overflow-y: auto; line-height: 1.8; text-align: left;">${lines
      .map((e, i) => `<div>${i + 1}. ${e}</div>`)
      .join("")}</div>`,
    title,
    { dangerouslyUseHTMLString: true, confirmButtonText: "确定" }
  ).catch(() => {});
};

// 保存：先校验，通过后触发 save 事件
const handleSave = async () => {
  if (props.saving) return;
  const data = getJsonData();
  if (!data) {
    ElMessage.warning("画布为空，请先设计流程");
    return;
  }
  await refreshReferencedAccounts(data);
  const errors = validateWorkflow(data, props.dataModel, orgRefs.value);
  if (errors.length > 0) {
    showValidationList(`流程校验失败（${errors.length} 个问题）`, errors);
    return;
  }
  emit("save", data);
  hasUnsavedChanges.value = false;
};

// 导出JSON：弹出对话框，在 JSON 查看器中预览后下载/复制
const exportJson = async () => {
  const data = getJsonData();
  if (!data) {
    ElMessage.warning("画布为空，请先设计流程");
    return;
  }
  await refreshReferencedAccounts(data);
  jsonExportContent.value = JSON.stringify(data, null, 2);
  jsonExportErrors.value = validateWorkflow(data, props.dataModel, orgRefs.value);
  jsonExportVisible.value = true;
};

/**
 * 导入 JSON 的组织引用检查：工作流只存当前环境的业务键（角色/岗位/部门编码、人员账号）。
 *
 * 旧版框架包导出的 JSON 里是组织ID，命中不了业务键集合；这里在入库前拒绝，
 * 避免旧格式静默进入设计器后被再次保存，把不可解析的引用带到正式区。
 */
const checkImportedOrgRefs = (data: WorkflowDefinition): string[] => {
  const problems: string[] = [];
  const dims = [
    { prop: "roleCodes", label: "角色编码", valid: orgRefs.value.roleCodes, upper: false },
    { prop: "postCodes", label: "岗位编码", valid: orgRefs.value.postCodes, upper: false },
    { prop: "deptCodes", label: "部门编码", valid: orgRefs.value.deptCodes, upper: false },
    { prop: "accounts", label: "人员账号", valid: orgRefs.value.accounts, upper: true }
  ];
  const checkConfig = (config: Record<string, unknown> | null | undefined, label: string) => {
    if (!config) return;
    for (const dim of dims) {
      const validSet = dim.valid;
      const raw = config[dim.prop];
      if (!validSet || raw === undefined || raw === null) continue;
      const values = (Array.isArray(raw) ? raw : [raw]).map(v => String(v ?? "").trim());
      const invalid = values.filter(v => !v || !validSet.has(dim.upper ? v.toUpperCase() : v));
      if (invalid.length > 0) {
        problems.push(
          `${label}引用了当前环境不存在的${dim.label}(${invalid.map(v => v || "空值").join("、")})，` +
            `旧版组织ID格式的配置请重新选择后再保存`
        );
      }
    }
  };
  for (const node of data.nodes ?? []) {
    const props = (node.properties ?? {}) as Record<string, unknown>;
    if (node.type === "manual") {
      checkConfig(props.customAssignees as Record<string, unknown>, `人工节点[${node.name}]的自定义审批人`);
      checkConfig(props.prevAssigneeScope as Record<string, unknown>, `人工节点[${node.name}]的上一节点指定人员范围`);
    } else if (node.type === "cc") {
      checkConfig(props.customRecipients as Record<string, unknown>, `抄送节点[${node.name}]的抄送人`);
    }
  }
  return problems;
};

// 导入JSON：解析后先校验组织引用，引用不匹配当前环境时拒绝导入；其余问题提示但仍允许导入
const handleImportJson = async () => {
  try {
    const data = JSON.parse(importJsonText.value) as WorkflowDefinition;
    await refreshReferencedAccounts(data);
    const orgProblems = checkImportedOrgRefs(data);
    if (orgProblems.length > 0) {
      showValidationList(`导入失败：组织引用与当前环境不匹配（${orgProblems.length} 个问题）`, orgProblems);
      return;
    }
    const errors = validateWorkflow(data, props.dataModel, orgRefs.value);
    renderData(data);
    emit("update:modelValue", data);
    importJsonVisible.value = false;
    importJsonText.value = "";
    if (errors.length > 0) {
      showValidationList("导入成功，但流程校验存在问题", errors);
    } else {
      ElMessage.success("导入成功，流程校验通过");
    }
  } catch (e) {
    console.error("JSON解析失败:", e);
    ElMessage.error("JSON解析失败，请检查数据格式");
  }
};

// ==================== 右键菜单 ====================

/** 在指定位置弹出右键菜单 */
const showMenu = (clientX: number, clientY: number, targetId: string, items: WorkflowMenuItem[]) => {
  menuTargetId.value = targetId;
  menuItems.value = items;
  menuX.value = clientX;
  menuY.value = clientY;
  menuVisible.value = true;
};

/** 关闭右键菜单，并重置右键目标的 SHOW_MENU 元素状态 */
const closeMenu = () => {
  if (!menuVisible.value) return;
  menuVisible.value = false;
  if (menuTargetId.value && lf.value) {
    lf.value.graphModel.setElementStateById(menuTargetId.value, ElementState.DEFAULT);
  }
  menuTargetId.value = "";
};

/** 节点右键菜单：
 * - 多选（右键节点在多个选中节点之中）→ 删除选中（批量）
 * - 开始/结束节点 → 仅删除（允许在画布中删除，保存时校验缺失）
 * - 其他节点 → 编辑/复制/删除
 */
const showNodeContextMenu = (data: any, clientX: number, clientY: number) => {
  const nodeType = parseWorkflowNodeType(data.type) || data.properties?._nodeType;

  // 多选场景：右键的节点是多个选中节点之一 → 提供批量删除
  const selectedNodeIds = ((lf.value?.getSelectElements(false).nodes || []) as any[]).map(n => n.id);
  if (selectedNodeIds.length > 1 && selectedNodeIds.includes(data.id)) {
    showMenu(clientX, clientY, data.id, [
      {
        label: `删除选中（${selectedNodeIds.length}个）`,
        icon: "ep:delete",
        danger: true,
        onClick: () => {
          deleteSelected();
        }
      }
    ]);
    return;
  }

  // 开始/结束节点：仅提供删除
  if (UNIQUE_NODE_TYPES.includes(nodeType)) {
    showMenu(clientX, clientY, data.id, [
      {
        label: "删除节点",
        icon: "ep:delete",
        danger: true,
        onClick: () => {
          lf.value?.deleteNode(data.id);
          if (selectedNode.value?.id === data.id) {
            selectedNode.value = null;
          }
        }
      }
    ]);
    return;
  }

  showMenu(clientX, clientY, data.id, [
    {
      label: "编辑节点",
      icon: "ep:edit",
      onClick: () => {
        selectedNode.value = data;
        dialogNode.value = data;
      }
    },
    {
      label: "复制节点",
      icon: "ep:copy-document",
      onClick: () => {
        lf.value?.cloneNode(data.id);
      }
    },
    {
      label: "删除节点",
      icon: "ep:delete",
      danger: true,
      onClick: () => {
        lf.value?.deleteNode(data.id);
        if (selectedNode.value?.id === data.id) {
          selectedNode.value = null;
        }
      }
    }
  ]);
};

/** 连线右键菜单 */
const showEdgeContextMenu = (data: any, clientX: number, clientY: number) => {
  const isReject = data.properties?.isReject || false;
  const items: WorkflowMenuItem[] = [
    {
      label: "设置跳转条件",
      icon: "ep:connection",
      onClick: () => {
        openConditionDialog(data);
      }
    },
    {
      label: isReject ? "取消驳回线" : "设为驳回线",
      icon: isReject ? "ep:circle-close" : "ep:warning-filled",
      danger: !isReject,
      onClick: () => {
        toggleRejectEdge(data);
      }
    }
  ];
  items.push({
    label: "删除连线",
    icon: "ep:delete",
    danger: true,
    onClick: () => {
      lf.value?.deleteEdge(data.id);
    }
  });
  showMenu(clientX, clientY, data.id, items);
};

/** 右键命中检测：返回点击位置对应的节点数据（包围盒检测，遍历所有节点） */
const hitTestNode = (canvasX: number, canvasY: number): any | null => {
  const nodes = (lf.value?.graphModel.nodes || []) as any[];
  // 从后往前遍历（后渲染的在上层，优先命中）
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (Math.abs(canvasX - n.x) <= (n.width || 0) / 2 && Math.abs(canvasY - n.y) <= (n.height || 0) / 2) {
      return n.getData();
    }
  }
  return null;
};

/** 右键命中检测：返回点击位置对应的连线数据（点到折线段距离 < 阈值） */
const hitTestEdge = (canvasX: number, canvasY: number): any | null => {
  const edges = (lf.value?.graphModel.edges || []) as any[];
  const threshold = 12 / ((lf.value?.graphModel.transformModel as any)?.SCALE_X || 1);
  let closest: any = null;
  let minDist = threshold;
  for (const edge of edges) {
    const pts = edge.pointsList as Array<{ x: number; y: number }> | undefined;
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(canvasX, canvasY, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      if (d < minDist) {
        minDist = d;
        closest = edge;
      }
    }
  }
  return closest ? closest.getData() : null;
};

/** 点到线段的最短距离 */
const distToSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number): number => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};

/**
 * 原生 contextmenu 监听（注册在画布容器上）。
 * 不依赖 LogicFlow 内部的 Preact 事件代理——多选状态下 LogicFlow 的 node:contextmenu
 * 事件可能不触发（真实鼠标复现），原生监听则始终可靠。
 */
const handleContainerContextMenu = (ev: MouseEvent) => {
  // 禁止浏览器默认右键菜单（包括空白区域）
  ev.preventDefault();
  if (props.readonly || !lf.value) return;

  const position = lf.value.graphModel.getPointByClient({ x: ev.clientX, y: ev.clientY });
  const { x, y } = position.canvasOverlayPosition;

  // 优先命中节点（节点在连线上方）
  const nodeData = hitTestNode(x, y);
  if (nodeData) {
    const model = lf.value.graphModel.getNodeModelById(nodeData.id) as any;
    // 与 LogicFlow 内部行为保持一致：右键未选中节点时选中它（不影响已有多选）
    if (model && !model.isSelected) {
      lf.value.graphModel.selectNodeById(nodeData.id);
    }
    showNodeContextMenu(nodeData, ev.clientX, ev.clientY);
    return;
  }

  // 其次命中连线
  const edgeData = hitTestEdge(x, y);
  if (edgeData) {
    const model = lf.value.graphModel.getEdgeModelById(edgeData.id) as any;
    if (model && !model.isSelected) {
      lf.value.graphModel.selectElementById(edgeData.id);
    }
    showEdgeContextMenu(edgeData, ev.clientX, ev.clientY);
    return;
  }

  // 空白区域右键：关闭菜单
  closeMenu();
};

/** 点击菜单外部区域时关闭菜单 */
const handleDocumentPointerDown = (event: PointerEvent) => {
  if (!menuVisible.value) return;
  const target = event.target as HTMLElement;
  if (target.closest(".wf-context-menu")) return;
  closeMenu();
};

/** Esc 关闭菜单 */
const handleDocumentKeydown = (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    closeMenu();
  }
};

// ==================== 跳转条件 ====================

/** 打开跳转条件对话框 */
const openConditionDialog = (edgeData: any) => {
  conditionEdgeId.value = edgeData.id;
  conditionLabel.value = edgeData.text?.value || edgeData.properties?.label || "";
  conditionExpression.value = edgeData.properties?.conditionExpression || "";
  conditionVisible.value = true;
};

/** 保存跳转条件：标签显示在连线上，表达式存入连线属性 */
const handleConditionConfirm = ({ label, expression }: { label: string; expression: string }) => {
  if (!lf.value || !conditionEdgeId.value) return;
  lf.value.updateText(conditionEdgeId.value, label);
  lf.value.setProperties(conditionEdgeId.value, {
    conditionExpression: expression,
    label
  });
  conditionVisible.value = false;
};

// ==================== 驳回线 ====================

/** 切换驳回线状态 */
const toggleRejectEdge = (edgeData: any) => {
  if (!lf.value) return;
  const currentIsReject = edgeData.properties?.isReject || false;
  const newIsReject = !currentIsReject;
  // 设为驳回线时校验：仅允许人工审批节点之间，开始节点连出的线、连接到作废节点/结束节点的线不能作为驳回线
  if (newIsReject) {
    const sourceNode = lf.value.graphModel.getNodeModelById(edgeData.sourceNodeId) as any;
    if (sourceNode?.type === "workflow-start") {
      ElMessage.warning("开始节点连出的连线不能设置为驳回线");
      return;
    }
    if (sourceNode?.type !== "workflow-manual") {
      ElMessage.warning("驳回线只能从人工审批节点连出");
      return;
    }
    const targetNode = lf.value.graphModel.getNodeModelById(edgeData.targetNodeId) as any;
    const targetType = targetNode?.type;
    if (targetType === "workflow-void" || targetType === "workflow-end") {
      ElMessage.warning(
        targetType === "workflow-void" ? "连接到作废节点的连线不能设置为驳回线" : "连接到归档节点的连线不能设置为驳回线"
      );
      return;
    }
    if (targetType !== "workflow-manual") {
      ElMessage.warning("驳回线只能连接到人工审批节点");
      return;
    }
  }
  lf.value.setProperties(edgeData.id, {
    isReject: newIsReject,
    // 取消驳回线时清空驳回条件
    rejectCondition: newIsReject ? edgeData.properties?.rejectCondition || "" : ""
  });
  // 更新连线样式（红色/默认）
  updateEdgeStyle(edgeData.id, newIsReject);
  // 通知当前打开的节点面板刷新「指定节点」策略的驳回目标提示
  document.dispatchEvent(new CustomEvent("wf:reject-edge-change", { detail: { edgeId: edgeData.id } }));
};

/** 更新连线样式（驳回线为红色；取消驳回时移除自定义覆盖，恢复主题默认颜色） */
const updateEdgeStyle = (edgeId: string, isReject: boolean) => {
  if (!lf.value) return;
  const edgeModel = lf.value.graphModel.getEdgeModelById(edgeId) as any;
  if (!edgeModel) return;
  if (isReject) {
    edgeModel.style = {
      ...edgeModel.style,
      stroke: "#F56C6C",
      strokeWidth: 2
    };
  } else {
    // 剔除驳回线的红色覆盖，让连线回退到主题默认颜色（而不是硬编码某个灰色）
    const { stroke, strokeWidth, ...restStyle } = edgeModel.style || {};
    edgeModel.style = restStyle;
  }
};

// ==================== 画布视图控制（拖动/触摸/滚轮/框选由画布内核实现） ====================

/** 恢复默认视角：缩放回 100% 并平移回初始对齐位置 */
const handleResetView = () => {
  canvasRef.value?.resetView();
};

// 属性抽屉打开时退出拖动模式（浮动工具条随 dialogVisible 同步隐藏）
watch(dialogVisible, visible => {
  if (visible) resetDragMode();
});

// 监听 modelValue 变化（渲染由画布内核自动完成，此处只重置未保存状态）
watch(
  () => props.modelValue,
  newValue => {
    if (lf.value && newValue) {
      // 外部数据加载，重置未保存状态
      hasUnsavedChanges.value = false;
    }
  },
  { deep: true }
);

// 动态切换网格可见性：只读模式隐藏网格，编辑模式显示网格
watch(
  () => props.readonly,
  isReadonly => {
    if (lf.value) {
      lf.value.graphModel.updateGridOptions({ visible: !isReadonly });
    }
    // 切到编辑态时退出拖动模式（浮动工具条随 readonly 隐藏）
    resetDragMode();
  }
);

// ========== 未保存变更检测与守卫 ==========

// 是否有未保存的更改（初始为 false，内容发生变更后为 true，保存成功后重置为 false）
const hasUnsavedChanges = ref(false);

/** 标记内容为已修改（仅在非只读模式下生效） */
const markDirty = () => {
  if (!props.readonly) {
    hasUnsavedChanges.value = true;
  }
};

/** 检查是否有未保存的更改 */
const checkUnsavedChanges = (): boolean => {
  return !props.readonly && hasUnsavedChanges.value;
};

/** 页签关闭守卫：未保存时弹出确认框，用户取消则阻止页签关闭 */
const tabCloseGuard = async (): Promise<boolean> => {
  if (checkUnsavedChanges()) {
    return window.confirm("当前流程有未保存的内容，确定要关闭吗？");
  }
  return true;
};

/** 浏览器页面关闭/刷新前提醒：存在未保存内容时弹出浏览器确认弹窗 */
const handleBeforeUnload = (e: BeforeUnloadEvent) => {
  if (checkUnsavedChanges()) {
    e.preventDefault();
    e.returnValue = "";
  }
};

// 路由/页签守卫（仅在完整应用环境下注册）
let route: RouteLocationNormalizedLoadedGeneric | null = null;
let tabsStore: ReturnType<typeof useTabsStore> | null = null;
if (window.useRouter) {
  route = useRoute();
  tabsStore = useTabsStore();

  // SPA 路由跳转拦截：未保存时弹出确认框
  onBeforeRouteLeave(() => {
    if (checkUnsavedChanges()) {
      const confirmed = window.confirm("当前流程有未保存的内容，确定要离开吗？");
      if (!confirmed) return false;
    }
    return true;
  });
}

// 暴露方法
defineExpose({
  getJsonData,
  renderData,
  hasUnsavedChanges,
  zoomIn,
  zoomOut,
  fitView
});

// 初始化（LogicFlow 实例化、初始渲染、状态着色与滚动条由画布内核在自身挂载时完成）
onMounted(async () => {
  await nextTick();

  // 字段权限规则中角色条件的角色候选（加载失败不阻断设计，校验时跳过角色有效性）
  // 只读查看且非配置预览时不会打开属性抽屉，跳过这次请求
  if (!props.readonly || props.configPreview) void loadRoleOptions();

  if (lf.value) {
    lf.value.on("node:add", refreshUniqueNodeFlags);
    lf.value.on("node:delete", refreshUniqueNodeFlags);
    lf.value.on("edge:exchange-node", handleEdgeExchangeNode);
    // 图重建后刷新开始/结束节点标记与驳回线样式（状态着色与自动适应由画布内核负责）
    lf.value.on("graph:rendered", () => {
      refreshUniqueNodeFlags();
      applyRejectEdgeStyles();
    });
  }

  // 父组件未传递流程内容时，默认渲染“开始 → 人工 → 结束”最小流程骨架
  if (!props.modelValue) {
    renderData(createDefaultWorkflow());
  }

  // 监听节点 hover 显示 tooltip
  if (lf.value) {
    lf.value.on("node:mouseenter", ({ data, e }: any) => {
      if (!props.flowStatus) return;
      const status = data.properties?._status;
      //流程已结束时未经过节点不再弹提示（shouldShowNodeTooltip 内置终态判定）
      if (shouldShowNodeTooltip(status, props.flowStatus?.state)) {
        // 取消可能存在的隐藏定时器
        if (tooltipHideTimer) {
          clearTimeout(tooltipHideTimer);
          tooltipHideTimer = null;
        }
        tooltipVisible.value = true;
        tooltipX.value = e.clientX;
        tooltipY.value = e.clientY;
        tooltipNodeName.value = data.text?.value || "";
        tooltipStatusInfo.value = status;
      }
    });

    lf.value.on("node:mouseleave", ({ e }: any) => {
      // 检查鼠标是否移到了 tooltip 元素上
      const related = e?.relatedTarget as HTMLElement | null;
      const tooltipEl = related?.closest?.(".node-tooltip");
      if (tooltipEl) return; // 鼠标移到了 tooltip 上，不隐藏
      // 延迟隐藏，给用户时间移到 tooltip 上
      tooltipHideTimer = setTimeout(() => {
        tooltipVisible.value = false;
        tooltipHideTimer = null;
      }, 300);
    });

    // 右键菜单：使用原生 contextmenu 监听（不依赖 LogicFlow 事件代理，多选时同样可靠）
    if (!props.readonly) {
      lf.value.on("blank:click", closeMenu);
    }
  }

  // 菜单外部点击时关闭右键菜单
  document.addEventListener("pointerdown", handleDocumentPointerDown, true);
  document.addEventListener("keydown", handleDocumentKeydown);

  // 未保存变更检测：监听画布操作事件，标记为已修改
  if (lf.value) {
    const changeEvents = [
      "node:add",
      "node:delete",
      "edge:add",
      "edge:delete",
      "node:drop",
      "edge:adjustpoint",
      "node:text:update",
      "edge:text:update"
    ];
    changeEvents.forEach(event => lf.value!.on(event, markDirty));
  }

  // 浏览器关闭/刷新拦截
  window.addEventListener("beforeunload", handleBeforeUnload);
  // 注册页签关闭守卫
  if (tabsStore && route) tabsStore.addBeforeCloseGuard(route.fullPath, tabCloseGuard);
});

/** 为所有驳回线应用红色样式（渲染后/导入后调用） */
const applyRejectEdgeStyles = () => {
  if (!lf.value) return;
  const edges = lf.value.graphModel.edges as any[];
  edges.forEach(edge => {
    if (edge.properties?.isReject) {
      edge.style = {
        ...edge.style,
        stroke: "#F56C6C",
        strokeWidth: 2
      };
    }
  });
};

/**
 * 拖拽连线端点换目标节点时，LogicFlow 内部会删除旧边并创建新边，
 * 新边不携带旧边的 properties（isReject / rejectCondition 等），
 * 导致驳回线变黑。监听此事件将旧边的驳回属性复制到新边并恢复样式。
 */
const handleEdgeExchangeNode = ({ data }: any) => {
  if (!lf.value || !data) return;
  const oldEdgeData = data.oldEdge;
  const newEdgeData = data.newEdge;
  if (!oldEdgeData || !newEdgeData) return;

  const oldProps = oldEdgeData.properties || {};
  if (!oldProps.isReject) return;

  const newEdgeModel = lf.value.graphModel.getEdgeModelById(newEdgeData.id) as any;
  if (!newEdgeModel) return;

  // 将旧边的驳回属性复制到新边
  lf.value.setProperties(newEdgeData.id, {
    ...(newEdgeModel.properties || {}),
    isReject: oldProps.isReject,
    rejectCondition: oldProps.rejectCondition || ""
  });

  // 恢复红色样式
  newEdgeModel.style = {
    ...newEdgeModel.style,
    stroke: "#F56C6C",
    strokeWidth: 2
  };
};

/** 撤销并重新应用驳回线样式 */
const handleUndo = () => {
  canvasRef.value?.undo();
  // 撤销后重新应用驳回线红色样式（历史栈不存储运行时 style）
  setTimeout(applyRejectEdgeStyles, 0);
};

/** 重做并重新应用驳回线样式 */
const handleRedo = () => {
  canvasRef.value?.redo();
  setTimeout(applyRejectEdgeStyles, 0);
};

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown, true);
  document.removeEventListener("keydown", handleDocumentKeydown);
  containerRef.value?.removeEventListener("wheel", closeMenu);
  containerRef.value?.removeEventListener("contextmenu", handleContainerContextMenu);

  // 清理未保存变更守卫
  window.removeEventListener("beforeunload", handleBeforeUnload);
  if (tabsStore && route) tabsStore.removeBeforeCloseGuard(route.fullPath);
});
</script>

<style scoped lang="scss">
.workflow-editor {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 500px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  box-sizing: border-box;

  &.readonly {
    .canvas-container {
      cursor: default;
    }
  }
}

.editor-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 12px;
  background: #fff;
  border-bottom: 1px solid #dcdfe6;
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);

  .toolbar-left {
    .editor-title {
      font-size: 15px;
      font-weight: 600;
      color: #303133;
    }
  }

  .toolbar-right {
    display: flex;
    gap: 4px;
    align-items: center;

    .toolbar-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      color: #606266;
      cursor: pointer;
      border-radius: 5px;
      transition:
        color 0.2s,
        background-color 0.2s;

      &:hover {
        color: var(--el-color-primary);
        background-color: var(--el-color-primary-light-9);
      }

      &.danger {
        color: var(--el-color-danger);

        &:hover {
          background-color: var(--el-color-danger-light-9);
        }
      }

      &.disabled {
        color: #c0c4cc;
        cursor: not-allowed;
        pointer-events: none;
      }
    }
  }
}

// 编辑态鼠标悬停节点时显示四向移动光标，提示节点可拖拽（命中层是穿透后的透明 rect）；
// 锚点显示十字光标，提示可拖拽连线
.workflow-editor:not(.readonly) {
  :deep(.lf-node-content) {
    cursor: move;
  }

  :deep(.lf-node-anchor) {
    cursor: crosshair;
  }
}

.editor-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.node-palette {
  width: 120px;
  padding: 12px;
  overflow-y: auto;
  background: #ffffff;
  border-right: 1px solid #e4e7ed;

  .palette-title {
    margin-bottom: 12px;
    font-size: 13px;
    font-weight: 500;
    color: #606266;
  }

  .palette-item {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 8px 10px;
    margin-bottom: 8px;
    cursor: move;
    background: #fff;
    border: 1px solid #e4e7ed;
    border-radius: 6px;
    transition: all 0.2s;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary);
      box-shadow: 0 2px 8px var(--el-color-primary-light-7);
      .item-label {
        color: var(--el-color-primary);
      }
    }

    .item-label {
      font-size: 12px;
      color: #303133;
    }

    &.disabled {
      color: #c0c4cc;
      cursor: not-allowed;
      background: #f5f7fa;
      border-style: dashed;

      .item-label {
        color: #c0c4cc;
      }

      &:hover {
        color: #c0c4cc;
        border-color: #c0c4cc;
        box-shadow: none;
      }
    }
  }
}

// 只读态浮动快捷工具条（插槽内容，随 PC 外壳；画布容器样式在内核组件内）
.canvas-toolbar {
  position: absolute;
  // 竖排：贴画布左沿、紧接状态图例下沿；top/left/宽度由模板按画布浮层常量绑定，
  // 保证与图例同一厚度（40px = 按钮 32 + 内边距 3×2 + 边框 1×2）
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-sizing: border-box;
  width: var(--wf-overlay-size, 40px);
  padding: 3px;
  background: rgb(255 255 255 / 92%);
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);

  .toolbar-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    color: #606266;
    cursor: pointer;
    border-radius: 6px;
    transition:
      color 0.2s,
      background 0.2s;

    &:hover {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }

    &.active {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-8);
    }
  }

  // 触摸设备（移动端）放大按钮便于点按，工具条随之加宽
  @media (pointer: coarse) {
    width: calc(var(--wf-overlay-size, 40px) + 6px);

    .toolbar-btn {
      width: 38px;
      height: 38px;
    }
  }
}

.property-panel {
  // 已废弃：右侧属性面板已替换为居中对话框
  display: none;
}
</style>

<!-- 非 scoped 样式：画布内核的 LogicFlow 覆盖样式随内核组件加载，此处仅保留抽屉样式 -->
<style lang="scss">
/* 节点属性配置抽屉（el-drawer teleport 到 body，必须放在非 scoped 样式中） */
.node-property-drawer {
  .el-drawer__body {
    padding: 0;
    overflow-y: auto;
  }

  .dialog-body {
    padding: 4px 0;

    .common-panel {
      padding: 16px;
    }

    .el-form-item {
      margin-bottom: 16px;
      padding: 0 16px;
    }

    .el-form-item__label {
      font-weight: 500;
      color: #606266;
    }

    .el-select {
      width: 100%;
    }

    .el-radio-group {
      flex-wrap: wrap;
      gap: 4px;
    }
  }
}

/* 连线「锁定走线」按钮的说明型 tooltip：限宽换行，避免长文案被拉成一条 */
.wf-edge-tooltip {
  max-width: 220px;
  line-height: 1.5;
  white-space: normal;
}
</style>
