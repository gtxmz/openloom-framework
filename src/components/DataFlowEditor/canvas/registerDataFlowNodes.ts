/**
 * 数据处理流画布节点注册
 *
 * 与工作流节点（上下流程语义、圆形/菱形几何）不同，数据流为左入右出的 DAG：
 * 端口数由后端节点元数据（inputArity/outputArity）决定，锚点 id 编码端口下标
 * （{nodeId}_in{port} / {nodeId}_out{port}），保存图数据时据此还原 edge.sourcePort/targetPort。
 */

import type LogicFlow from "@logicflow/core";
import { register, VueNodeModel } from "@logicflow/vue-node-registry";
import type { Component } from "vue";
import { applyScaleAwareNodeMeasure } from "@/components/WorkflowEditor/plugins/scaleAwareNodeMeasure";
import { resyncNodeEdges } from "@/components/WorkflowEditor/plugins/registerSmartEdge";

/** 单个数据流节点的渲染注册项 */
export interface DataFlowNodeRegisterItem {
  /** LogicFlow 节点类型（dataflow-{渲染键}） */
  lfType: string;
  /** 画布节点组件 */
  component: Component;
  /** 初始宽度（画布单位） */
  width?: number;
  /** 初始高度（画布单位） */
  height?: number;
  /** 输入端口数（左侧锚点数） */
  inputs?: number;
  /** 输出端口数（右侧锚点数） */
  outputs?: number;
  /** 输入锚点可复用（同一锚点可连多条入边；虚拟节点等） */
  reusableInputs?: boolean;
  /** 输出锚点可复用（同一锚点可连多条出边；分支/虚拟节点等） */
  reusableOutputs?: boolean;
  /** 装饰型节点（备注说明）：无端口、不可连线、置底、可自由缩放 */
  decorative?: boolean;
}

/** 缺省节点尺寸：上部 64×64 圆角正方形，下方为名称区 */
const DEFAULT_WIDTH = 96;
const DEFAULT_HEIGHT = 94;

/** 正方形边长（与 DataFlowNode.vue 的图标块尺寸保持一致），锚点贴其左右边缘 */
const BOX_SIZE = 64;

/** 图标块与节点顶部的间隙（选中描边画在节点包围盒上，留空隙避免压到图标） */
const BOX_TOP_GAP = 6;

/** 备注节点默认宽度：13 个网格（14px） */
const NOTE_DEFAULT_WIDTH = 182;

/** 备注节点默认高度：7 个网格（14px） */
const NOTE_DEFAULT_HEIGHT = 98;

/** 备注节点最小宽度：6 个网格 */
const NOTE_MIN_WIDTH = 84;

/** 备注节点最小高度：3 个网格 */
const NOTE_MIN_HEIGHT = 42;

export const NOTE_MIN_SIZE = { width: NOTE_MIN_WIDTH, height: NOTE_MIN_HEIGHT };

/**
 * 创建数据流节点模型：矩形、左入右出、按端口数生成锚点并限制连接条数。
 *
 * @param item 注册项（尺寸与端口数）
 * @returns VueNodeModel 子类
 */
