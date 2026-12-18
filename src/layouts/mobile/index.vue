<template>
  <div class="mobile-layout">
    <div class="mobile-content-wrap">
      <div class="mobile-content">
        <router-view v-slot="{ Component, route }">
          <keep-alive :include="cachedRouteNames">
            <component :is="getWrapperComponent(Component, route)" :key="route.fullPath" />
          </keep-alive>
        </router-view>
      </div>
      <!-- 页签切换遮罩：覆盖路由加载到页面挂载的空档；放在滚动容器外避免随内容滚动偏移，也不遮挡底部页签栏 -->
      <div v-if="tabLoading" class="tab-loading">
        <van-loading size="24" vertical>加载中…</van-loading>
      </div>
    </div>
    <MobileTabBar v-if="tabItems.length && !hideTabBar" :tab-items="tabItems" @switch="onTabSwitch" />
  </div>
</template>

<script setup lang="ts">
import { computed, h, onUnmounted, ref, watch, type VNode } from "vue";
import { useRoute, useRouter, type RouteLocationNormalizedLoadedGeneric } from "vue-router";
import MobileTabBar from "./components/MobileTabBar.vue";
import { getMobileTabItems, getTabRootForPath } from "@/utils/mobileTabs";
import { providePageActivation } from "@/hooks/usePageActivation";

const router = useRouter();
const route = useRoute();

// 页签 = 权限过滤后的顶层移动端菜单（布局挂载前守卫已完成菜单初始化）
const tabItems = computed(() => getMobileTabItems());

// 详情类页面（流程详情等）隐藏页签，按全屏呈现，但保留布局实例以便返回时列表不重建
const hideTabBar = computed(() => !!route.meta.hideTabBar);

// Tab 根路由列表
const tabPaths = computed(() => tabItems.value.map(item => item.path));

// 真正挂载过的页签根：keep-alive 的 include 只是白名单（初始即含全部页签），不能代表实例已存在
const mountedTabPaths = new Set<string>();

// 子页缓存键：与 wrapper.name 同为 fullPath 口径
const cachedChildren = ref<string[]>([]);

// keep-alive include 需要数组类型：页签根跟随菜单响应式变化 + 访问过的子页
const cachedRouteNames = computed(() => [...tabPaths.value, ...cachedChildren.value]);

// Wrapper Map：每个路由对应一个唯一的 wrapper 组件
interface Wrapper {
  name: string;
  setup: () => void;
  render: () => VNode;
  mounted: () => void;
}
const wrapperMap = new Map<string, Wrapper>();

function getWrapperComponent(component: VNode | null, currentRoute: RouteLocationNormalizedLoadedGeneric) {
  if (!component) return null;
  const wrapperName = currentRoute.fullPath;
  let wrapper = wrapperMap.get(wrapperName);
  if (!wrapper) {
    wrapper = {
      name: wrapperName,
      // 页面重新可见信号必须在 wrapper 提供：它才是 keep-alive 的直接子组件，首次 activated 必然发生
      setup: () => {
        providePageActivation();
      },
      render: () => h(component),
      mounted: () => mountedTabPaths.add(wrapperName)
    };
    wrapperMap.set(wrapperName, wrapper);
  }
  return h(wrapper);
}

// 判断是否是 Tab 根路由
function isTabRoot(path: string): boolean {
  return tabPaths.value.includes(path);
}

/** 页签切换遮罩：延迟显示避免快速导航闪烁，展示后保证最短时长 */
const tabLoading = ref(false);
let showTimer: number | undefined;
let hideTimer: number | undefined;
let watchdogTimer: number | undefined;
/** 切换代次：快速连点时旧计时器不得关闭新遮罩 */
let switchToken = 0;
let shownAt = 0;

/** 点击页签：仅对从未挂载过的目标页签展示遮罩（实例已在 keep-alive 中时切换无等待） */
function onTabSwitch(path: string): void {
  if (path === route.path || mountedTabPaths.has(path)) return;
  const token = ++switchToken;
  window.clearTimeout(showTimer);
  window.clearTimeout(hideTimer);
  window.clearTimeout(watchdogTimer);
  showTimer = window.setTimeout(() => {
    if (token !== switchToken) return;
    tabLoading.value = true;
    shownAt = Date.now();
  }, 120);
  // 兜底：导航被拦截/异常时避免遮罩常驻
  watchdogTimer = window.setTimeout(stopTabLoading, 6000);
}

/** 结束切换遮罩（不足最短时长时补足后关闭） */
function stopTabLoading(): void {
  window.clearTimeout(showTimer);
  window.clearTimeout(watchdogTimer);
  if (!tabLoading.value) return;
  const token = switchToken;
  const wait = Math.max(0, 220 - (Date.now() - shownAt));
  hideTimer = window.setTimeout(() => {
    if (token === switchToken) tabLoading.value = false;
  }, wait);
}

// 菜单变化时清理失效的挂载记录与无归属子页缓存
watch(
  tabPaths,
  paths => {
    const validRoots = new Set(paths);
    [...mountedTabPaths].forEach(path => {
      if (!validRoots.has(path)) mountedTabPaths.delete(path);
    });
    cachedChildren.value = cachedChildren.value.filter(path => getTabRootForPath(path, paths) !== null);
  },
  { immediate: true }
);

// 路由守卫：管理子页缓存
const offAfterEach = router.afterEach((to, from) => {
  stopTabLoading();
  // 如果目标路由是 Tab 根，清除该 Tab 下所有子路由的缓存
  if (isTabRoot(to.path)) {
    cachedChildren.value = cachedChildren.value.filter(name => getTabRootForPath(name, tabPaths.value) !== to.path);
  }
  // 如果来源路由不是 Tab 根且不是目标路由，将其加入缓存（后退时可用）
  // 全屏详情页自身不缓存：再次进入需要重新拉取业务数据
  if (!isTabRoot(from.path) && from.path !== to.path && !from.meta.hideTabBar) {
    if (!cachedChildren.value.includes(from.fullPath)) cachedChildren.value.push(from.fullPath);
  }
});
const offOnError = router.onError(() => stopTabLoading());

onUnmounted(() => {
  offAfterEach();
  offOnError();
  window.clearTimeout(showTimer);
  window.clearTimeout(hideTimer);
  window.clearTimeout(watchdogTimer);
});
</script>

<style scoped lang="scss">
.mobile-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

// 内容区外层：为切换遮罩提供定位上下文（遮罩放进滚动容器会随内容滚动偏移）
.mobile-content-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

// 内容区内部滚动：标签栏作为流内底部块级元素常驻，不遮挡内容
// 同时作为 flex 列容器：让页面容器（PageRenderer wrapper）以 flex 撑满可视区，
// 不依赖 min-height:100% 的百分比高度解析（部分移动端浏览器对 flex 项的百分比解析不可靠）
.mobile-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
}

// 切换遮罩：与页面首屏 loading 同款式，遮罩退场后由页内 loading 自然接续
.tab-loading {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  color: #969799;
}
</style>
