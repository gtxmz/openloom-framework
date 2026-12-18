/**
 * 设计器路由配置
 *
 * 本项目采用动态路由机制（后端返回菜单列表），路由由 initDynamicRouter 动态注册。
 * 因此此文件仅导出路由配置对象供参考，实际路由需通过后端菜单管理添加。
 *
 * 集成方式：
 * 1. 在后端菜单管理中添加菜单项：
 *    - 路径(path): /designer
 *    - 组件(component): /designer/index （对应 src/components/designer/index.vue）
 *    - 名称(title): 页面设计器
 *    - 图标(icon): ep:edit
 *    - 全屏显示(isFull): true（设计器建议全屏展示，不嵌套在layout内）
 *
 * 2. 若需要作为静态路由使用（不经过后端菜单），可将下方配置添加到
 *    src/routers/modules/staticRouter.ts 的 staticRouter[0].children 中，
 *    或作为顶级路由添加（全屏模式）。
 */

import type { RouteRecordRaw } from "vue-router";

/** 设计器路由配置（全屏模式，不嵌套在Layout内） */
export const designerRoute: RouteRecordRaw = {
  path: "/designer",
  name: "designer",
  component: () => import("@/components/designer/index.vue"),
  meta: {
    title: "页面设计器",
    icon: "ep:edit",
    isFull: true,
    isHide: false
  }
};

/** 设计器路由配置（嵌套在Layout内，非全屏模式） */
export const designerRouteNested: RouteRecordRaw = {
  path: "/designer",
  name: "designer",
  component: () => import("@/components/designer/index.vue"),
  meta: {
    title: "页面设计器",
    icon: "ep:edit",
    isFull: false,
    isHide: false
  }
};

export default designerRoute;