const createDataFlowNodeModel = (item: DataFlowNodeRegisterItem) => {
  const width = item.width ?? DEFAULT_WIDTH;
  const height = item.height ?? DEFAULT_HEIGHT;
  const inputs = Math.max(0, item.inputs ?? 1);
  const outputs = Math.max(0, item.outputs ?? 1);
  const reusableInputs = item.reusableInputs === true;
  const reusableOutputs = item.reusableOutputs === true;

  return class DataFlowNodeModel extends VueNodeModel {
    setAttributes() {
      const previousWidth = this.width;
      const previousHeight = this.height;
      this.width = width;
      this.height = height;
      super.setAttributes();
      // 尺寸变化会让锚点位移，边端点是不跟随的独立快照，需手动同步
      const sizeChanged =
        Math.abs(this.width - previousWidth) > 0.5 || Math.abs(this.height - previousHeight) > 0.5;
      if (sizeChanged) {
        try {
          resyncNodeEdges(this, this.graphModel);
        } catch {
          // 构造期节点尚未进入图模型，取不到关联边，忽略
        }
      }
      // 节点为固定尺寸的正方形图标：禁止自由拉伸，避免破坏形状
      this.setResizable(false);
    }

    /** 隐藏底层 SVG rect 外观（节点外观由 Vue 组件提供），保留透明填充响应拖拽 */
    getNodeStyle() {
      const style = super.getNodeStyle();
      style.fill = "transparent";
      // 选中态由 Vue 组件在图标块外侧绘制选中框：rect 描边会紧贴图标块，视觉上像图标边框变粗
      const selected = Boolean((this.properties as any)?._selected);
      style.stroke = selected ? "#409eff" : "none";
      style.strokeWidth = selected ? 2 : 0;
      if (selected) {
        style.strokeDasharray = "5,4";
      }
      return style;
    }

    /** 节点名称由 Vue 组件展示，隐藏 LogicFlow 默认文本 */
    getTextStyle() {
      const style = super.getTextStyle();
      style.opacity = 0;
      return style;
    }

    /**
     * 锚点布局：贴正方形（上部图标块）左右边缘，多端口在正方形高度内自上而下均分，
     * 不落入下方名称区。sideLength 取单个端口可用区段长度，供智能折线的扇出间距计算使用。
     */
    getDefaultAnchor() {
      const { id, x, y, width: w, height: h } = this;
      const anchors: Array<{ id: string; x: number; y: number; type: string; sideLength: number }> = [];
      const boxLeft = x - BOX_SIZE / 2;
      const boxRight = x + BOX_SIZE / 2;
      // 正方形顶部与节点顶部留间隙（名称区在正方形下方）
      const boxTop = y - h / 2 + BOX_TOP_GAP;
      const inGap = BOX_SIZE / Math.max(inputs, 1);
      for (let port = 0; port < inputs; port += 1) {
        anchors.push({
          id: `${id}_in${port}`,
          x: boxLeft,
          y: boxTop + inGap * (port + 0.5),
          type: "left",
          sideLength: inGap
        });
      }
      const outGap = BOX_SIZE / Math.max(outputs, 1);
      for (let port = 0; port < outputs; port += 1) {
        anchors.push({
          id: `${id}_out${port}`,
          x: boxRight,
          y: boxTop + outGap * (port + 0.5),
          type: "right",
          sideLength: outGap
        });
      }
      return anchors;
    }

    /** 锚点 id 失效时兜底首个锚点，避免调整连线端点抛错（对齐工作流模型） */
    getAnchorInfo(anchorId?: string) {
      const anchor = super.getAnchorInfo(anchorId);
      if (anchor) return anchor;
      if (anchorId === undefined || anchorId === null) return undefined;
      return this.anchors[0];
    }

    /** 出边数不超过输出端口数；声明可复用的节点不受锚点边数限制 */
    isAllowConnectedAsSource(_target?: any, sourceAnchor?: any, _targetAnchor?: any, edgeId?: string) {
      if (outputs <= 0) {
        return { isAllPass: false, msg: "该节点没有输出端口" };
      }
      if (reusableOutputs) {
        return { isAllPass: true, msg: "" };
      }
      const outgoing = this.graphModel.getNodeOutgoingEdge(this.id) || [];
      const existing = edgeId ? outgoing.filter((e: any) => e.id !== edgeId) : outgoing;
      const anchorId = sourceAnchor?.id;
      if (anchorId) {
        if (existing.some((e: any) => e.sourceAnchorId === anchorId)) {
          return { isAllPass: false, msg: "该输出端口已有连线，不能再连" };
        }
        return { isAllPass: true, msg: "" };
      }
      if (existing.length >= outputs) {
        return { isAllPass: false, msg: `该节点最多只能连接 ${outputs} 条出边` };
      }
      return { isAllPass: true, msg: "" };
    }

    /** 入边数不超过输入端口数；声明可复用的节点不受锚点边数限制 */
    isAllowConnectedAsTarget(_source?: any, _sourceAnchor?: any, targetAnchor?: any, edgeId?: string) {
      if (inputs <= 0) {
        return { isAllPass: false, msg: "该节点没有输入端口" };
      }
      if (reusableInputs) {
        return { isAllPass: true, msg: "" };
      }
      const incoming = this.graphModel.getNodeIncomingEdge(this.id) || [];
      const existing = edgeId ? incoming.filter((e: any) => e.id !== edgeId) : incoming;
      const anchorId = targetAnchor?.id;
      if (anchorId) {
        if (existing.some((e: any) => e.targetAnchorId === anchorId)) {
          return { isAllPass: false, msg: "该输入端口已有连线，不能再连" };
        }
        return { isAllPass: true, msg: "" };
      }
      if (existing.length >= inputs) {
        return { isAllPass: false, msg: `该节点最多只能接收 ${inputs} 条入边` };
      }
      return { isAllPass: true, msg: "" };
    }
  };
};

