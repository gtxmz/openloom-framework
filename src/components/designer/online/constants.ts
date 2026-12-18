/**
 * 在线组件共享常量
 * 在线组件由系统页面在线编写 SFC、保存时编译产物入库，运行时按 type 加载产物渲染。
 */

/** 在线组件 type 前缀：type = `${ONLINE_TYPE_PREFIX}${code}` */
export const ONLINE_TYPE_PREFIX = "x-online-";

/** 在线组件在物料面板中的默认分组 */
export const ONLINE_COMPONENT_GROUP = "在线组件";

/** 是否为在线组件 type */
export function isOnlineComponentType(type: string | undefined | null): boolean {
  return !!type && type.startsWith(ONLINE_TYPE_PREFIX);
}

/** 从在线组件 type 取出编码 */
export function getOnlineComponentCode(type: string): string {
  return type.startsWith(ONLINE_TYPE_PREFIX) ? type.slice(ONLINE_TYPE_PREFIX.length) : type;
}

/** 构造在线组件 type */
export function buildOnlineComponentType(code: string): string {
  return `${ONLINE_TYPE_PREFIX}${code}`;
}
