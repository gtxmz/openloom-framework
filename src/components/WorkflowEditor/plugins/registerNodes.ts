import type LogicFlow from "@logicflow/core";
import { register, VueNodeModel } from "@logicflow/vue-node-registry";
import { getNodeMeta, NODE_GRAPH_GEOMETRY, getGraphCenterY } from "../config";
import type { NodeType } from "../types";
import { applyScaleAwareNodeMeasure } from "./scaleAwareNodeMeasure";
import { resyncNodeEdges } from "./registerSmartEdge";

// 导入节点组件
import StartNode from "../nodes/StartNode.vue";
import EndNode from "../nodes/EndNode.vue";
import VoidNode from "../nodes/VoidNode.vue";
import ManualNode from "../nodes/ManualNode.vue";
import ConditionNode from "../nodes/ConditionNode.vue";
import ParallelNode from "../nodes/ParallelNode.vue";
import MergeNode from "../nodes/MergeNode.vue";
import CcNode from "../nodes/CcNode.vue";
import SubprocessNode from "../nodes/SubprocessNode.vue";
import TaskNode from "../nodes/TaskNode.vue";
import WaitEventNode from "../nodes/WaitEventNode.vue";
import AnnotationNode from "../nodes/AnnotationNode.vue";

/** 节点类型与组件映射 */
const nodeComponentMap: Record<NodeType, any> = {
  start: StartNode,
  end: EndNode,
  void: VoidNode,
  manual: ManualNode,
  condition: ConditionNode,
  parallel: ParallelNode,
  merge: MergeNode,
  cc: CcNode,
  subprocess: SubprocessNode,
  task: TaskNode,
  waitEvent: WaitEventNode,
  annotation: AnnotationNode
};

