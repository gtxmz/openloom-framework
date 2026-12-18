import type LogicFlow from "@logicflow/core";
import { DEFAULT_PRIMARY } from "@/config";
import type { NodeMeta, NodeType, WorkflowDefinition, WorkflowNode, WorkflowEdge } from "./types";

/**
 * 生成短 ID（用于节点和连线）
 * 格式：8位随机字母数字，同一流程中碰撞概率极低（32^8 ≈ 1.1万亿种组合）
 * @param existingIds 可选，已存在的 ID 集合，用于碰撞检测，碰撞时自动重新生成
 */
const generateShortId = (existingIds?: Set<string>): string => {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789"; // 去除易混淆字符(0/O/1/l)
  let id = "";
  let attempts = 0;
  do {
    id = "";
    for (let i = 0; i < 8; i++) {
      id += chars[Math.floor(Math.random() * chars.length)];
    }
    attempts++;
  } while (existingIds?.has(id) && attempts < 10);
  return id;
};

/**
 * LogicFlow 构造器配置（gridType 缺省线状网格；数据流设计器传 dot 使用点状网格）
 *
 * @param snapGrid 开启后节点拖拽过程中坐标实时吸附到 gridSize 网格点（数据流用；工作流不传保持原行为）
 * @param allowResize 是否允许拖拽缩放节点（缺省 true 保持数据流行为；流程设计器传 false 固定节点尺寸）
 */
export const getLogicFlowConfig = (
  container: HTMLElement,
  gridType: "mesh" | "dot" = "mesh",
  gridSize = 20,
  snapGrid = false,
  allowResize = true
): LogicFlow.Options & { idGenerator: () => string; snapGrid?: boolean } => ({
  container,
  // 网格配置
  grid: {
    size: gridSize,
    type: gridType,
    config: {
      color: "#c8c8c8",
      thickness: 1
    }
  },
  // 拖拽网格对齐：LogicFlow 在 onDragging 中按 gridSize 实时取整节点坐标
  snapGrid,
  // 边类型：智能折线（扩展 polyline，自动拉直近似对齐的路径，减少不必要的 L 形弯折）
  edgeType: "smart-polyline",
  // 开启对齐线
  snapline: true,
  // 开启节点轮廓线（hover/选中时显示）
  outline: true,
  // 历史记录
  history: true,
  // 键盘快捷键
  keyboard: {
    enabled: true
  },
  // 多选按键：按住 Ctrl 点击节点可累加选中（再次 Ctrl 点击取消选中），配合 Del 键批量删除
  multipleSelectKey: "ctrl",
  // 允许节点缩放（选中/悬停时显示调整拖拽柄）；流程设计器传 false 固定节点尺寸
  allowResize,
  // 禁止左键拖拽空白区域移动画布（左键拖拽改为框选）；中键拖拽移动画布在 index.vue 中自定义实现
  stopMoveGraph: true,
  // 禁止 LogicFlow 内置滚轮平移（无边界限制会无限滚动），滚轮滚动由 index.vue 自定义实现（带边界钳制）
  stopScrollGraph: true,
  // 禁止滚轮缩放，缩放仅通过工具栏按钮操作
  stopZoomGraph: true,
  // 允许调整边的起点和终点（选中连线后两端显示可拖拽的调整点）
  adjustEdgeStartAndEnd: true,
  // 允许拖动连线文本（跳转条件标签）调整其在线上的显示位置
  edgeTextDraggable: true,
  // 禁止双击节点弹出文本编辑框（节点名称在属性对话框中编辑）
  nodeTextEdit: false,
  // 自定义 ID 生成器：8位短ID代替UUID
  idGenerator: (() => generateShortId()) as any,
  // 主题配置 - 节点 hover/选中时使用主题色
  style: {
    outline: {
      stroke: "none",
      hover: {
        stroke: DEFAULT_PRIMARY,
        strokeWidth: 2,
        strokeDasharray: "4 2"
      }
    },
    edgeOutline: {
      stroke: "none",
      hover: {
        stroke: DEFAULT_PRIMARY,
        strokeWidth: 2
      }
    },
    // 锚点（连线端点）样式：使用主题色、增大半径便于拖拽连线
    anchor: {
      r: 5,
      stroke: DEFAULT_PRIMARY,
      strokeWidth: 2,
      fill: "#fff",
      hover: {
        r: 10,
        fill: DEFAULT_PRIMARY,
        fillOpacity: 0.15,
        stroke: "transparent"
      }
    },
    // 连线文本（跳转条件标签）样式：白底圆角卡片，保证在多连线场景下清晰可读
    edgeText: {
      textWidth: 100,
      fontSize: 12,
      fill: "#606266",
      background: {
        fill: "#fff",
        stroke: "#c8ccd4",
        radius: 4
      }
    },
    // 连线端点调整点样式（选中连线后显示在两端）
    edgeAdjust: {
      r: 6,
      fill: "#fff",
      stroke: DEFAULT_PRIMARY,
      strokeWidth: 2
    },
    // 节点缩放拖拽柄样式（选中节点后四角显示）
    // 命中区域 = 宽 + 5；尺寸在保证可抓取的前提下尽量小，避免视觉干扰
    resizeControl: {
      width: 8,
      height: 8,
      fill: "#fff",
      stroke: DEFAULT_PRIMARY,
      strokeWidth: 1
    }
  }
  // 连线规则在自定义节点模型（registerNodes.ts）中通过
  // isAllowConnectedAsSource / isAllowConnectedAsTarget 实现。
  // 注意：LogicFlow 2.x 中 edgeGenerator 返回 false 并不能阻止连线，
  // 返回 true 则会被当作边类型导致创建报错，故不在此配置。
});

