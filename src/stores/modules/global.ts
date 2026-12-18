import { defineStore } from "pinia";
import type { GlobalState } from "@/stores/interface";
import { DEFAULT_PRIMARY } from "@/config";
import piniaPersistConfig from "@/stores/helper/persist";

type _DeepPartial<T> = {
  [K in keyof T]?: _DeepPartial<T[K]>;
};
export const useGlobalStore = defineStore("openloom-global", {
  // 修改默认值之后，需清除 localStorage 数据
  state: (): GlobalState => ({
    // 布局模式 (纵向：vertical | 分栏：columns)
    layout: "vertical",
    // element 组件大小
    assemblySize: "default",
    // 当前页面是否全屏
    maximize: false,
    // 主题颜色
    primary: DEFAULT_PRIMARY,
    // 深色模式
    isDark: false,
    // 灰色模式
    isGrey: false,
    // 色弱模式
    isWeak: false,
    // 侧边栏反转
    //asideInverted: false,
    // 头部反转
    //headerInverted: false,
    // 折叠菜单
    isCollapse: false,
    // 侧边栏菜单宽度（展开状态，可拖拽调节，默认 210px）
    menuWidth: 210,
    // 菜单手风琴
    accordion: true,
    // 页面水印
    //watermark: false,
    // // 面包屑导航
    // breadcrumb: true,
    // // 面包屑导航图标
    // breadcrumbIcon: true,
    // 标签页
    //tabs: true,
    // 标签页图标
    tabsIcon: true,
    // 页脚
    footer: false,
    title: "",
    // 公司/租户名称（参数配置开启显示时由 /auth/getTitle 下发，为空表示不显示）
    companyName: ""
  }),
  getters: {},
  actions: {
    // Set GlobalState
    setGlobalState<T extends keyof GlobalState>(arg1: T, arg2: _DeepPartial<GlobalState[T]>) {
      //...args: ObjToKeyValArray<GlobalState>) {
      this.$patch({ [arg1]: arg2 });
    }
  },
  persist: piniaPersistConfig("global")
});