/**
 * 创建装饰型节点模型（备注说明）：无端口、不可连线、始终置底、允许自由缩放。
 *
 * 尺寸经 properties.width/height 持久化（VueNodeModel 在 setAttributes 中读取并覆盖默认值），
 * 缩放由 NoteNode.vue 的四边手柄驱动。
 *
 * @param item 注册项（尺寸）
 * @returns VueNodeModel 子类
 */
const createDecorativeNodeModel = (item: DataFlowNodeRegisterItem) => {
  const width = item.width ?? NOTE_DEFAULT_WIDTH;
  const height = item.height ?? NOTE_DEFAULT_HEIGHT;

  return class DataFlowDecorativeNodeModel extends VueNodeModel {
    setAttributes() {
      // 默认尺寸先就位，再由 super.setAttributes() 读取 properties.width/height 覆盖（缩放后回显）
      this.width = width;
      this.height = height;
      super.setAttributes();
      this.setResizable(true);
      this.zIndex = -999;
      // 禁止选中时被提到顶层，否则备注会盖住其它节点
      this.autoToFront = false;
    }

    /** 置底节点不允许被 LogicFlow 的选中/置顶机制改写层级 */
    setZIndex(zIndex?: number) {
      super.setZIndex(-999);
    }

    /** 构造期 updateZIndexByOverlap 会把 zIndex 重置为默认值，此处强制保持置底 */
    updateZIndexByOverlap(overlapMode: any, defaultZIndex: any) {
      this.zIndex = -999;
    }

    /** 装饰节点无端口 */
    getDefaultAnchor() {
      return [];
    }

    /** 装饰节点不可作为连线起点 */
    isAllowConnectedAsSource() {
      return { isAllPass: false, msg: "备注节点不能连线" };
    }

    /** 装饰节点不可作为连线终点 */
    isAllowConnectedAsTarget() {
      return { isAllPass: false, msg: "备注节点不能连线" };
    }

    /** 隐藏底层 SVG rect 外观（外观由 NoteNode.vue 提供），选中时画虚线选框 */
    getNodeStyle() {
      const style = super.getNodeStyle();
      style.fill = "transparent";
      const selected = Boolean((this.properties as any)?._selected);
      style.stroke = selected ? "#409eff" : "none";
      style.strokeWidth = selected ? 2 : 0;
      if (selected) {
        style.strokeDasharray = "5,4";
      }
      return style;
    }

    /** 备注内容由 Vue 组件展示，隐藏 LogicFlow 默认文本 */
    getTextStyle() {
      const style = super.getTextStyle();
      style.opacity = 0;
      return style;
    }
  };
};

/**
 * 注册数据流节点集合到 LogicFlow 实例
 *
 * @param lf    LogicFlow 实例
 * @param items 节点注册项（内置 + 业务扩展 + 通用节点）
 */
export const registerDataFlowNodes = (lf: LogicFlow, items: DataFlowNodeRegisterItem[]): void => {
  // 必须在节点视图创建前安装：修正注册库按屏幕像素回写尺寸导致的缩放收缩
  applyScaleAwareNodeMeasure();
  items.forEach(item => {
    register(
      {
        type: item.lfType,
        component: item.component,
        model: item.decorative ? createDecorativeNodeModel(item) : createDataFlowNodeModel(item)
      },
      lf
    );
  });
};

/**
 * 解析锚点 id 中的端口下标
 *
 * @param anchorId 锚点 id（{nodeId}_in{n} / {nodeId}_out{n}）
 * @param side     端口方向
 * @returns 端口下标；非数据流锚点返回 undefined（按 0 处理）
 */
export const parseAnchorPort = (anchorId: string | undefined, side: "in" | "out"): number | undefined => {
  if (!anchorId) return undefined;
  const match = new RegExp(`_${side}(\\d+)$`).exec(anchorId);
  return match ? Number(match[1]) : undefined;
};

/**
 * 生成数据流锚点 id
 *
 * @param nodeId 节点 id
 * @param side   端口方向
 * @param port   端口下标
 * @returns 锚点 id
 */
export const buildAnchorId = (nodeId: string, side: "in" | "out", port: number): string =>
  `${nodeId}_${side}${port}`;
