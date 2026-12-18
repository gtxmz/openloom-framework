<template>
  <el-dropdown trigger="click">
    <div class="avatar">
      <el-avatar
        :size="36"
        :src="avatarUrl"
        :style="{ '--el-avatar-bg-color': avatarUrl ? 'white' : primary, border: '1px solid rgba(0, 0, 0, 0.1)' }"
      >
        {{ avatarStr }}
      </el-avatar>
      <div class="user-name">
        {{ userStore.userInfo.userName + "(" + userStore.userInfo.name + ")" }}
      </div>
      <div class="caret">
        <Icon icon="ep:arrow-down" width="15" />
      </div>
    </div>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item @click="openDialog('infoRef')">
          <el-icon>
            <User />
          </el-icon>
          个人信息
        </el-dropdown-item>
        <el-dropdown-item @click="openDialog('openThemeDrawer')">
          <el-icon>
            <Brush />
          </el-icon>
          布局设置
        </el-dropdown-item>
        <el-dropdown-item @click="openDialog('passwordRef')">
          <el-icon>
            <Edit />
          </el-icon>
          修改密码
        </el-dropdown-item>
        <el-dropdown-item divided @click="logout">
          <el-icon>
            <SwitchButton />
          </el-icon>
          退出登录
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
  <!-- infoDialog -->
  <InfoDialog ref="infoRef" />
  <!-- passwordDialog -->
  <PasswordDialog ref="passwordRef" />
</template>

<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { computed, ref } from "vue";
import { LOGIN_URL, LOGIN_FLAG_COOKIE } from "@/config";
import { useRoute, useRouter } from "vue-router";
import { authApi } from "@/api/modules/platform/auth";
import { useUserStore } from "@/stores/modules/user";
import { ElMessage, ElMessageBox } from "element-plus";
import InfoDialog from "./InfoDialog.vue";
import PasswordDialog from "./PasswordDialog.vue";
import { resetRouter } from "@/routers";
import Cookies from "js-cookie";
import { Brush, Edit, SwitchButton, User } from "@element-plus/icons-vue";
import mittBus from "@/utils/mittBus";
import { Icon } from "@iconify/vue/dist/offline";
import { useGlobalStore } from "@/stores/modules/global";
import { storeToRefs } from "pinia";

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const globalStore = useGlobalStore();

const { primary } = storeToRefs(globalStore);

const avatarUrl = computed(() => (userStore.getUserInfo().avatar ? getEnv("VITE_API_URL") + "/user/getAvatar" : ""));

const avatarStr = computed(() => {
  let name = userStore.userInfo.name;
  return name?.length > 2 ? name?.slice(name.length - 2, name.length) : name || "";
});

// 退出登录
const logout = () => {
  ElMessageBox.confirm("您是否确认退出登录?", "温馨提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(async () => {
    // 执行退出登录接口
    await authApi().logout();
    // 清除登录态标记（token 为 HttpOnly，JS 删不掉，已由后端 signOut 清除）
    Cookies.remove(LOGIN_FLAG_COOKIE);
    resetRouter();
    // 重定向到登陆页
    let url = `${LOGIN_URL}?redirect=${route.path}&params=${JSON.stringify(route.query ? route.query : route.params)}`;
    await router.push(url);
    ElMessage.success("退出登录成功！");
  });
};

// 打开修改密码和个人信息弹窗
const infoRef = ref<InstanceType<typeof InfoDialog> | null>(null);
const passwordRef = ref<InstanceType<typeof PasswordDialog> | null>(null);
const openDialog = (ref: string) => {
  if (ref === "infoRef") infoRef.value?.openDialog();
  if (ref === "passwordRef") passwordRef.value?.openDialog();
  if (ref === "openThemeDrawer") mittBus.emit("openThemeDrawer");
};
</script>

<style lang="scss" scoped>
.avatar {
  height: calc(var(--layout-header-height) - 4px);
  display: inline-flex;
  align-items: center;
  cursor: pointer;

  .el-avatar {
    margin-right: 8px;
    flex-shrink: 0;
  }
  /*  .img {
      width: calc(var(--layout-header-height) - 4px);
      height: calc(var(--layout-header-height) - 4px);
      border-radius: 22%;
      overflow: hidden;
      margin-right: 10px;
      img {
        height: 100%;
        object-fit: contain;
      }
    }*/
  .user-name {
    white-space: nowrap;
    line-height: calc(var(--layout-header-height) - 4px);
  }

  .caret {
    width: 15px;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-left: 2px;
  }
}
</style>
