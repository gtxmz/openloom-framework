import { ref, shallowRef, onBeforeUnmount, type Ref, type Component } from "vue";
import LogicFlow from "@logicflow/core";
import "@logicflow/core/dist/index.css";
import { getTeleport } from "@logicflow/vue-node-registry";
import { getLogicFlowConfig, getNodeDefaultProperties, NODE_GRAPH_GEOMETRY, getGraphCenterY } from "../config";
import { registerWorkflowNodes, parseWorkflowNodeType, getWorkflowNodeType } from "../plugins/registerNodes";
import { registerSmartEdge } from "../plugins/registerSmartEdge";
import type { WorkflowDefinition, WorkflowNode, WorkflowEdge, NodeType } from "../types";
import { snapCoord } from "./gridSnap";

export { snapCoord };

// 激活 Teleport 模式（必须在创建 LogicFlow 实例前调用）
const TeleportComponent = getTeleport();

/**
 * 边增删后重算两端的扇出分布。
 *
 * 同锚点兄弟边数量变化会改变每条边的端点偏移，必须让整组边一起重排；
 * 只重算新增/删除的那一条会留下重叠或错位。
 *
 * @param instance LogicFlow 实例
 * @param nodeIds  受影响的节点 id（重复与空值自动跳过）
 */
const resyncSideEdges = (instance: any, ...nodeIds: (string | undefined)[]) => {
  const graphModel = instance?.graphModel;
  if (!graphModel) return;
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    if (!nodeId || seen.has(nodeId)) continue;
    seen.add(nodeId);
    for (const edge of graphModel.getNodeEdges?.(nodeId) || []) {
      edge?.resyncFromAnchors?.();
    }
  }
};

/** 消息提示回调：由宿主注入（PC 端用 Element Plus，移动端可用 Vant 或静默），内核层不依赖具体 UI 库 */
export type WorkflowNotifyType = "warning" | "success" | "error" | "info";

/**
 * 画布节点类型适配：非工作流场景（如数据处理流）复用本画布内核时注入。
 * 缺省为标准工作流口径，工作流侧行为与改造前完全一致。
 */
export interface WorkflowNodeAdapter {
  /** 注册 LogicFlow 节点与边（options 由画布内核传入，自定义适配器可忽略） */
  register(lf: LogicFlow, options?: { allowResize?: boolean }): void;
  /** 业务节点 type → LogicFlow 节点 type */
  toLfType(type: string): string;
  /** LogicFlow 节点 → 业务节点 type（读 properties._nodeType 兜底） */
  fromLfNode(node: any): string;
  /** 新建节点的默认属性 */
  defaultProperties(type: string): Record<string, any>;
  /** 新建节点的默认名称 */
  defaultName(type: string): string;
  /** 该业务节点类型是否允许存档尺寸覆盖元数据尺寸（缺省 false：尺寸固定取元数据） */
  keepsNodeSize?(type: string): boolean;
  /** 业务边 → LogicFlow 边数据 */
  toLfEdge(edge: any): Record<string, any>;
  /** LogicFlow 边 → 业务边数据 */
  fromLfEdge(edge: any): any;
}

/** 坐标取整：动态锚点/路由计算会产生浮点坐标，整数精度（1px）对流程图足够，避免 JSON 中出现长小数 */
const roundPoint = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });



