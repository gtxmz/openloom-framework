<!-- 分栏布局 -->
<template>
  <el-container class="layout">
    <div class="aside-split">
      <div class="logo flx-center">
        <img :alt="title" class="logo-img" :src="brandLogo" />
      </div>
      <el-scrollbar>
        <div class="split-list">
          <div
            v-for="item in menuList"
            :key="item.path"
            :class="{ 'split-active': splitActive === item.path || `/${splitActive.split('/')[1]}` === item.path }"
            class="split-item"
            @click="changeSubMenu(item)"
          >
            <el-icon>
              <IconValue :icon="item.meta.icon" />
            </el-icon>
            <span class="title">{{ item.meta.title }}</span>
          </div>
        </div>
      </el-scrollbar>
    </div>
    <el-aside :class="{ 'not-aside': !subMenuList.length }" :style="{ width: isCollapse ? '65px' : menuWidth + 'px' }">
      <div ref="logoRef" class="logo flx-center" :class="{ 'has-company': showCompanyName }">
        <div v-if="showCompanyName" class="logo-info">
          <span ref="titleRef" class="logo-text">{{ title }}</span>
          <span ref="companyRef" class="logo-company">{{ companyName }}</span>
        </div>
        <span v-else-if="subMenuList.length" ref="titleRef" class="logo-text">{{ isCollapse ? "G" : title }}</span>
      </div>
      <el-scrollbar>
        <el-menu
          :collapse="isCollapse"
          :collapse-transition="false"
          :default-active="activeMenu"
          :router="false"
          :unique-opened="accordion"
        >
          <SubMenu :menu-list="subMenuList" />
        </el-menu>
      </el-scrollbar>
      <WidthDragHandle v-if="!isCollapse && subMenuList.length" />
    </el-aside>
    <el-container>
      <el-header>
        <Tabs />
        <ToolBarRight />
      </el-header>
      <Main :is-router-show="isRouterShow" />
    </el-container>
  </el-container>
</template>

<script lang="ts" setup>
import { computed, provide, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/modules/auth";
import { useGlobalStore } from "@/stores/modules/global";
import Main from "@/layouts/pc/components/Main/index.vue";
import ToolBarRight from "@/layouts/pc/components/Header/ToolBarRight.vue";
import SubMenu from "@/layouts/pc/components/Menu/SubMenu.vue";
import WidthDragHandle from "@/layouts/pc/components/Menu/WidthDragHandle.vue";
import Tabs from "@/layouts/pc/components/Tabs/index.vue";
import IconValue from "@/components/IconValue/index.vue";
import defaultLogo from "@/assets/images/logo.svg";
import { getBrandLogo } from "@/config/brand";
import { useAutoFitText } from "@/hooks/useAutoFitText";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const globalStore = useGlobalStore();
const brandLogo = getBrandLogo() || defaultLogo;
const accordion = computed(() => globalStore.accordion);
const isCollapse = computed(() => globalStore.isCollapse);
const menuWidth = computed(() => globalStore.menuWidth ?? 210);
const menuList = computed(() => authStore.showMenuListGet);
const title = computed(() => globalStore.title);
const activeMenu = computed(() => (route.meta.activeMenu ? route.meta.activeMenu : route.path) as string);
const isRouterShow = ref(true);
const refreshCurrentPage = (val: boolean) => (isRouterShow.value = val);
provide("refresh", refreshCurrentPage);
const subMenuList = ref<Menu.MenuOptions[]>([]);
// 公司/租户名称：折叠态或无子菜单时维持原图标/单行名称展示
const companyName = computed(() => globalStore.companyName);
const showCompanyName = computed(() => !isCollapse.value && subMenuList.value.length > 0 && !!companyName.value);
// 左上角名称区：宽度不足时系统名称与租户名称各自等比缩小字号
const logoRef = ref<HTMLElement>();
const titleRef = ref<HTMLElement>();
const companyRef = ref<HTMLElement>();
useAutoFitText(logoRef, [{ el: titleRef }, { el: companyRef }], () => [
  title.value,
  companyName.value,
  isCollapse.value,
  menuWidth.value,
  subMenuList.value.length
]);
const splitActive = ref("");
watch(
  () => [menuList, route],
  () => {
    // 当前菜单没有数据直接 return
    if (!menuList.value.length) return;
    splitActive.value = route.path;
    const menuItem = menuList.value.filter((item: Menu.MenuOptions) => {
      return route.path === item.path || `/${route.path.split("/")[1]}` === item.path;
    });
    if (menuItem[0]?.children?.length) return (subMenuList.value = menuItem[0].children);
    subMenuList.value = [];
  },
  {
    deep: true,
    immediate: true
  }
);

// change SubMenu
const changeSubMenu = (item: Menu.MenuOptions) => {
  splitActive.value = item.path;
  if (item.children?.length) return (subMenuList.value = item.children);
  subMenuList.value = [];
  router.push(item.path);
};
</script>

<style lang="scss" scoped>
@use "./index.scss";

/*
:deep(.el-menu-item) {
  --el-menu-item-height: 45px;
  --el-menu-sub-item-height: 45px;
  --el-menu-base-level-padding: 15px;
  --el-menu-level-padding: 15px;
}

:deep(.el-sub-menu__title) {
  --el-menu-item-height: 45px;
  --el-menu-sub-item-height: 45px;
  --el-menu-base-level-padding: 15px;
  --el-menu-level-padding: 15px;
}*/
</style>