/** 节点元数据配置（用于拖拽面板）；color 取画布中该节点默认态的主体色，与节点组件样式保持一致 */
export const NODE_META_LIST: NodeMeta[] = [
  {
    type: "start",
    label: "开始节点",
    icon: "ep:video-play",
    color: "#67c23a",
    description: "流程的唯一入口",
    width: 70,
    height: 70
  },
  {
    type: "end",
    label: "归档节点",
    icon: "ep:folder-checked",
    color: "#909399",
    description: "流程归档终止节点",
    width: 70,
    height: 70
  },
  {
    type: "void",
    label: "作废节点",
    icon: "ep:remove-filled",
    color: "#f56c6c",
    description: "流程作废终止（非正常结束）",
    width: 70,
    height: 70
  },
  {
    type: "manual",
    label: "人工节点",
    icon: "ep:stamp",
    color: "#409eff",
    description: "需要人工审批处理",
    width: 98,
    height: 70
  },
  {
    type: "condition",
    label: "条件路由",
    icon: "carbon:fork-node",
    color: "#e6a23c",
    description: "根据条件选择分支",
    width: 70,
    height: 70
  },
  {
    type: "parallel",
    label: "并行路由",
    icon: "carbon:direction-fork",
    color: "#409eff",
    description: "所有分支同时执行",
    width: 70,
    height: 70
  },
  {
    type: "merge",
    label: "聚合路由",
    icon: "mdi:set-merge",
    color: "#909399",
    description: "等待分支汇聚",
    width: 70,
    height: 70
  },
  {
    type: "cc",
    label: "抄送节点",
    icon: "ep:bell",
    color: "#909399",
    description: "通知相关人员",
    width: 98,
    height: 70
  },
  {
    type: "subprocess",
    label: "子流程",
    icon: "ep:files",
    color: "#67c23a",
    description: "嵌套调用子流程",
    width: 98,
    height: 70
  },
  {
    type: "task",
    label: "任务节点",
    icon: "ep:cpu",
    color: "#7c5ce0",
    description: "执行业务脚本",
    width: 98,
    height: 70
  },
  {
    type: "waitEvent",
    label: "等待事件",
    icon: "ep:timer",
    color: "#08979c",
    description: "等待指定事件触发后继续",
    width: 98,
    height: 70
  },
  {
    type: "annotation",
    label: "备注",
    icon: "ep:edit",
    color: "#606266",
    description: "流程备注说明",
    width: 140,
    height: 84
  }
];

/** 根据节点类型获取元数据 */
export const getNodeMeta = (type: NodeType): NodeMeta | undefined => {
  return NODE_META_LIST.find(meta => meta.type === type);
};

/**
 * 非矩形节点的图形几何（用于把连线锚点钉在图形的视觉外沿上）。
 *
 * <p>圆形/菱形节点的视觉图形由节点组件内部的固定像素尺寸绘制（不随模型宽高缩放），
 * 与节点包围盒并不重合：菱形旋转 45° 后四个顶点比包围盒边界更靠内，圆形四周留有空白。
 * 若锚点仍按包围盒边界计算，连线端点会落在图形外面，箭头与图形之间露出空隙；
 * 落在图形内部时则会被图形遮住箭头。此处按图形真实外沿给出半径，锚点与连线端点才能贴住图形。</p>
 */