/** 标准工作流适配器（缺省注入） */
const DEFAULT_NODE_ADAPTER: WorkflowNodeAdapter = {
  register: lf => {
    registerWorkflowNodes(lf);
    registerSmartEdge(lf);
  },
  toLfType: type => getWorkflowNodeType(type as NodeType),
  fromLfNode: node => parseWorkflowNodeType(node?.type) || node?.properties?._nodeType || "manual",
  defaultProperties: type => getNodeDefaultProperties(type as NodeType),
  defaultName: type => getDefaultNodeName(type as NodeType),
  keepsNodeSize: type => type === "annotation",
  toLfEdge: (edge: WorkflowEdge) => {
    const edgeData: Record<string, any> = {
      id: edge.id,
      type: "smart-polyline",
      sourceNodeId: edge.sourceNodeId,
      targetNodeId: edge.targetNodeId,
      text: edge.label || "",
      properties: {
        label: edge.label,
        isReject: edge.isReject,
        rejectCondition: edge.rejectCondition,
        manualRoute: edge.manualRoute === true
      }
    };
    // 只透传锚点 id：路径一律由边模型按锚点重新生成。
    // 存档里的 startPoint/endPoint/pointsList 是上一次的渲染结果，复用它会把旧算法
    // 留下的小环/小台阶带回来；锁定走线是唯一例外，其中间折点由 manualRoute 单独保序。
    if (edge.sourceAnchorId) edgeData.sourceAnchorId = edge.sourceAnchorId;
    if (edge.targetAnchorId) edgeData.targetAnchorId = edge.targetAnchorId;
    if (edge.manualRoute === true && Array.isArray(edge.pointsList)) {
      edgeData.pointsList = edge.pointsList;
    }
    return edgeData;
  },
  fromLfEdge: (edge: any): WorkflowEdge => ({
    id: edge.id,
    sourceNodeId: edge.sourceNodeId,
    targetNodeId: edge.targetNodeId,
    // 锚点 ID 是导入时唯一的定位依据；起止坐标与折线路径是当前渲染结果的快照，
    // 导入时只在 manualRoute（锁定走线）为 true 时才采信中间折点。
    sourceAnchorId: edge.sourceAnchorId,
    targetAnchorId: edge.targetAnchorId,
    startPoint: edge.startPoint ? roundPoint(edge.startPoint) : undefined,
    endPoint: edge.endPoint ? roundPoint(edge.endPoint) : undefined,
    pointsList: edge.pointsList?.map(roundPoint),
    manualRoute: edge.properties?.manualRoute === true ? true : undefined,
    label: edge.text?.value || edge.properties?.label,
    isReject: edge.properties?.isReject,
    rejectCondition: edge.properties?.rejectCondition
  })
};

interface UseWorkflowOptions {
  readonly?: boolean;
  /** 只读模式下允许点选节点（配合 onSelectNode 回调，用于流程干预选择目标节点等场景） */
  selectable?: boolean;
  /** 只读点选模式下的节点/空白点击回调：node 为点击的节点数据，null 表示空白处点击取消选中 */
  onSelectNode?: (node: any | null) => void;
  /** 消息提示回调（缺省静默） */
  notify?: (type: WorkflowNotifyType, message: string) => void;
  /** 节点类型适配（缺省标准工作流口径；数据处理流等场景注入自有节点注册与类型映射） */
  nodeAdapter?: WorkflowNodeAdapter;
  /** 网格样式：mesh 线状（缺省）/ dot 点状 */
  gridType?: "mesh" | "dot";
  /** 网格尺寸（缺省 20）；传入时节点坐标渲染、新增与拖拽结束均吸附到网格点，工作流不传则无吸附 */
  gridSize?: number;
  /** 是否允许拖拽缩放节点（缺省 true 保持数据流行为；流程设计器传 false 固定节点尺寸） */
  allowResize?: boolean;
}

interface UseWorkflowReturn {
  lf: Ref<LogicFlow | null>;
  containerRef: Ref<HTMLDivElement | null>;
  selectedNode: Ref;
  /** 双击节点后弹出的属性配置对话框对应的节点数据，null 表示对话框关闭 */
  dialogNode: Ref;
  flowId: Ref<string>;
  /** 当前是否可以撤销（用于按钮禁用状态） */
  canUndo: Ref<boolean>;
  /** 当前是否可以重做（用于按钮禁用状态） */
  canRedo: Ref<boolean>;
  TeleportComponent: Component;
  initWorkflow: () => void;
  renderData: (data: WorkflowDefinition | null) => void;
  getJsonData: () => WorkflowDefinition | null;
  /** 新增节点：返回新增节点数据（只读模式或未初始化时返回 undefined），供宿主同步选中态 */
  addNode: (type: NodeType, x: number, y: number) => any;
  deleteSelected: () => void;
  undo: () => void;
  redo: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  fitView: () => void;
  destroy: () => void;
}

