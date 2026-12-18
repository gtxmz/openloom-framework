import { router } from "@/routers";
import { defineStore } from "pinia";
import { getUrlWithParams } from "@/utils";
import { useKeepAliveStore } from "./keepAlive";
import type { iframeUrl, TabsMenuProps, TabsState } from "@/stores/interface";
import { HOME_URL } from "@/config";
//import piniaPersistConfig from "@/stores/helper/persist";

/**
 * 页签关闭前检查守卫
 * key: 页签路径, value: 返回 Promise<boolean> 的处理函数（true=允许关闭, false=取消关闭）
 * 页面组件可通过 addBeforeCloseGuard / removeBeforeCloseGuard 注册/移除守卫
 */
const _beforeCloseGuards = new Map<string, () => Promise<boolean>>();

export const useTabsStore = defineStore("openloom-tabs", {
  state: (): TabsState => ({
    tabsMenuList: [],
    iframeUrlList: []
  }),
  actions: {
    addIframeUrl(url: iframeUrl) {
      if (this.iframeUrlList.filter((item: iframeUrl) => item.path === url.path).length === 0) {
        this.iframeUrlList.push(url);
      }
    },
    resetIframeUrl() {
      this.iframeUrlList = [];
    },
    // Add Tabs
    async addTabs(tabItem: TabsMenuProps) {
      if (this.tabsMenuList.every((item: TabsMenuProps) => item.path !== tabItem.path)) {
        if (tabItem.isAffix) {
          //需要固定的页签
          //是首页，则放到最前面
          if (tabItem.path === HOME_URL) {
            this.tabsMenuList.unshift(tabItem);
          } else {
            //不是首页则放到最后一个固定的页签后面
            let lastAffixIndex = 0;
            for (let i = 0; i < this.tabsMenuList.length; i++) {
              if (this.tabsMenuList[i].isAffix) {
                lastAffixIndex++;
              } else {
                break;
              }
            }
            this.tabsMenuList.splice(lastAffixIndex, 0, tabItem);
          }
        } else {
          this.tabsMenuList.push(tabItem);
        }
      }
      // add keepalive
      const keepAliveStore = useKeepAliveStore();
      if (!keepAliveStore.keepAliveName.includes(tabItem.name) && tabItem.isKeepAlive) {
        await keepAliveStore.addKeepAliveName(tabItem.path);
      }
    },
    /**
     * 注册页签关闭前检查守卫
     * @param path 页签路径
     * @param handler 返回 Promise<boolean>，true=允许关闭，false=取消关闭
     */
    addBeforeCloseGuard(path: string, handler: () => Promise<boolean>) {
      _beforeCloseGuards.set(path, handler);
    },
    /**
     * 移除页签关闭前检查守卫
     * @param path 页签路径
     */
    removeBeforeCloseGuard(path: string) {
      _beforeCloseGuards.delete(path);
    },
    /**
     * 检查指定页签是否允许关闭（触发守卫检查）
     * @param path 页签路径
     * @returns true=允许关闭，false=被守卫阻止
     */
    async _canCloseTab(path: string): Promise<boolean> {
      const guard = _beforeCloseGuards.get(path);
      if (guard) {
        return await guard();
      }
      return true;
    },
    // Remove Tabs
    async removeTabs(tabPath: string, isCurrent: boolean = true) {
      // 关闭前检查：守卫拒绝则取消关闭
      if (!(await this._canCloseTab(tabPath))) return;

      if (isCurrent) {
        const currentIndex = this.tabsMenuList.findIndex((item: TabsMenuProps) => item.path === tabPath);
        if (currentIndex !== -1) {
          const nextTab = this.tabsMenuList[currentIndex + 1] || this.tabsMenuList[currentIndex - 1];
          if (nextTab) router.push(nextTab.path);
        }
      }
      // remove keepalive
      const keepAliveStore = useKeepAliveStore();
      const tabItem = this.tabsMenuList.find((item: TabsMenuProps) => item.path === tabPath);
      tabItem?.isKeepAlive && (await keepAliveStore.removeKeepAliveName(tabItem.path));
      // set tabs
      this.tabsMenuList = this.tabsMenuList.filter((item: TabsMenuProps) => item.path !== tabPath);
      this.iframeUrlList = this.iframeUrlList.filter((item: iframeUrl) => item.path !== tabItem?.path);
    },
    // Close Tabs On Side
    async closeTabsOnSide(path: string, type: "left" | "right") {
      const currentIndex = this.tabsMenuList.findIndex((item: TabsMenuProps) => item.path === path);
      if (currentIndex !== -1) {
        const range = type === "left" ? [0, currentIndex] : [currentIndex + 1, this.tabsMenuList.length];
        // 收集需要关闭的页签，逐个检查守卫
        const tabsToClose: TabsMenuProps[] = [];
        this.tabsMenuList.forEach((item: TabsMenuProps, index: number) => {
          const shouldClose = index >= range[0] && index < range[1] && item.close;
          if (shouldClose) tabsToClose.push(item);
        });
        for (const tab of tabsToClose) {
          if (!(await this._canCloseTab(tab.path))) return; // 任一被拒绝则取消整个操作
        }
        this.tabsMenuList = this.tabsMenuList.filter((item: TabsMenuProps, index: number) => {
          const result = index < range[0] || index >= range[1] || !item.close;
          if (!result && this.iframeUrlList.filter((i: iframeUrl) => i.path === item.path).length > 0) {
            this.iframeUrlList = this.iframeUrlList.filter((i: iframeUrl) => i.path !== item.path);
          }
          return result;
        });
      }
      // set keepalive
      const keepAliveStore = useKeepAliveStore();
      const KeepAliveList: TabsMenuProps[] = this.tabsMenuList.filter((item: TabsMenuProps) => item.isKeepAlive);
      await keepAliveStore.setKeepAliveName(KeepAliveList.map(item => item.path));
    },
    // Close MultipleTab
    async closeMultipleTab(tabsMenuValue?: string) {
      // 收集需要关闭的页签，逐个检查守卫
      const tabsToClose: TabsMenuProps[] = [];
      this.tabsMenuList.forEach((item: TabsMenuProps) => {
        const shouldClose = item.path !== tabsMenuValue && item.close;
        if (shouldClose) tabsToClose.push(item);
      });
      for (const tab of tabsToClose) {
        if (!(await this._canCloseTab(tab.path))) return; // 任一被拒绝则取消整个操作
      }
      this.tabsMenuList = this.tabsMenuList.filter((item: TabsMenuProps) => {
        const result = item.path === tabsMenuValue || !item.close;
        if (!result && this.iframeUrlList.filter((i: iframeUrl) => i.path === item.path).length > 0) {
          this.iframeUrlList = this.iframeUrlList.filter((i: iframeUrl) => i.path !== item.path);
        }
        return result;
      });
      // set keepalive
      const keepAliveStore = useKeepAliveStore();
      const KeepAliveList: TabsMenuProps[] = this.tabsMenuList.filter((item: TabsMenuProps) => item.isKeepAlive);
      await keepAliveStore.setKeepAliveName(KeepAliveList.map(item => item.path));
    },
    // Set Tabs
    async setTabs(tabsMenuList: TabsMenuProps[]) {
      this.tabsMenuList = tabsMenuList;
    },
    // Set Tabs Title
    async setTabsTitle(title: string) {
      this.tabsMenuList.forEach((item: TabsMenuProps) => {
        if (item.path === getUrlWithParams()) item.title = title;
      });
    }
  }
  //, persist: piniaPersistConfig("tabs")
});
