import type { RouteRecordRaw } from "vue-router";
import { HOME_URL, LOGIN_URL } from "@/config";
import { isMobileBrowser } from "@/utils/browser.ts";
import { MOBILE_NO_PERMISSION_PATH } from "@/utils/mobileTabs";

/**
 * errorRouter (错误页面路由)
 */
const errorRouter = [
  {
    path: "/403",
    name: "/403",
    component: () =>
      isMobileBrowser() ? import("@/components/ErrorMessage/403mobile.vue") : import("@/components/ErrorMessage/403.vue"),
    meta: {
      title: "403页面",
      icon: "ep:warning"
    }
  },
  {
    path: "/404",
    name: "/404",
    component: () =>
      isMobileBrowser() ? import("@/components/ErrorMessage/404mobile.vue") : import("@/components/ErrorMessage/404.vue"),
    meta: {
      title: "404页面",
      icon: "ep:warning"
    }
  },
  {
    path: "/500",
    name: "/500",
    component: () =>
      isMobileBrowser() ? import("@/components/ErrorMessage/500mobile.vue") : import("@/components/ErrorMessage/500.vue"),
    meta: {
      title: "500页面",
      icon: "ep:warning"
    }
  },
  {
    path: "/:pathMatch(.*)*",
    component: () =>
      isMobileBrowser() ? import("@/components/ErrorMessage/404mobile.vue") : import("@/components/ErrorMessage/404.vue"), //import("@/layouts/TreeFilterTab.vue"),
    meta: {
      title: "未找到",
      icon: "ep:warning",
      hidden: true
    }
  }
];

/**
 * staticPCRouter (PC端静态路由)
 */
export const staticPCRouter: RouteRecordRaw[] = [
  {
    path: "/",
    name: "/",
    redirect: () => HOME_URL,
    component: () => import("@/layouts/pc/index.vue"),
    children: [
      ...errorRouter,
      {
        path: "/system/task/log/id/:jobId(\\d+)",
        name: "/system/task/log/id",
        component: () => import("@/views/system/task/log.vue"),
        meta: { title: "任务日志", activeMenu: "/system/task", isKeepAlive: true, icon: "ep:clock" }
      },
      {
        path: "/system/task/log/name/:jobName(.+)",
        name: "/system/task/log/name",
        component: () => import("@/views/system/task/log.vue"),
        meta: { title: "任务日志", activeMenu: "/system/task", isKeepAlive: true, icon: "ep:clock" }
      },
      {
        path: "/platform/role/id/:roleId(\\d+)",
        name: "/platform/role/id",
        component: () => import("@/views/platform/role/roleUser.vue"),
        meta: { title: "角色用户", activeMenu: "/platform/role", isKeepAlive: true, icon: "carbon:user-role" }
      },
      {
        path: "/system/dyapi/add",
        name: "/system/dyapi/add",
        component: () => import("@/views/system/dyapi/dyApiEdit.vue"),
        meta: { title: "新增动态接口", activeMenu: "/system/dyapi", isKeepAlive: true, icon: "carbon:network-interface" }
      },
      {
        path: "/system/dyapi/edit/:id(\\d+)",
        name: "/system/dyapi/edit",
        component: () => import("@/views/system/dyapi/dyApiEdit.vue"),
        meta: { title: "编辑动态接口", activeMenu: "/system/dyapi", isKeepAlive: true, icon: "carbon:network-interface" }
      },
      {
        // 数据流记录：接口行 / 任务行跳转，按 ownerType/ownerId 过滤
        path: "/system/dyapi/run",
        name: "/system/dyapi/run",
        component: () => import("@/views/system/dyapi/run/index.vue"),
        meta: { title: "数据流记录", activeMenu: "/system/dyapi", isKeepAlive: true, icon: "carbon:flow" }
      },
      {
        // 流程运行详情：执行链路画布 + 日志/统计/变量
        path: "/system/dyapi/run/:runId(\\d+)",
        name: "/system/dyapi/run/detail",
        component: () => import("@/views/system/dyapi/run/detail.vue"),
        meta: { title: "运行详情", activeMenu: "/system/dyapi/run", isKeepAlive: true, icon: "carbon:flow" }
      },
      {
        path: "/system/mcp/add",
        name: "/system/mcp/add",
        component: () => import("@/views/system/mcp/mcpEdit.vue"),
        meta: { title: "新增 MCP 服务", activeMenu: "/system/mcp", isKeepAlive: true, icon: "carbon:cloud-service-management" }
      },
      {
        path: "/system/mcp/edit/:id(\\d+)",
        name: "/system/mcp/edit",
        component: () => import("@/views/system/mcp/mcpEdit.vue"),
        meta: { title: "编辑 MCP 服务", activeMenu: "/system/mcp", isKeepAlive: true, icon: "carbon:cloud-service-management" }
      },
      {
        path: "/system/dyPage/edit/:dyPageId(\\d+)",
        name: "/system/dyPage/edit",
        component: () => import("@/views/system/dypage/dypageDesign.vue"),
        meta: { title: "编辑动态页面", activeMenu: "/system/dyPage", isKeepAlive: true, icon: "mdi:view-grid-outline" }
      },
      {
        path: "/system/dyPage/add/:platform(.+)",
        name: "/system/dyPage/add",
        component: () => import("@/views/system/dypage/dypageDesign.vue"),
        meta: { title: "新增动态页面", activeMenu: "/system/dyPage", isKeepAlive: true, icon: "mdi:view-grid-outline" }
      },
      {
        path: "/system/dyPage/add/:dyParentId(\\d+)/:platform(.+)",
        name: "/system/dyPage/addWithId",
        component: () => import("@/views/system/dypage/dypageDesign.vue"),
        meta: { title: "新增动态页面", activeMenu: "/system/dyPage", isKeepAlive: true, icon: "mdi:view-grid-outline" }
      },
      {
        path: "/system/onlineComp/add",
        name: "/system/onlineComp/add",
        component: () => import("@/views/system/onlineComp/edit.vue"),
        meta: { title: "新增在线组件", activeMenu: "/system/onlineComp", isKeepAlive: true, icon: "mdi:puzzle-outline" }
      },
      {
        path: "/system/onlineComp/edit/:id(\\d+)",
        name: "/system/onlineComp/edit",
        component: () => import("@/views/system/onlineComp/edit.vue"),
        meta: { title: "编辑在线组件", activeMenu: "/system/onlineComp", isKeepAlive: true, icon: "mdi:puzzle-outline" }
      },
      {
        path: "/bizModel/design/:id(.+)",
        name: "/bizModel/design",
        component: () => import("@/views/system/BizModule/design.vue"),
        meta: { title: "业务设计", activeMenu: "/bizModel", isKeepAlive: true, icon: "mdi:view-grid-outline" }
      },
      {
        // 公告查看页：静态路由，所有登录用户可访问（无权限标识），左侧导航不展示，激活态高亮首页
        path: "/notice/announcement",
        name: "/notice/announcement",
        component: () => import("@/views/platform/notice/myAnnouncement.vue"),
        meta: { title: "公告", activeMenu: "/home/index", isKeepAlive: true, icon: "ep:bell" }
      },
      {
        // 消息查看页：同公告页，独立路由与缓存实例，铃铛按当前分组跳转
        path: "/notice/message",
        name: "/notice/message",
        component: () => import("@/views/platform/notice/myMessage.vue"),
        meta: { title: "消息", activeMenu: "/home/index", isKeepAlive: true, icon: "ep:message" }
      },
      {
        // 旧通知查看页已拆分为公告/消息两页，重定向到公告页避免旧链接失效
        path: "/notice/view",
        redirect: "/notice/announcement"
      },
      {
        // 流程中心「查看全部」详情页（layout 内）：URL 带 tab 参数（todo/done/cc/overdue/mine）固定数据源
        path: "/flowCenterDetail",
        name: "/flowCenterDetail",
        component: () => import("@/views/system/BizModule/flowCenterDetail/index.vue"),
        meta: {
          title: "事宜详情"
        }
      }
    ]
  },
  {
    path: LOGIN_URL,
    name: LOGIN_URL,
    component: () => import("@/views/login/index.vue"),
    meta: {
      title: "登录"
    }
  },
  {
    path: "/page",
    name: "/page",
    component: () => import("@/layouts/pc/components/Main/components/DynamicPage.vue"),
    meta: {
      title: "动态页面"
    }
  },
  {
    path: "/page/:id(.+)",
    name: "/page/id",
    component: () => import("@/views/system/dypage/DynamicPage.vue"),
    meta: {
      title: "动态页面"
    }
  },
  {
    // 业务表单页（无 layout）：业务列表新增/编辑入口与流程实例统一入口；实例入口只认 query.instanceId，审批/查看由服务端判定
    path: "/bizForm",
    name: "/bizForm",
    component: () => import("@/views/system/BizModule/bizFormPage.vue"),
    meta: {
      title: "业务表单"
    }
  }
];