export const useWorkflow = (options: UseWorkflowOptions = {}): UseWorkflowReturn => {
  const {
    readonly = false,
    selectable = false,
    onSelectNode,
    notify,
    nodeAdapter = DEFAULT_NODE_ADAPTER,
    gridType,
    gridSize,
    allowResize = true
  } = options;

  const lf = shallowRef<LogicFlow | null>(null);
  const containerRef = ref<HTMLDivElement | null>(null);
  const selectedNode = ref<any>(null);
  const dialogNode = ref<any>(null);
  const flowId = ref("");
  const canUndo = ref(false);
  const canRedo = ref(false);

  /** 只读点选模式下当前高亮节点的 id（properties._selected 驱动虚线选框样式） */
  let highlightedNodeId: string | null = null;

  /** 设置/清除只读点选高亮：先清上一个，再点亮目标（id 为 null 时仅清除） */
  const setNodeHighlight = (id: string | null) => {
    if (!lf.value) return;
    if (highlightedNodeId && highlightedNodeId !== id) {
      lf.value.setProperties(highlightedNodeId, { _selected: false });
    }
    highlightedNodeId = id;
    if (id) {
      lf.value.setProperties(id, { _selected: true });
    }
  };

  /** 初始化 LogicFlow 实例 */
  const initWorkflow = () => {
    if (!containerRef.value) return;

    // 传入 gridSize 时开启拖拽实时吸附（数据流）；工作流不传则保持原行为
    const config = getLogicFlowConfig(containerRef.value, gridType, gridSize, !!gridSize, allowResize);

    // 只读模式配置（滚轮滚动/禁止缩放已在基础配置中统一设置）
    if (readonly) {
      config.isSilentMode = true;
      // 以下配置 isSilentMode 未默认关闭，需显式禁用：
      config.hoverOutline = false; // 鼠标悬停不显示虚线边框
      config.nodeSelectedOutline = false; // 节点选中不显示外框
      config.edgeSelectedOutline = false; // 边选中不显示外框和连接点
      config.adjustEdgeStartAndEnd = false; // 禁止拖拽连线端点
      config.grid = false as any; // 只读模式不显示网格
    }

    const instance = new LogicFlow(config);

    // 覆盖 idGenerator 为带碰撞检测的版本：
    // LogicFlow 内部创建节点/连线时调用此函数，传入当前图中已有的所有 ID，避免极端情况下生成重复 ID
    const originalIdGenerator = config.idGenerator as any;
    instance.graphModel.idGenerator = () => {
      const existingIds = new Set<string>();
      for (const node of instance.graphModel.nodes) existingIds.add(node.id);
      for (const edge of instance.graphModel.edges) existingIds.add(edge.id);
      return originalIdGenerator(existingIds);
    };

    // 注册自定义节点与边（缺省工作流节点；数据流等场景由适配器提供）
    nodeAdapter.register(instance);

    // 必须调用 render 初始化画布（LogicFlow 2.x 构造函数不会自动渲染）
    instance.render({ nodes: [], edges: [] });

    // 监听节点点击：仅选中节点（视觉高亮），不弹出属性面板
    instance.on("node:click", ({ data }: any) => {
      if (readonly) {
        if (selectable && onSelectNode) {
          setNodeHighlight(data.id);
          onSelectNode(data);
        } else {
          instance.clearSelectElements();
        }
        return;
      }
      selectedNode.value = data;
    });

    // 监听节点双击：弹出属性配置对话框
    instance.on("node:dbclick", ({ data }: any) => {
      if (readonly) return;
      selectedNode.value = data;
      dialogNode.value = data;
    });

    // 监听边点击（只读模式下不允许选中）
    instance.on("edge:click", () => {
      if (readonly) {
        instance.clearSelectElements();
      }
    });

    // 监听空白点击，取消选中并关闭对话框
    instance.on("blank:click", () => {
      if (readonly) {
        if (selectable && onSelectNode) {
          setNodeHighlight(null);
          onSelectNode(null);
        }
        return;
      }
      selectedNode.value = null;
      dialogNode.value = null;
    });

    // 监听连线删除：自动同步人工节点的作废/驳回权限状态 + 条件路由的条件同步清理
    instance.on("edge:delete", ({ data }: any) => {
      if (!data) return;
      // 删边后同锚点兄弟边的扇出位置需要重新分配
      resyncSideEdges(instance, data.sourceNodeId, data.targetNodeId);
      if (readonly) return;

      const sourceNode = instance.getNodeModelById(data.sourceNodeId);
      const targetNode = instance.getNodeModelById(data.targetNodeId);
      if (!sourceNode) return;
      const sourceType = nodeAdapter.fromLfNode(sourceNode);

      // 人工节点：同步作废/驳回权限状态
      if (sourceType === "manual") {
        const targetType = targetNode ? nodeAdapter.fromLfNode(targetNode) : null;
        const permissions: string[] = [...(sourceNode.properties?.permissions || [])];

        // 删除了连向作废节点的边：自动取消“作废”权限
        if (targetType === "void" && permissions.includes("void")) {
          const idx = permissions.indexOf("void");
          permissions.splice(idx, 1);
          instance.setProperties(sourceNode.id, { permissions });
        }

        // 删除了驳回线：策略含 specified 且没有其他驳回线时，剔除该策略（剔除后为空则回落 prev）
        if (data.properties?.isReject || data.isReject) {
          const remainingRejectEdges = (instance.graphModel.edges as any[]).filter(
            e => e.sourceNodeId === sourceNode.id && (e.properties?.isReject || e.isReject) && e.id !== data.id
          );
          const strategies: string[] = sourceNode.properties?.rejectStrategies;
          if (remainingRejectEdges.length === 0 && Array.isArray(strategies) && strategies.includes("specified")) {
            const remaining = strategies.filter(s => s !== "specified");
            instance.setProperties(sourceNode.id, { rejectStrategies: remaining.length > 0 ? remaining : ["prev"] });
          }
        }
      }

      // 条件路由：删除与该连线关联的条件分支和默认分支引用
      if (sourceType === "condition") {
        const conditions: any[] = [...(sourceNode.properties?.conditions || [])];
        const defaultEdgeId: string = sourceNode.properties?.defaultEdgeId || "";
        let changed = false;

        // 移除引用了被删除连线的条件分支
        const filtered = conditions.filter(c => c.edgeId !== data.id);
        if (filtered.length !== conditions.length) {
          changed = true;
        }

        // 如果默认分支引用了被删除的连线，清空默认分支
        const newDefaultEdgeId = defaultEdgeId === data.id ? undefined : defaultEdgeId;
        if (defaultEdgeId === data.id) {
          changed = true;
        }

        if (changed) {
          instance.setProperties(sourceNode.id, {
            conditions: filtered,
            defaultEdgeId: newDefaultEdgeId
          });
        }
      }
    });

    // 拖拽结束吸附网格：仅单选拖拽时对齐，多选拖拽保持相对位置
    // 注意：LogicFlow 2.x 节点拖拽结束事件名为 node:drop（node:dragend 不存在）
    instance.on("node:drop", ({ data }: any) => {
      if (readonly || !gridSize || !data?.id) return;
      const selected = instance.getSelectElements(false);
      if (((selected.nodes || []) as any[]).length > 1) return;
      const model = instance.getNodeModelById(data.id) as any;
      if (!model) return;
      const x = snapCoord(model.x, gridSize);
      const y = snapCoord(model.y, gridSize);
      if (x !== model.x || y !== model.y) {
        model.moveTo(x, y);
      }
    });

    // 监听连线新增：禁止自连 + 自动同步人工节点的作废权限状态
    instance.on("edge:add", ({ data }: any) => {
      if (!data) return;
      // 新边入图后同锚点兄弟边需要重新分配扇出位置
      resyncSideEdges(instance, data.sourceNodeId, data.targetNodeId);

      // 禁止节点自连：连线源和目标不能是同一节点
      if (data.sourceNodeId === data.targetNodeId) {
        instance.deleteEdge(data.id);
        if (!readonly) {
          notify?.("warning", "不允许节点连接自身");
        }
        return;
      }

      if (readonly) return;

      const sourceNode = instance.getNodeModelById(data.sourceNodeId);
      const targetNode = instance.getNodeModelById(data.targetNodeId);
      if (!sourceNode) return;
      const sourceType = nodeAdapter.fromLfNode(sourceNode);
      if (sourceType !== "manual") return;
      const targetType = targetNode ? nodeAdapter.fromLfNode(targetNode) : null;
      const permissions: string[] = [...(sourceNode.properties?.permissions || [])];

      // 连向作废节点的边：自动勾选“作废”权限
      if (targetType === "void" && !permissions.includes("void")) {
        permissions.push("void");
        instance.setProperties(sourceNode.id, { permissions });
      }
    });

    // 覆盖内置删除快捷键：Backspace 与 Delete 均使用自定义删除逻辑 deleteSelected（支持多选批量删除）
    // LogicFlow 默认 backspace 直接调用 deleteNode/deleteEdge，绕过了我们的逻辑；del 键默认未绑定
    const handleDeleteKey = () => {
      if (instance.graphModel.textEditElement) return true; // 编辑文本时不拦截
      deleteSelected();
      return false;
    };
    instance.keyboard.off("backspace");
    instance.keyboard.on("backspace", handleDeleteKey);
    instance.keyboard.off("del");
    instance.keyboard.on("del", handleDeleteKey);

    lf.value = instance;
    flowId.value = instance.graphModel.flowId || "";

    // 监听历史栈变化，更新 canUndo/canRedo 状态
    instance.on("history:change", ({ data }: any) => {
      canUndo.value = data?.undoAble ?? false;
      canRedo.value = data?.redoAble ?? false;
    });
  };

  /** 渲染工作流数据 */
  const renderData = (data: WorkflowDefinition | null) => {
    if (!lf.value) return;

    // 新数据渲染后旧的高亮节点已不存在，重置点选状态
    highlightedNodeId = null;

    if (!data || !data.nodes || data.nodes.length === 0) {
      lf.value.render({ nodes: [], edges: [] });
      return;
    }

    // 转换为 LogicFlow 数据格式
    const nodes = data.nodes.map((node: WorkflowNode) => {
      const properties: Record<string, any> = { ...node.properties, _nodeType: node.type };
      const keepSize = nodeAdapter.keepsNodeSize?.(node.type) === true;
      if (keepSize) {
        // 存量备注文字存在节点名里，新外观读 properties.content，载入时一次性迁移
        if (!properties.content && node.name) properties.content = node.name;
      } else {
        // 尺寸一律取元数据（网格整数倍）：剔除存档宽高，避免旧尺寸覆盖当前标准尺寸
        delete properties.width;
        delete properties.height;
      }
      return {
        id: node.id,
        type: nodeAdapter.toLfType(node.type),
        x: snapCoord(node.x, gridSize),
        y: snapCoord(node.y, gridSize),
        text: node.name,
        properties
      };
    });

    const edges = data.edges.map((edge: WorkflowEdge) => nodeAdapter.toLfEdge(edge));

    lf.value.render({ nodes: nodes as any, edges: edges as any });

    // 边逐条入图时兄弟边可能尚未就绪，扇出偏移要等全量入图后再收敛一次
    for (const edge of (lf.value as any).graphModel?.edges || []) {
      edge?.resyncFromAnchors?.();
    }

    // 渲染完成后清空历史栈，初始数据不应被撤销
    const history = (lf.value as any).history;
    if (history) {
      history.undos = [];
      history.redos = [];
      history.curData = null;
    }
    canUndo.value = false;
    canRedo.value = false;
  };

  /** 坐标取整见模块级 roundPoint（默认适配器共用） */

  /** 获取 JSON 数据 */
  const getJsonData = (): WorkflowDefinition | null => {
    if (!lf.value) return null;

    const graphData = lf.value.getGraphData() as any;

    const nodes: WorkflowNode[] = (graphData.nodes || []).map((node: any) => {
      const nodeType = nodeAdapter.fromLfNode(node);
      const keepSize = nodeAdapter.keepsNodeSize?.(nodeType) === true;
      // 剔除内部辅助属性（_anchorPoint / _hoverAnchorPoint 为动态边界锚点的运行时坐标）
      // 与尺寸（width/height）：节点尺寸固定取元数据（网格整数倍），存档不再携带尺寸，
      // 避免旧尺寸在导入时覆盖当前标准尺寸；适配器声明可存档尺寸的类型（备注节点）除外。
      const { _nodeType, _status, _anchorPoint, _hoverAnchorPoint, width, height, ...restProps } = node.properties || {};
      if (keepSize) {
        if (Number.isFinite(width)) restProps.width = width;
        if (Number.isFinite(height)) restProps.height = height;
      }

      return {
        id: node.id,
        type: nodeType as NodeType,
        name: node.text?.value || "",
        x: node.x,
        y: node.y,
        properties: restProps
      };
    });

    const edges: WorkflowEdge[] = (graphData.edges || []).map((edge: any) => nodeAdapter.fromLfEdge(edge));

    return {
      id: "",
      name: "",
      version: 1,
      nodes,
      edges
    };
  };

  /** 添加节点 */
  const addNode = (type: string, x: number, y: number) => {
    if (!lf.value || readonly) return;

    const defaultName = nodeAdapter.defaultName(type);
    const defaultProps = nodeAdapter.defaultProperties(type);

    const nodeModel = lf.value.addNode({
      type: nodeAdapter.toLfType(type),
      x: snapCoord(x, gridSize),
      y: snapCoord(y, gridSize),
      text: defaultName,
      properties: { ...defaultProps, _nodeType: type }
    } as any);

    // 拖拽新增节点后默认选中该节点，自动打开右侧属性面板
    if (nodeModel?.id) {
      lf.value.selectElementById(nodeModel.id);
      // LogicFlow 键盘监听（Mousetrap）绑在画布容器上：焦点留在节点库时方向键会滚动面板，
      // 拖入后把焦点移回画布，方向键才能移动新选中节点
      (lf.value.container as HTMLElement | null | undefined)?.focus({ preventScroll: true });
      selectedNode.value = nodeModel.getData();
      return selectedNode.value;
    }
  };

  /** 删除选中元素（支持多选批量删除；开始/结束节点允许在画布中删除，由保存时校验是否缺失） */
  const deleteSelected = () => {
    if (!lf.value || readonly) return;

    const elements = lf.value.getSelectElements();

    elements.nodes?.forEach((node: any) => {
      lf.value?.deleteNode(node.id);
    });
    elements.edges?.forEach((edge: any) => {
      lf.value?.deleteEdge(edge.id);
    });
    selectedNode.value = null;
  };

  /** 撤销 */
  const undo = () => {
    if (!lf.value || readonly) return;
    lf.value.undo();
  };

  /** 重做 */
  const redo = () => {
    if (!lf.value || readonly) return;
    lf.value.redo();
  };

  /** 放大 */
  const zoomIn = () => {
    if (!lf.value) return;
    lf.value.zoom(true);
  };

  /** 缩小 */
  const zoomOut = () => {
    if (!lf.value) return;
    lf.value.zoom(false);
  };

  /** 重置缩放 */
  const resetZoom = () => {
    if (!lf.value) return;
    lf.value.resetZoom();
  };

  /** 适应画布 */
  const fitView = () => {
    if (!lf.value) return;
    lf.value.fitView();
  };

  /** 销毁实例 */
  const destroy = () => {
    if (lf.value) {
      lf.value.destroy();
      lf.value = null;
    }
    highlightedNodeId = null;
  };

  onBeforeUnmount(() => {
    destroy();
  });

  return {
    lf,
    containerRef,
    selectedNode,
    dialogNode,
    flowId,
    canUndo,
    canRedo,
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
    fitView,
    destroy
  };
};

/** 获取节点默认名称（画布中节点显示名；路由节点去掉"路由"二字以便在菱形内完整显示，节点库标签仍为全称） */
const getDefaultNodeName = (type: NodeType): string => {
  const nameMap: Record<NodeType, string> = {
    start: "开始",
    end: "归档",
    void: "作废",
    manual: "人工节点",
    condition: "条件",
    parallel: "并行",
    merge: "聚合",
    cc: "抄送",
    subprocess: "子流程",
    task: "任务节点",
    waitEvent: "等待事件",
    annotation: "备注"
  };
  return nameMap[type] || "节点";
};
