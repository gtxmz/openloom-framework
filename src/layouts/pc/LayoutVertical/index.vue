<!-- 纵向布局 -->
<template>
  <el-container class="layout">
    <el-aside>
      <div :style="{ width: isCollapse ? '65px' : menuWidth + 'px' }" class="aside-box">
        <div ref="logoRef" class="logo flx-center" :class="{ 'has-company': showCompanyName }">
          <img :alt="title" class="logo-img" :src="brandLogo" />
          <div v-show="!isCollapse" class="logo-info">
            <span ref="titleRef" class="logo-text">{{ title }}</span>
            <span v-if="companyName" ref="companyRef" class="logo-company">{{ companyName }}</span>
          </div>
        </div>
        <el-scrollbar>
          <el-menu
            :collapse="isCollapse"
            :collapse-transition="false"
            :default-active="activeMenu"
            :router="false"
            :unique-opened="accordion"
          >
            <SubMenu :menu-list="menuList" />
          </el-menu>
        </el-scrollbar>
        <WidthDragHandle v-if="!isCollapse" />
      </div>
    </el-aside>
    <el-container>
      <el-header>
        <!-- <ToolBarLeft /> -->
        <Tabs />
        <ToolBarRight />
      </el-header>
      <Main :is-router-show="isRouterShow" />
    </el-container>
  </el-container>
</template>

<script lang="ts" setup>
import { computed, provide, ref } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "@/stores/modules/auth";
import { useGlobalStore } from "@/stores/modules/global";
import Main from "@/layouts/pc/components/Main/index.vue";
import Tabs from "@/layouts/pc/components/Tabs/index.vue";
import ToolBarRight from "@/layouts/pc/components/Header/ToolBarRight.vue";
import SubMenu from "@/layouts/pc/components/Menu/SubMenu.vue";
import WidthDragHandle from "@/layouts/pc/components/Menu/WidthDragHandle.vue";
import defaultLogo from "@/assets/images/logo.svg";
import { getBrandLogo } from "@/config/brand";
import { useAutoFitText } from "@/hooks/useAutoFitText";

const route = useRoute();
const authStore = useAuthStore();
const globalStore = useGlobalStore();
const brandLogo = getBrandLogo() || defaultLogo;
const accordion = computed(() => globalStore.accordion);
const isCollapse = computed(() => globalStore.isCollapse);
const menuWidth = computed(() => globalStore.menuWidth ?? 210);
const menuList = computed(() => authStore.showMenuListGet);
const title = computed(() => globalStore.title);
// 公司/租户名称：折叠态只保留图标，不展示名称
const companyName = computed(() => globalStore.companyName);
const showCompanyName = computed(() => !isCollapse.value && !!companyName.value);
const activeMenu = computed(() => (route.meta.activeMenu ? route.meta.activeMenu : route.path) as string);
// 左上角名称区：宽度不足时系统名称与租户名称各自等比缩小字号
const logoRef = ref<HTMLElement>();
const titleRef = ref<HTMLElement>();
const companyRef = ref<HTMLElement>();
useAutoFitText(logoRef, [{ el: titleRef }, { el: companyRef }], () => [
  title.value,
  companyName.value,
  isCollapse.value,
  menuWidth.value
]);
const isRouterShow = ref(true);
const refreshCurrentPage = (val: boolean) => (isRouterShow.value = val);
provide("refresh", refreshCurrentPage);
</script>

<style lang="scss" scoped>
@use "./index.scss";
</style>
