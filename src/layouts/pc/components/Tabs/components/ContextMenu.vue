<template>
  <transition name="el-zoom-in-center">
    <div
      v-show="state.isShow"
      :key="Math.random()"
      class="el-dropdown__popper el-popper is-light is-pure custom-contextmenu"
      role="tooltip"
      data-popper-placement="bottom"
      :style="`top: ${dropdowns.y + 5}px;left: ${dropdowns.x}px;`"
    >
      <ul class="el-dropdown-menu">
        <li
          v-if="state.path === route.fullPath"
          :key="1"
          class="el-dropdown-menu__item"
          aria-disabled="false"
          tabindex="-1"
          @click="refresh"
        >
          <el-icon>
            <Refresh />
          </el-icon>
          刷新
        </li>
        <li
          v-if="state.path === route.fullPath"
          :key="2"
          class="el-dropdown-menu__item"
          aria-disabled="false"
          tabindex="-1"
          @click="maximize"
        >
          <el-icon>
            <FullScreen />
          </el-icon>
          最大化
        </li>
        <li :key="2" class="el-dropdown-menu__item" aria-disabled="false" tabindex="-1" @click="closeCurrentTab">
          <el-icon>
            <Remove />
          </el-icon>
          关闭当前
        </li>
        <li :key="2" class="el-dropdown-menu__item" aria-disabled="false" tabindex="-1" @click="closeLeftTab">
          <el-icon>
            <DArrowLeft />
          </el-icon>
          关闭左侧
        </li>
        <li :key="2" class="el-dropdown-menu__item" aria-disabled="false" tabindex="-1" @click="closeRightTab">
          <el-icon>
            <DArrowRight />
          </el-icon>
          关闭右侧
        </li>
        <li :key="2" class="el-dropdown-menu__item" aria-disabled="false" tabindex="-1" @click="closeOtherTab">
          <el-icon>
            <CircleClose />
          </el-icon>
          关闭其它
        </li>
        <li :key="2" class="el-dropdown-menu__item" aria-disabled="false" tabindex="-1" @click="closeAllTab">
          <el-icon>
            <FolderDelete />
          </el-icon>
          关闭所有
        </li>
      </ul>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, reactive } from "vue";
import { HOME_URL } from "@/config";
import { useTabsStore } from "@/stores/modules/tabs";
import { useGlobalStore } from "@/stores/modules/global";
import { useKeepAliveStore } from "@/stores/modules/keepAlive";
import { useRoute, useRouter } from "vue-router";
import mittBus from "@/utils/mittBus";
import { CircleClose, DArrowLeft, DArrowRight, FolderDelete, FullScreen, Remove } from "@element-plus/icons-vue";

const route = useRoute();
const router = useRouter();
const tabStore = useTabsStore();
const globalStore = useGlobalStore();
const keepAliveStore = useKeepAliveStore();

// 定义父组件传过来的值
const props = defineProps({
  dropdown: {
    type: Object,
    default: () => {
      return {
        x: 0,
        y: 0
      };
    }
  }
});
// 定义变量内容
const state = reactive({
  isShow: false,
  path: ""
});
// // 定义子组件向父组件传值/事件
// const emit = defineEmits(["currentContextmenuClick"]);
// // 当前项菜单点击
// const onCurrentContextmenuClick = (contextMenuClickId: number) => {
//   emit("currentContextmenuClick", Object.assign({}, { contextMenuClickId }, state.item));
// };
// refresh current page
const refreshCurrentPage: Function = inject("refresh") as Function;
const refresh = () => {
  setTimeout(() => {
    if (route.meta.url || route.meta.reportUrl) {
      //通知IframeLink组件刷新iframe
      mittBus.emit("refreshIframe", route.path);
    }
    route.meta.isKeepAlive && keepAliveStore.removeKeepAliveName(route.fullPath as string);
    refreshCurrentPage(false);
    nextTick(() => {
      route.meta.isKeepAlive && keepAliveStore.addKeepAliveName(route.fullPath as string);
      refreshCurrentPage(true);
    });
  }, 0);
};
mittBus.on("refreshCurrentPage", () => refresh());
// 父级传过来的坐标 x,y 值
const dropdowns = computed(() => {
  // 117 为 `Dropdown 下拉菜单` 的宽度
  if (props.dropdown.x + 117 > document.documentElement.clientWidth) {
    return {
      x: document.documentElement.clientWidth - 117 - 5,
      y: props.dropdown.y
    };
  } else {
    return props.dropdown;
  }
});
// maximize current page
const maximize = () => {
  globalStore.setGlobalState("maximize", true);
};

// Close Current
const closeCurrentTab = () => {
  if (route.meta.isAffix) return;
  tabStore.removeTabs(state.path);
};

// Close Left
const closeLeftTab = () => {
  tabStore.closeTabsOnSide(state.path, "left");
  if (state.path !== route.fullPath) {
    router.push(state.path);
  }
};

// Close Right
const closeRightTab = () => {
  tabStore.closeTabsOnSide(state.path, "right");
  if (state.path !== route.fullPath) {
    router.push(state.path);
  }
};

// Close Others
const closeOtherTab = () => {
  tabStore.closeMultipleTab(state.path);
  if (state.path !== route.fullPath) {
    router.push(state.path);
  }
};

// Close All
const closeAllTab = () => {
  tabStore.closeMultipleTab();
  router.push(HOME_URL);
};

// 打开右键菜单
const openContextmenu = (path: string) => {
  closeContextmenu();
  setTimeout(() => {
    state.isShow = true;
    state.path = path;
  }, 10);
};
// 关闭右键菜单
const closeContextmenu = () => {
  state.isShow = false;
};
// 监听页面监听进行右键菜单的关闭
onMounted(() => {
  document.body.addEventListener("click", closeContextmenu);
});
// 页面卸载时，移除右键菜单监听事件
onUnmounted(() => {
  document.body.removeEventListener("click", closeContextmenu);
});
// 暴露变量
defineExpose({
  openContextmenu
});
</script>

<style scoped lang="scss">
@use "../index.scss";
</style>
