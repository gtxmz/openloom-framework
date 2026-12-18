/**
 * 字段归父组件所有的容器类型：其 children 不作为独立表单字段
 * （dynamicRows/cardList 的子组件是列/字段定义，loopContainer 的子组件是循环模板，
 *   均不应收集到 formData，也不应各自参与字段级判定，一律继承容器字段的结果）
 */
export const FIELD_OWNED_CONTAINERS = new Set(["dynamicRows", "cardList", "loopContainer"]);

/**
 * 是否为「字段归父组件所有」的容器。
 *
 * 内置明细容器按 type 识别；在线组件无法预知 type，由元数据在拖入画布时把
 * props.__ownedTable 写进 defaultSchema（随页面持久化），因此判定只依赖 schema 自身，
 * 不依赖注册表加载时序。
 */
export function isFieldOwnedContainer(comp: { type: string; props?: Record<string, any> }): boolean {
  return FIELD_OWNED_CONTAINERS.has(comp.type) || comp.props?.__ownedTable === true;
}