/**
 * staticMobileRouter (移动端静态路由)
 */
export const staticMobileRouter: RouteRecordRaw[] = [
  {
    path: LOGIN_URL,
    name: LOGIN_URL,
    component: () => import("@/views/login/mobileLogin.vue"),
    meta: { title: "登录" }
  },
  {
    // 分享页匿名访问入口：移动端与PC端同一动态页面渲染组件（无layout），此前缺失导致手机打开分享地址404
    path: "/page/:id(.+)",
    name: "/page/id",
    component: () => import("@/views/system/dypage/DynamicPage.vue"),
    meta: { title: "动态页面" }
  },
  {
    // 业务表单/流程处理页：移动端全屏无 layout，实例入口只认 query.instanceId，审批/查看由服务端判定（同 PC 端页面组件）
    path: "/bizForm",
    name: "/bizForm",
    component: () => import("@/views/system/BizModule/bizFormPage.vue"),
    meta: { title: "业务表单" }
  },
  {
    path: "/",
    name: "/",
    component: () => import("@/layouts/mobile/index.vue"),
    children: [
      {
        // 无移动端菜单权限时的落地页：保留登录态，仅提示联系管理员
        path: MOBILE_NO_PERMISSION_PATH,
        name: MOBILE_NO_PERMISSION_PATH,
        component: () => import("@/components/ErrorMessage/NoPermissionMobile.vue"),
        meta: { title: "暂无权限", icon: "ep:warning" }
      },
      {
        // 移动端流程详情/办理页（Vant 外壳）：挂在布局内以复用布局的 keep-alive，
        // 返回时列表页保留筛选与滚动状态；hideTabBar 让页面仍按全屏呈现，
        // 该页自身不进缓存（不同任务/再次进入都要重新拉取数据）
        path: "mobileFlowForm",
        name: "/mobileFlowForm",
        component: () => import("@/views/mobile/flowForm/index.vue"),
        meta: { title: "流程详情", hideTabBar: true }
      },
      {
        // 移动端通知详情页：全屏呈现隐藏页签，该页自身不进缓存（每次进入都重新拉取，打开即由后端标已读）
        path: "mobile/message/detail",
        name: "/mobile/message/detail",
        component: () => import("@/views/mobile/message/NoticeDetail.vue"),
        meta: { title: "通知详情", hideTabBar: true }
      },
      ...errorRouter
    ]
  }
];