/** 创建自定义节点模型类 */
const createNodeModel = (type: NodeType) => {
  const meta = getNodeMeta(type);
  const width = meta?.width || 100;
  const height = meta?.height || 60;

  return class CustomNodeModel extends VueNodeModel {
    setAttributes() {
      const previousWidth = this.width;
      const previousHeight = this.height;
      super.setAttributes();
      if (type === "annotation") {
        // 备注节点可缩放并持久化：存档尺寸优先，缺省取元数据尺寸
        const savedWidth = Number((this.properties as any)?.width);
        const savedHeight = Number((this.properties as any)?.height);
        this.width = Number.isFinite(savedWidth) && savedWidth > 0 ? savedWidth : width;
        this.height = Number.isFinite(savedHeight) && savedHeight > 0 ? savedHeight : height;
      } else {
        // 尺寸固定为元数据值（网格间距的整数倍）：忽略 properties.width/height，
        // 存档里的旧尺寸与运行时量测回写都不再生效，节点尺寸因此不会偏离网格。
        this.width = width;
        this.height = height;
      }
      // 尺寸变化会让锚点位移，而边的端点是独立快照不会自动跟随。
      // LogicFlow 只在 resize 控制点流程中同步，运行时量测回写不经过该流程，需在此补齐。
      const sizeChanged =
        Math.abs(this.width - previousWidth) > 0.5 || Math.abs(this.height - previousHeight) > 0.5;
      if (sizeChanged) {
        try {
          resyncNodeEdges(this, this.graphModel);
        } catch {
          // 构造期节点尚未进入图模型，取不到关联边，忽略
        }
      }
      // 仅备注节点开放原生四角缩放（选中/悬停时由 LogicFlow 渲染虚线外框与四角控制点，
      // 与数据处理流备注一致）；其余节点尺寸固定为元数据（网格整数倍），一律不可缩放
      this.setResizable(type === "annotation");
      // 备注节点始终在最底层（SVG 渲染顺序由 zIndex 决定，值越小越先绘制）
      // autoToFront=false 禁止选中时被提到顶层，否则选中后再取消选中会盖住其他节点
      if (type === "annotation") {
        this.zIndex = -999;
        this.autoToFront = false;
      }
    }

    /**
     * 选中状态变化时广播到画布事件中心。
     *
     * LogicFlow 2.x 选中（点击、框选、程序选中、取消）只改 model.isSelected，不发任何事件，
     * Vue 节点组件无法感知；这里补一条通道，供组件渲染选中样式（无锚点的备注节点尤其需要）。
     */
    setSelected(flag = true) {
      super.setSelected(flag);
      this.graphModel?.eventCenter?.emit("wf:node-selected", { id: this.id, selected: flag });
    }

    /**
     * 备注节点 zIndex 始终固定在 -999，不允许被 LogicFlow 的选中/置顶机制修改。
     * LogicFlow 的 toFront() 会调 setZIndex(9999)，取消选中后调 setZIndex() 恢复为默认值 1，
     * 导致备注从底层跑到顶层。此处强制固定 zIndex 以杜绝此问题。
     */
    setZIndex(zIndex?: number) {
      if (type === "annotation") {
        super.setZIndex(-999);
      } else {
        super.setZIndex(zIndex);
      }
    }

    /**
     * 构造器中 updateZIndexByOverlap 在 setAttributes 之后执行，
     * DEFAULT 模式会强制将 zIndex 重置为 1，覆盖我们设的 -999。
     * 备注节点跳过此逻辑以保持 zIndex 不变。
     */
    updateZIndexByOverlap(overlapMode: any, defaultZIndex: any) {
      if (type === "annotation") {
        this.zIndex = -999;
      } else {
        super.updateZIndexByOverlap(overlapMode, defaultZIndex);
      }
    }

    /**
     * 隐藏底层 SVG rect 的填充和边框（节点外观由 Vue 组件自身提供）。
     * 保留透明填充，使 rect 仍能响应鼠标事件（用于节点选中/拖拽）。
     */
    getNodeStyle() {
      const style = super.getNodeStyle();
      style.fill = "transparent";
      style.stroke = "none";
      style.strokeWidth = 0;
      // 只读点选模式（selectable）的选中指示：虚线选框，区别于节点自身实线边框，
      // 且绘制在 SVG 层不受 foreignObject 裁剪影响。
      // 备注节点除外：其选中态由组件内的蓝色边框表达，不再叠加虚线框。
      if (type !== "annotation" && (this.properties as any)?._selected) {
        style.stroke = "#409eff";
        style.strokeWidth = 2;
        style.strokeDasharray = "5,4";
      }
      return style;
    }

    /**
     * 隐藏 LogicFlow 默认渲染的节点文本。
     * 节点名称已在 Vue 组件内部展示，避免画布上出现两个相同的名字。
     */
    getTextStyle() {
      const style = super.getTextStyle();
      style.opacity = 0;
      return style;
    }

    /**
     * 默认锚点：四个方位各一个，除坐标与 type 外还带两项扇出元数据。
     *
     * - sideLength：该侧可用长度（矩形取边长，圆形/菱形取 1.4r），
     *   同锚点多条边沿切线错开时用它与 FAN_GAP 计算压缩后的间距；
     * - shape：圆形/菱形标记，扇出偏移要投影回轮廓才能贴住图形外沿。
     */
    getDefaultAnchor() {
      // 备注节点不显示锚点，不允许连线
      if (type === "annotation") return [];

      const { id, x, y, width: w, height: h } = this;

      // 圆形/菱形节点：锚点钉在图形视觉外沿的四个方向上，
      // 使连线端点落在图形边缘、箭头贴在图形外（按包围盒计算会露出空隙或被图形遮挡）
      const geometry = NODE_GRAPH_GEOMETRY[type];
      if (geometry) {
        const cy = getGraphCenterY(geometry, y, h);
        const r = geometry.radius;
        const sideLength = 1.4 * r;
        const shape = type === "condition" || type === "parallel" || type === "merge"
          ? "diamond"
          : "circle";
        return [
          { id: `${id}_left`, x: x - r, y: cy, type: "left", sideLength, shape },
          { id: `${id}_right`, x: x + r, y: cy, type: "right", sideLength, shape },
          { id: `${id}_top`, x, y: cy - r, type: "top", sideLength, shape },
          { id: `${id}_bottom`, x, y: cy + r, type: "bottom", sideLength, shape }
        ];
      }

      // 矩形节点：视觉边界与包围盒一致，锚点取包围盒四条边的中点
      return [
        { id: `${id}_left`, x: x - w / 2, y, type: "left", sideLength: h },
        { id: `${id}_right`, x: x + w / 2, y, type: "right", sideLength: h },
        { id: `${id}_top`, x, y: y - h / 2, type: "top", sideLength: w },
        { id: `${id}_bottom`, x, y: y + h / 2, type: "bottom", sideLength: w }
      ];
    }

    /**
     * 重写锚点信息查询：指定的 anchorId 找不到时兜底返回首个锚点。
     *
     * 背景：锚点 id 会随连线持久化到 sourceAnchorId/targetAnchorId，节点删除重建或
     * 历史 JSON 中 id 失效时，getAnchorInfo 会返回 undefined；此后拖拽调整该连线端点，
     * LogicFlow 的 AdjustPoint.isAllowAdjust 直接读取 newTargetAnchor.id 会抛
     * "Cannot read properties of undefined (reading 'id')"。
     * 此处兜底避免崩溃，连线调整校验逻辑仍正常进行。
     */
    getAnchorInfo(anchorId?: string) {
      const anchor = super.getAnchorInfo(anchorId);
      if (anchor) return anchor;
      // anchorId 为空时保持原生行为（返回 undefined）
      if (anchorId === undefined || anchorId === null) return undefined;
      return this.anchors[0];
    }

    /**
     * 连线规则：本节点作为连线起点时是否允许
     * - 结束节点不能作为连线起点
     * - 不允许连接到开始节点
     * - 聚合路由只允许1条出边（纯 join 语义，汇聚后如需分叉应接 parallel/condition）
     */
    isAllowConnectedAsSource(target: any, _sourceAnchor?: any, _targetAnchor?: any, edgeId?: string) {
      if (type === "end") {
        return { isAllPass: false, msg: "归档节点不能作为连线起点" };
      }
      if (type === "void") {
        return { isAllPass: false, msg: "作废节点不能作为连线起点" };
      }
      if (type === "annotation") {
        return { isAllPass: false, msg: "备注节点不能连线" };
      }
      if (target?.type === "workflow-start") {
        return { isAllPass: false, msg: "开始节点不能作为连线终点" };
      }
      // 聚合路由限1条出边（排除正在调整的边自身）
      if (type === "merge") {
        const outgoing = this.graphModel.getNodeOutgoingEdge(this.id) || [];
        const existing = edgeId ? outgoing.filter((e: any) => e.id !== edgeId) : outgoing;
        if (existing.length >= 1) {
          return { isAllPass: false, msg: "聚合路由只能有1条出边，如需分叉请接并行路由或条件路由" };
        }
      }
      return { isAllPass: true, msg: "" };
    }

    /**
     * 连线规则：本节点作为连线终点时是否允许
     * - 开始节点不能作为连线终点
     * - 不允许从结束节点连入
     * - 并行路由只允许1条入边（纯 fork 语义，如需先汇聚再分发应使用独立的聚合路由）
     */
    isAllowConnectedAsTarget(source: any, _sourceAnchor?: any, _targetAnchor?: any, edgeId?: string) {
      if (type === "start") {
        return { isAllPass: false, msg: "开始节点不能作为连线终点" };
      }
      if (type === "annotation") {
        return { isAllPass: false, msg: "备注节点不能连线" };
      }
      if (source?.type === "workflow-end" || source?.type === "workflow-void") {
        return { isAllPass: false, msg: "归档/作废节点不能作为连线起点" };
      }
      // 并行路由限1条入边（排除正在调整的边自身）
      if (type === "parallel") {
        const incoming = this.graphModel.getNodeIncomingEdge(this.id) || [];
        const existing = edgeId ? incoming.filter((e: any) => e.id !== edgeId) : incoming;
        if (existing.length >= 1) {
          return { isAllPass: false, msg: "并行路由只能有1条入边，如需先汇聚请使用聚合路由" };
        }
      }
      return { isAllPass: true, msg: "" };
    }
  };
};

/**
 * 注册所有自定义节点到 LogicFlow 实例
 * @param lf LogicFlow 实例
 */
export const registerWorkflowNodes = (lf: LogicFlow): void => {
  // 必须在节点视图创建前安装：修正注册库按屏幕像素回写节点尺寸导致的缩放收缩
  applyScaleAwareNodeMeasure();

  const nodeTypes: NodeType[] = [
    "start",
    "end",
    "void",
    "manual",
    "condition",
    "parallel",
    "merge",
    "cc",
    "subprocess",
    "task",
    "waitEvent",
    "annotation"
  ];

  nodeTypes.forEach(type => {
    const component = nodeComponentMap[type];
    const model = createNodeModel(type);

    register(
      {
        type: `workflow-${type}`,
        component,
        model
      },
      lf
    );
  });
};

/** 获取工作流节点类型（带前缀） */
export const getWorkflowNodeType = (type: NodeType): string => {
  return `workflow-${type}`;
};

/** 从工作流节点类型解析原始类型 */
export const parseWorkflowNodeType = (type: string): NodeType | null => {
  if (type.startsWith("workflow-")) {
    return type.replace("workflow-", "") as NodeType;
  }
  return null;
};