export interface NodeGraphGeometry {
  /** 图形外沿半径：圆形为半径，菱形为半对角线（含描边后的视觉尺寸） */
  radius: number;
  /** 图形是否在节点内垂直居中；false 表示贴在节点顶部（底部留给操作人标签等附加信息） */
  centered: boolean;
  /** 非居中时图形距节点顶部的内边距 */
  topInset?: number;
}

export const NODE_GRAPH_GEOMETRY: Partial<Record<NodeType, NodeGraphGeometry>> = {
  // 圆直径与包围盒一致（5 格），图形在节点内居中；操作人标签溢出到节点下方，不占包围盒
  start: { radius: 35, centered: true },
  // 圆外径含 3px 双线描边，与包围盒一致（5 格）
  end: { radius: 35, centered: true },
  void: { radius: 35, centered: true },
  // 菱形旋转 45° 后外接正方形与包围盒一致（5 格），半对角线即半径
  condition: { radius: 35, centered: true },
  parallel: { radius: 35, centered: true },
  merge: { radius: 35, centered: true }
};

/**
 * 计算图形中心在画布中的纵坐标（圆形/菱形锚点与端点判定共用）
 *
 * @param geometry 图形几何
 * @param y 节点中心纵坐标
 * @param height 节点高度
 * @returns 图形中心的纵坐标
 */
export const getGraphCenterY = (geometry: NodeGraphGeometry, y: number, height: number): number =>
  geometry.centered ? y : y - height / 2 + (geometry.topInset ?? 0) + geometry.radius;

/** 节点默认属性 */
export const getNodeDefaultProperties = (type: NodeType): Record<string, any> => {
  switch (type) {
    case "start":
      return { initiatorScope: [], formFields: [], deletePolicy: "draftOnly", deleteDataOnCancel: true };
    case "end":
      return {};
    case "void":
      return { reason: "" };
    case "manual":
      return {
        assigneeType: "level",
        allowMultiple: false,
        assignees: [],
        customAssignees: { roleCodes: [], postCodes: [], deptCodes: [], accounts: [] },
        prevAssigneeScope: { roleCodes: [], postCodes: [], deptCodes: [] },
        prevScopeTip: false,
        levelAscend: false,
        levelAscendThreshold: 1,
        emptyAssigneeAction: "error",
        approvalMode: "and",
        completionCondition: { type: "percent", value: 100 },
        rejectStrategies: ["prev"],
        permissions: ["reject", "transfer", "cc", "save"],
        formFields: []
      };
    case "condition":
      return { conditions: [], defaultEdgeId: "" };
    case "parallel":
      return { description: "" };
    case "merge":
      return { strategy: "all", edgeFilter: "all" };
    case "cc":
      return {
        customRecipients: { roleCodes: [], postCodes: [], deptCodes: [], accounts: [] },
        notifyMethod: ["site"]
      };
    case "subprocess":
      return {
        definitionId: "",
        mode: "sync",
        initiatorType: "parentInitiator",
        initiatorAccount: "",
        inputMapping: {},
        outputMapping: {}
      };
    case "task":
      return { scriptIds: [] };
    case "waitEvent":
      return { eventName: "" };
    case "annotation":
      // 备注内容存 properties.content，由属性面板富文本编辑；边框与标签位置属性已移除
      return {};
    default:
      return {};
  }
};

/**
 * 创建默认工作流定义（开始 → 人工 → 结束）。
 * 当父组件未传递流程内容（modelValue 为空）时，画布默认渲染该流程，
 * 避免用户面对空白画布，提供一个可直接编辑的最小可用流程骨架。
 */
export const createDefaultWorkflow = (): WorkflowDefinition => {
  const usedIds = new Set<string>();
  const startId = generateShortId(usedIds);
  usedIds.add(startId);
  const manualId = generateShortId(usedIds);
  usedIds.add(manualId);
  const endId = generateShortId(usedIds);
  usedIds.add(endId);

  const nodes: WorkflowNode[] = [
    { id: startId, type: "start", name: "开始", x: 252, y: 280, properties: getNodeDefaultProperties("start") },
    { id: manualId, type: "manual", name: "人工节点", x: 448, y: 280, properties: getNodeDefaultProperties("manual") },
    { id: endId, type: "end", name: "归档", x: 644, y: 280, properties: getNodeDefaultProperties("end") }
  ];

  const edges: WorkflowEdge[] = [
    { id: generateShortId(usedIds), sourceNodeId: startId, targetNodeId: manualId },
    { id: generateShortId(usedIds), sourceNodeId: manualId, targetNodeId: endId }
  ];

  return { id: "", name: "", version: 1, nodes, edges };
};
