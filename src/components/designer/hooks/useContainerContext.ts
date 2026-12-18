import type { InjectionKey, Ref } from "vue";

/**
 * 容器组件 ID 注入键
 * 由「在自身插槽中渲染子组件」的容器渲染器 provide（值为容器自身 schema.id 的 ref），
 * ComponentRenderer inject 后写入事件上下文的 containerComponentId。
 *
 * 用途：插槽内预置/拖入的子组件需要在事件代码中调用容器方法（如
 * api.callMethod(containerComponentId, "openCreateForm")），而容器 ID 在拖拽生成时才确定，
 * 无法写死在子组件的事件代码里。
 */
export const CONTAINER_COMPONENT_ID_KEY: InjectionKey<Ref<string>> = Symbol("designerContainerComponentId");
