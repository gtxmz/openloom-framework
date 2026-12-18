import { defineStore } from "pinia";
import type { AuthState } from "@/stores/interface";
import { authApi } from "@/api/modules/platform/auth";
import { getAllBreadcrumbList, getFlatMenuList, getMenuList, getShowMenuList } from "@/utils";
import { useTabsStore } from "@/stores/modules/tabs";
import piniaPersistConfig from "@/stores/helper/persist";

export const useAuthStore = defineStore("openloom-auth", {
  state: (): AuthState => ({
    // 按钮权限列表
    authButtonList: [],
    // 菜单列表（不含按钮）
    authMenuList: [],
    // 所有的菜单按钮列表
    allList: [],
    isSuperAdmin: false
  }),
  getters: {
    // 按钮权限列表
    authButtonListGet: state => state.authButtonList,
    // 菜单权限列表 ==> 这里的菜单不含按钮
    authMenuListGet: state => state.authMenuList,
    // 菜单权限列表 ==> 左侧菜单栏渲染，需要剔除 isHide == true
    showMenuListGet: state => getShowMenuList(state.authMenuList),
    // 菜单权限列表 ==> 扁平化之后的一维数组菜单，主要用来添加动态路由
    flatMenuListGet: state => getFlatMenuList(state.authMenuList),
    // 递归处理后的所有面包屑导航列表
    breadcrumbListGet: state => getAllBreadcrumbList(state.authMenuList),
    //判断是否超级管理员
    superAdmin: state => state.isSuperAdmin
  },
  actions: {
    // Get AuthButtonList
    /*    async getAuthButtonList() {
      const { data } = await loginApi().getAuthButtonList();
      this.authButtonList = data;
      this.isSuperAdmin = data.isSuperAdmin;
    },*/
    async getMenuPerms() {
      const { data } = await authApi().getMenuPerms();
      this.allList = data.menuList;
      this.authMenuList = getMenuList(data.menuList);
      this.authButtonList = [];
      data.btnList.forEach(btn => {
        let list = btn.split(",");
        for (let b of list) {
          this.authButtonList.push(b);
        }
      });
      this.isSuperAdmin = data.isSuperAdmin;
      useTabsStore().resetIframeUrl();
    },
    clear() {
      this.authButtonList = [];
      this.authMenuList = [];
      this.allList = [];
      this.isSuperAdmin = false;
      useTabsStore().resetIframeUrl();
    }
    // Get AuthMenuList
    /*    async getAuthMenuList() {
      const { data } = await loginApi().getAuthMenuList();
      this.authMenuList = data;
    },*/
  },
  persist: piniaPersistConfig("auth")
});
