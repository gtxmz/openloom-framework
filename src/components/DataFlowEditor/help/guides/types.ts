/**
 * 数据处理流节点使用指南结构：帮助中心按 type 注册，未注册节点回退后端 description。
 */

import type { DfNodeTypeMeta } from "../../types/meta";

/** 提示块类型 */
export type GuideTipType = "info" | "warning" | "success";

/** 可用的示意图 */
export type GuideFigureName = "unpivot" | "pivot" | "join" | "branch" | "mapping";

/** 列表项：纯文本或携带行内代码 */
export type GuideListItem = string | { text: string; code?: string };

/** 指南内容块 */
export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: GuideListItem[] }
  | { kind: "code"; text: string; lang?: string }
  | { kind: "tip"; text: string; type?: GuideTipType }
  | { kind: "table"; caption?: string; columns: string[]; rows: string[][] }
  | { kind: "kv"; items: Array<{ label: string; value: string }> }
  | { kind: "svg"; figure: GuideFigureName; caption?: string };

/** 指南分节 */
export interface GuideSection {
  /** 锚点标识 */
  id: string;
  /** 分节标题 */
  title: string;
  /** 内容块 */
  blocks: GuideBlock[];
}

/** 参数表补充说明（键为字段 name；标签/类型/必填/默认值仍取后端元数据） */
export interface GuideParamNote {
  /** 参数详解（覆盖字段 help） */
  detail?: string;
  /** 取值示例 */
  example?: string;
  /** 适用条件（如「仅选表读取时」） */
  when?: string;
}

/** 单个节点的使用指南 */
export interface NodeGuide {
  /** 节点类型（builtin:* / biz:*） */
  type: string;
  /** 卡片摘要（列表与节点头部展示） */
  summary: string;
  /** 分节内容（固定五段：能做什么 / 数据怎么变 / 用法示例 / 注意事项；参数说明由参数表渲染） */
  sections: GuideSection[];
  /** 参数说明补充 */
  paramNotes?: Record<string, GuideParamNote>;
}

const guideRegistry = new Map<string, NodeGuide>();

/**
 * 注册节点使用指南（内置节点启动期注册；业务扩展节点可在注册扩展时登记）
 *
 * @param guide 使用指南
 */
export const registerNodeGuide = (guide: NodeGuide): void => {
  guideRegistry.set(guide.type, guide);
};

/**
 * 查询节点使用指南
 *
 * @param type 节点类型
 * @returns 使用指南；未注册返回 undefined
 */
export const getNodeGuide = (type: string): NodeGuide | undefined => guideRegistry.get(type);

/**
 * 按节点元数据解析指南标题
 *
 * @param meta 节点元数据
 * @returns 显示名称
 */
export const guideTitle = (meta: DfNodeTypeMeta): string => meta.displayName || meta.type;
