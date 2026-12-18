import { getCurrentInstance, type Component } from "vue";

/**
 * 取宿主应用注册的 ElTooltip，未注册时返回 null。
 *
 * <p>节点组件由 PC 设计器与移动端只读画布共用，而移动端不引入 Element Plus。
 * 模板里直接写 <el-tooltip> 会在移动端触发 "Failed to resolve component: el-tooltip"
 * 警告；改为按宿主组件表判断后再用 <component :is> 渲染，移动端即自动降级为纯文本。</p>
 *
 * @returns ElTooltip 组件；宿主未注册（移动端）时为 null
 */
export const getOptionalTooltip = (): Component | null =>
  ((getCurrentInstance()?.appContext.components?.ElTooltip as Component | undefined) ?? null);
