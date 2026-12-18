<template>
  <div class="user-info">
    <el-form label-width="80px">
      <!-- 头像区域 + 用户名/昵称，使用 flex 布局 -->
      <div class="avatar-row">
        <div class="avatar-info">
          <el-form-item label="用户名">
            <el-input v-model="userStore.userInfo.userName" disabled />
          </el-form-item>
          <el-form-item label="昵称">
            <el-input v-model="userStore.userInfo.name" disabled />
          </el-form-item>
        </div>
        <div class="avatar-col">
          <div class="avatar-wrapper" @click="onAvatarClick">
            <el-avatar
              :size="80"
              :src="avatarUrl"
              :style="{ '--el-avatar-bg-color': avatarUrl ? 'white' : primary, 'font-size': '30px' }"
            >
              {{ avatarStr }}
            </el-avatar>
            <div class="avatar-overlay">
              <el-icon :size="20"><Camera /></el-icon>
              <span>点击修改</span>
              <span v-if="userStore?.userInfo?.avatar" class="avatar-delete" @click.stop="deleteAvatar()">
                <el-icon :size="12"><Delete /></el-icon>
                删除头像
              </span>
            </div>
          </div>
          <input
            ref="avatarInputRef"
            accept=".jpeg,.jpg,.png,.gif,.bmp,.webp,.svg,.ico"
            hidden
            type="file"
            @change="onAvatarChange"
          />
        </div>
      </div>
      <el-row :gutter="20">
        <el-col :span="24">
          <el-form-item label="岗位">
            <el-input v-model="userStore.userInfo.postName" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="部门">
            <el-input v-model="userStore.userInfo.deptName" disabled />
          </el-form-item>
        </el-col>
      </el-row>
      <!-- 登录令牌（TOTP） -->
      <el-row :gutter="20">
        <el-col :span="24">
          <el-form-item label="TOTP令牌">
            <div class="totp-row">
              <el-tag :type="userStore.userInfo.totpBound ? 'success' : 'info'">
                {{ userStore.userInfo.totpBound ? "已绑定" : "未绑定" }}
              </el-tag>
              <template v-if="userStore.userInfo.totpBound">
                <span class="totp-switch-label">登录时验证令牌</span>
                <el-switch :loading="totpSwitchLoading" :model-value="totpLoginEnabled" @change="onTotpLoginSwitch" />
                <el-button plain size="small" type="danger" @click="openTotpDialog('unbind')">解绑</el-button>
              </template>
              <el-button v-else size="small" type="primary" @click="openTotpDialog('bind')">绑定令牌</el-button>
            </div>
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <AvatarCropper ref="avatarCropperRef" @confirm="onCropConfirm" />
    <TotpBindDialog ref="totpBindDialogRef" @success="onTotpChange" />
  </div>
</template>

<script lang="ts" setup>
import { getEnv } from "@/config/env";
import { computed, ref } from "vue";
import { Camera, Delete } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useUserStore } from "@/stores/modules/user";
import { userApi } from "@/api/modules/platform/user";
import { useGlobalStore } from "@/stores/modules/global";
import { storeToRefs } from "pinia";
import AvatarCropper from "@/components/Avatar/AvatarCropper.vue";
import { authApi } from "@/api/modules/platform/auth";
import TotpBindDialog from "./TotpBindDialog.vue";

const avatarInputRef = ref<HTMLInputElement>();
const avatarCropperRef = ref<InstanceType<typeof AvatarCropper>>();
const userStore = useUserStore();
const globalStore = useGlobalStore();
const totpBindDialogRef = ref<InstanceType<typeof TotpBindDialog>>();
const totpSwitchLoading = ref(false);

const { primary } = storeToRefs(globalStore);

const avatarUrl = computed(() => (userStore.getUserInfo().avatar ? getEnv("VITE_API_URL") + "/user/getAvatar" : ""));

const avatarStr = computed(() => {
  let name = userStore.userInfo.name;
  return name?.length > 2 ? name?.slice(name.length - 2, name.length) : name || "";
});

const onAvatarClick = () => {
  avatarInputRef.value?.click();
};

const deleteAvatar = async () => {
  ElMessageBox.confirm("确定要删除头像吗？", "提示", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(async () => {
      await userApi().updateAvatar(null);
      const { data: userInfo } = await userApi().getUserInfo();
      userStore.setUserInfo(userInfo);
      ElMessage.success("头像删除成功");
    })
    .catch(() => {});
};

const onAvatarChange = async (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  avatarCropperRef.value?.open(file);
  input.value = "";
};

const onCropConfirm = async () => {
  try {
    const { data: userInfo } = await userApi().getUserInfo();
    userStore.setUserInfo(userInfo);
  } catch {
    /* empty */
  }
};

// 打开登录令牌绑定/解绑对话框
const openTotpDialog = (mode: "bind" | "unbind") => {
  totpBindDialogRef.value?.openDialog(mode);
};

// 令牌绑定/解绑成功后刷新用户信息（totpBound 状态）
const onTotpChange = async () => {
  const { data: userInfo } = await userApi().getUserInfo();
  userStore.setUserInfo(userInfo);
};

// 登录验证开关状态（未绑定时无此值，默认 true 仅为展示口径）
const totpLoginEnabled = computed(() => userStore.userInfo.totpLoginEnabled ?? true);

// 切换登录验证开关（乐观更新，失败回滚）
const onTotpLoginSwitch = async (value: string | number | boolean) => {
  const enabled = value === true;
  const prev = userStore.userInfo.totpLoginEnabled;
  userStore.setUserInfo({ ...userStore.userInfo, totpLoginEnabled: enabled });
  totpSwitchLoading.value = true;
  try {
    await authApi().totpLoginSwitch(enabled);
    ElMessage.success(enabled ? "已开启登录验证" : "已关闭登录验证");
  } catch {
    userStore.setUserInfo({ ...userStore.userInfo, totpLoginEnabled: prev });
  } finally {
    totpSwitchLoading.value = false;
  }
};
</script>

<style lang="scss" scoped>
.user-info-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 12px;
}

.totp-row {
  display: flex;
  align-items: center;
  gap: 12px;

  .totp-switch-label {
    margin-left: 4px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.avatar-row {
  display: flex;
  gap: 20px;
  margin-bottom: 2px;
}

.avatar-col {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.avatar-wrapper {
  position: relative;
  display: inline-block;
  cursor: pointer;
  overflow: hidden;
  border-radius: 50%;
  line-height: 0;

  :deep(.el-avatar) {
    border: 1px solid rgba(0, 0, 0, 0.1);
  }

  .avatar-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: rgb(0 0 0 / 50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transition: opacity 0.3s;
    color: #fff;
    font-size: 12px;
    gap: 2px;

    .avatar-delete {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      margin-top: 8px;
      color: #ff6b6b;
      cursor: pointer;
      font-size: 11px;

      &:hover {
        color: #ff4444;
      }
    }
  }

  &:hover .avatar-overlay {
    opacity: 1;
  }
}
</style>
