<template>
  <div class="perm-tabs-wrapper">
    <el-tabs class="full-height" type="border-card">
      <el-tab-pane v-if="hasPerms(PERMS.PERM_USER_MENU)" class="full-height">
        <template #label>
          <span>用户 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 菜单</span>
        </template>
        <UserMenu :platform="platform" />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_MENU_USER)" class="full-height">
        <template #label>
          <span>菜单 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 用户</span>
        </template>
        <MenuUser :platform="platform" />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_USER_RES)" class="full-height">
        <template #label>
          <span>用户 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 资源</span>
        </template>
        <UserRes />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_RES_USER)" class="full-height">
        <template #label>
          <span>资源 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 用户</span>
        </template>
        <ResUser />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_USER_BIZ)" class="full-height">
        <template #label>
          <span>用户 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 业务</span>
        </template>
        <UserBiz />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_BIZ_USER)" class="full-height">
        <template #label>
          <span>业务 <Icon icon="mdi:arrow-right-bold" width="20" class="arrow-icon" /> 用户</span>
        </template>
        <BizUser />
      </el-tab-pane>
      <el-tab-pane v-if="hasPerms(PERMS.PERM_EXPORT)" class="full-height" lazy>
        <template #label>
          <span>权限导出</span>
        </template>
        <PermExport />
      </el-tab-pane>
    </el-tabs>
    <!-- 平台切换开关：开 = PC，关 = MOBILE（与菜单管理页逻辑一致，切换后延迟下发，避免动画卡顿） -->
    <el-tooltip
      :enterable="false"
      :content="localPlatform ? '当前电脑端，点击切换至移动端' : '当前移动端，点击切换至电脑端'"
      effect="dark"
      placement="top"
    >
      <el-switch
        :model-value="localPlatform"
        active-text="电脑端"
        inactive-text="移动端"
        class="platform-switch"
        inline-prompt
        @update:model-value="onPlatformUpdate"
        @change="handlePlatformChange"
      />
    </el-tooltip>
  </div>
</template>
<script setup lang="tsx">
import { ref } from "vue";
import UserMenu from "@/views/platform/perm/userMenu.vue";
import MenuUser from "@/views/platform/perm/menuUser.vue";
import UserRes from "@/views/platform/perm/userRes.vue";
import ResUser from "@/views/platform/perm/resUser.vue";
import UserBiz from "@/views/platform/perm/userBiz.vue";
import BizUser from "@/views/platform/perm/bizUser.vue";
import PermExport from "@/views/platform/perm/export.vue";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/offline";

// 开关 UI 状态：true = PC，false = MOBILE（独立于请求参数，保证切换动画即时流畅）
const localPlatform = ref(true);
// 实际下发给子组件的平台参数（仅影响菜单相关的两个页签，资源接口不支持 platform）
const platform = ref<"PC" | "MOBILE">("PC");
// el-switch 的 update:modelValue 事件类型为 SwitchValue（string | number | boolean），需显式转 boolean
const onPlatformUpdate = (val: boolean | string | number) => {
  localPlatform.value = !!val;
};
// 开关动画期间触发请求会占用主线程导致卡顿，故延迟到动画结束后再更新平台参数
let platformRefreshTimer: ReturnType<typeof setTimeout> | undefined;
const handlePlatformChange = (val: boolean | string | number) => {
  const next = val ? "PC" : "MOBILE";
  clearTimeout(platformRefreshTimer);
  platformRefreshTimer = setTimeout(() => {
    platform.value = next; // 动画播完后更新参数，子组件监听到变化自动刷新
  }, 350); // 与开关滑块动画时长（约 0.3s）一致，动画播完再请求
};
</script>
<style scoped lang="scss">
.perm-tabs-wrapper {
  position: relative;
  height: 100%;

  // 开关定位在 tabs 头部（border-card 头部高度约 40px）右上角，垂直居中对齐
  .platform-switch {
    position: absolute;
    top: 5px;
    right: 15px;
    z-index: 10;
    --el-switch-off-color: var(--el-color-success); // 关闭（MOBILE）状态用绿色，避免灰色像禁用状态
  }
}

.full-height {
  height: calc(100% - 2px);
}

:deep(.el-form-item--default) {
  margin-bottom: var(--element-spacing);
}

:deep(.el-form-item) {
  margin-bottom: var(--element-spacing);
}

.arrow-icon {
  vertical-align: middle;
}
</style>
