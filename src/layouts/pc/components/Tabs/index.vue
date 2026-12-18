<template>
  <div class="tabs-box">
    <CollapseIcon id="collapseIcon" />
    <div class="tabs-menu">
      <el-tabs v-model="tabsMenuValue" type="card" @tab-click="tabClick" @tab-remove="tabRemove">
        <el-tab-pane v-for="item in tabsMenuList" :key="item.path" :closable="item.close" :label="item.title" :name="item.path">
          <template #label>
            <div style="display: flex; position: relative" @contextmenu.prevent="onContextmenu(item.path, $event)">
              <el-icon v-if="item.icon && tabsIcon" class="tabs-icon">
                <IconValue :icon="item.icon" />
              </el-icon>
              <span class="table-title">{{ item.title }}</span>
            </div>
          </template>
        </el-tab-pane>
      </el-tabs>
      <ContextMenu ref="contextmenuRef" :dropdown="state.dropdown" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import Sortable from "sortablejs";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useGlobalStore } from "@/stores/modules/global";
import { useTabsStore } from "@/stores/modules/tabs";
import { useAuthStore } from "@/stores/modules/auth";
import { TabPaneName, TabsPaneContext } from "element-plus";
import CollapseIcon from "./components/CollapseIcon.vue";
import ContextMenu from "./components/ContextMenu.vue";
import IconValue from "@/components/IconValue/index.vue";

const route = useRoute();
const router = useRouter();
const tabStore = useTabsStore();
const authStore = useAuthStore();
const globalStore = useGlobalStore();

const tabsMenuValue = ref(route.fullPath);
const tabsMenuList = computed(() => tabStore.tabsMenuList);
const tabsIcon = computed(() => globalStore.tabsIcon);
const contextmenuRef = ref();
onMounted(() => {
  tabsDrop();
  initTabs();
});
const state = reactive({
  dropdown: {
    x: 0,
    y: 0
  }
});
// 监听路由的变化（防止浏览器后退/前进不变化 tabsMenuValue）
watch(
  () => route.fullPath,
  () => {
    if (route.meta.isFull) return;
    tabsMenuValue.value = route.fullPath;
    const tabsParams = {
      icon: route.meta.icon as string,
      title: route.meta.title as string,
      path: route.fullPath,
      name: route.name as string,
      close: !route.meta.isAffix,
      isKeepAlive: route.meta.isKeepAlive as boolean,
      isAffix: route.meta.isAffix as boolean
    };
    tabStore.addTabs(tabsParams);
  },
  { immediate: true }
);
// 右键点击时：传 x,y 坐标值到子组件中（props）
const onContextmenu = (path: string, e: MouseEvent) => {
  const { clientX, clientY } = e;
  state.dropdown.x = clientX;
  state.dropdown.y = clientY;
  contextmenuRef.value.openContextmenu(path);
};

// 初始化需要固定的 tabs
const initTabs = () => {
  authStore.flatMenuListGet.forEach(item => {
    if (item.meta.isAffix && !item.meta.isHide && !item.meta.isFull) {
      const tabsParams = {
        icon: item.meta.icon,
        title: item.meta.title,
        path: item.path,
        name: item.name,
        close: !item.meta.isAffix,
        isKeepAlive: item.meta.isKeepAlive,
        isAffix: true
      };
      tabStore.addTabs(tabsParams);
    }
  });
};

// tabs 拖拽排序
const tabsDrop = () => {
  Sortable.create(document.querySelector(".el-tabs__nav") as HTMLElement, {
    draggable: ".el-tabs__item",
    animation: 300,
    onEnd({ newIndex, oldIndex }) {
      const tabsList = [...tabStore.tabsMenuList];
      const currRow = tabsList.splice(oldIndex as number, 1)[0];
      tabsList.splice(newIndex as number, 0, currRow);
      tabStore.setTabs(tabsList);
    }
  });
};

// Tab Click
const tabClick = async (tabItem: TabsPaneContext) => {
  const fullPath = tabItem.props.name as string;
  await router.push(fullPath);
  // 如果导航被 onBeforeRouteLeave 等守卫阻止（路由未变化），恢复标签栏选中状态
  if (route.fullPath !== tabsMenuValue.value) {
    tabsMenuValue.value = route.fullPath;
  }
};

// Remove Tab
const tabRemove = (fullPath: TabPaneName) => {
  tabStore.removeTabs(fullPath as string, fullPath === route.fullPath);
};
</script>

<style lang="scss" scoped>
@use "./index.scss";
</style>
