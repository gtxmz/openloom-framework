/**
 * 在线组件示例类型
 * 每个示例一个模块，源码按需动态加载；列表与下拉只消费 `ONLINE_COMP_EXAMPLE_META`。
 */

/** 示例适用平台：all=双端，pc=仅 PC，mobile=仅移动端 */
export type ExamplePlatform = "all" | "pc" | "mobile";

export interface OnlineCompExample {
  /** 示例标识（下拉与弹窗的稳定 key，不参与组件编码） */
  key: string;
  /** 组件名称（写入物料 name） */
  name: string;
  /** 组件编码（写入物料 code，type = x-online-{code}） */
  code: string;
  /** 示例说明 */
  description: string;
  /** 元数据 JSON 文本（与编辑页 meta 编辑器同形态） */
  meta: string;
  /** PC 端源码 */
  sourcePc: string;
  /** 移动端源码（空串表示未提供该端产物） */
  sourceMobile: string;
}

/** 示例元信息（不含源码） */
export interface OnlineCompExampleMeta {
  key: string;
  name: string;
  code: string;
  description: string;
  /** 与元数据 platform 同口径：all 对应 ["pc","mobile"] */
  platform: ExamplePlatform;
}
