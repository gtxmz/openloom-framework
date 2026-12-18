<template>
  <!--标签页最大化时右上角的退出按钮 -->
  <Maximize v-show="maximize" />
  <el-main>
    <div
      v-show="route.meta.showUserInfo"
      v-waterMarker="{ text: userStore.userInfo.userName + ',' + userStore.userInfo.name, textColor: 'rgba(180, 180, 180, 0.6)' }"
      class="main-waterMarker"
    />
    <router-view v-slot="{ Component }">
      <transition appear mode="out-in" name="fade-transform">
        <keep-alive :include="keepAliveName">
          <component
            :is="createComponentWrapper(Component, route)"
            v-if="isRouterShow && !route.meta.isIframe"
            :key="route.fullPath"
          />
        </keep-alive>
      </transition>
    </router-view>
    <!-- keep-alive无法实现iframe的缓存，本项目的实现原理：将要访问的iframe的url纳入数组中，路由切换时通过v-show控制显示与隐藏，关闭页面的话在tabs.ts中会将该项删除 -->
    <IframeLink v-for="item in iframeUrlList" v-show="item.path === route.path" :key="item.path" :url="item.url" />
  </el-main>
  <el-footer v-show="footer">
    <Footer />
  </el-footer>
</template>

<script lang="ts" setup>
import { computed, h, onBeforeUnmount, ref, VNode, watch } from "vue";
import { storeToRefs } from "pinia";
import { useDebounceFn } from "@vueuse/core";
import { useGlobalStore } from "@/stores/modules/global";
import { useKeepAliveStore } from "@/stores/modules/keepAlive";
import Maximize from "./components/Maximize.vue";
import Footer from "@/layouts/pc/components/Footer/index.vue";
import { RouteLocationNormalizedLoadedGeneric, useRoute } from "vue-router";
import IframeLink from "@/layouts/pc/components/Main/components/IframeLink.vue";
import { useTabsStore } from "@/stores/modules/tabs";
import { useUserStore } from "@/stores/modules/user";
import { iframeUrl } from "@/stores/interface";

const userStore = useUserStore();
const route = useRoute();
const globalStore = useGlobalStore();
const { maximize, isCollapse, layout, footer } = storeToRefs(globalStore);
const tabStore = useTabsStore();
const keepAliveStore = useKeepAliveStore();
const { keepAliveName } = storeToRefs(keepAliveStore);
defineProps({
  isRouterShow: Boolean
});
const iframeUrlList = computed(() => tabStore.iframeUrlList as iframeUrl[]);

// 缓存到Map中，解决详情页 keep-alive 问题
interface Wrapper {
  name: string;
  render: () => VNode;
}

const wrapperMap = new Map<string, Wrapper>();

function createComponentWrapper(component: VNode, route: RouteLocationNormalizedLoadedGeneric) {
  if (!component) return;
  const wrapperName = route.fullPath;
  let wrapper = wrapperMap.get(wrapperName);
  if (!wrapper) {
    wrapper = { name: wrapperName, render: () => h(component) };
    wrapperMap.set(wrapperName, wrapper);
  }
  return h(wrapper);
}

// 监听路由的变化，若即将要访问的路由是iframe页面则将其添加到iframeUrlList中
watch(
  () => route.fullPath,
  () => {
    if (route.meta.isIframe && (route.meta.url || route.meta.reportUrl)) {
      //如果是报表则添加的url为空，在IframeLink组件中会自动获取单点登录地址
      tabStore.addIframeUrl({ url: route.meta.url ?? "", path: route.path } as iframeUrl);
    }
  },
  { immediate: true }
);
// 监听当前页面是否最大化，动态添加 class
watch(
  () => maximize.value,
  () => {
    const app = document.getElementById("app") as HTMLElement;
    if (maximize.value) app.classList.add("main-maximize");
    else app.classList.remove("main-maximize");
  },
  { immediate: true }
);

// 监听布局变化，在 body 上添加相对应的 layout class
watch(
  () => layout.value,
  () => {
    const body = document.body as HTMLElement;
    body.setAttribute("class", layout.value);
  },
  { immediate: true }
);

// 监听窗口大小变化，折叠侧边栏
const screenWidth = ref(0);
const listeningWindow = useDebounceFn(() => {
  screenWidth.value = document.body.clientWidth;
  if (!isCollapse.value && screenWidth.value < 1200) globalStore.setGlobalState("isCollapse", true);
  if (isCollapse.value && screenWidth.value > 1200) globalStore.setGlobalState("isCollapse", false);
}, 100);
window.addEventListener("resize", listeningWindow, false);
onBeforeUnmount(() => {
  window.removeEventListener("resize", listeningWindow);
});
</script>

<style lang="scss" scoped>
@use "./index.scss";
</style>
