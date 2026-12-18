<template>
  <div class="mine-page">
    <div class="mine-header">
      <button class="mine-header__avatar" type="button" @click="avatarSheetVisible = true">
        <MobileUserAvatar :name="info.name" :size="64" :user-id="info.avatar ? info.id : ''" :version="avatarVersion" />
        <span class="mine-header__camera">
          <van-icon name="photograph" />
        </span>
      </button>
      <div class="mine-header__meta">
        <div class="mine-header__name">{{ info.name || "—" }}</div>
        <div class="mine-header__account">{{ info.userName || "—" }}</div>
      </div>
    </div>
    <input ref="avatarInputRef" accept="image/*" class="mine-file" hidden type="file" @change="onAvatarChange" />

    <van-cell-group inset title="个人信息">
      <van-cell title="账号" :value="info.userName || '—'" />
      <van-cell title="姓名" :value="info.name || '—'" />
      <van-cell title="岗位" :value="info.postName || '—'" />
      <van-cell title="部门" :value="info.deptName || '—'" />
    </van-cell-group>

    <van-cell-group class="mine-menu" inset title="安全设置">
      <van-cell title="登录令牌">
        <template #value>
          <van-tag :type="info.totpBound ? 'success' : 'default'" plain>{{ info.totpBound ? "已绑定" : "未绑定" }}</van-tag>
        </template>
      </van-cell>
      <van-cell v-if="info.totpBound" center title="登录时验证令牌">
        <template #right-icon>
          <van-switch :loading="totpSwitchLoading" :model-value="totpLoginEnabled" size="20" @update:model-value="onTotpLoginSwitch" />
        </template>
      </van-cell>
      <van-cell v-if="info.totpBound" is-link title="解绑登录令牌" @click="openTotpDialog('unbind')" />
      <van-cell v-else is-link title="绑定登录令牌" @click="openTotpDialog('bind')" />
    </van-cell-group>

    <van-cell-group class="mine-menu" inset>
      <van-cell is-link title="修改密码" @click="pwdVisible = true" />
    </van-cell-group>

    <div class="mine-footer">
      <van-button block plain round type="danger" @click="onLogout">退出登录</van-button>
    </div>

    <van-action-sheet v-model:show="avatarSheetVisible" :actions="avatarActions" cancel-text="取消" close-on-click-action @select="onAvatarSelect" />

    <MobileAvatarCropper v-model:show="cropperVisible" :loading="cropperLoading" :src="cropperSrc" @confirm="onCropConfirm" />

    <MobileTotpDialog v-model:show="totpVisible" :mode="totpMode" @success="onTotpSuccess" />

    <van-popup v-model:show="pwdVisible" class="mine-pwd-popup" position="bottom" round @closed="resetPwdForm">
      <div class="mine-pwd">
        <div class="mine-pwd__title">修改密码</div>
        <van-form ref="pwdFormRef" @submit="onSubmitPwd">
          <van-field
            v-model="pwdForm.userName"
            autocomplete="username"
            class="mine-pwd__account"
            name="username"
            readonly
            type="text"
          />
          <van-cell-group inset>
            <van-field
              v-model="pwdForm.oldPwd"
              :rules="pwdRules.oldPwd"
              autocomplete="off"
              label="原密码"
              placeholder="请输入原密码"
              type="password"
            />
            <van-field
              v-model="pwdForm.newPwd"
              :rules="pwdRules.newPwd"
              autocomplete="new-password"
              label="新密码"
              placeholder="请输入新密码"
              type="password"
            />
            <van-field
              v-model="pwdForm.confirmPwd"
              :rules="pwdRules.confirmPwd"
              autocomplete="new-password"
              label="确认密码"
              placeholder="请再次输入新密码"
              type="password"
            />
          </van-cell-group>
          <div class="mine-pwd__actions">
            <van-button block :loading="submitting" native-type="submit" round type="primary">确认</van-button>
          </div>
        </van-form>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import Cookies from "js-cookie";
import { showConfirmDialog, showToast, type ActionSheetAction, type FieldRule, type FormInstance } from "vant";
import { authApi } from "@/api/modules/platform/auth";
import { userApi } from "@/api/modules/platform/user";
import { LOGIN_FLAG_COOKIE, LOGIN_URL } from "@/config";
import { usePageActivation } from "@/hooks/usePageActivation";
import { resetRouter } from "@/routers";
import { useUserStore } from "@/stores/modules/user";
import { rsaEncrypt } from "@/utils/encrypt";
import { containsWhitespace } from "@/utils/stringUtil";
import MobileUserAvatar from "@/views/mobile/flowForm/MobileUserAvatar.vue";
import MobileAvatarCropper from "./components/MobileAvatarCropper.vue";
import MobileTotpDialog from "./components/MobileTotpDialog.vue";

defineOptions({ name: "MobileMine" });

/** 个人信息：/user/info 返回账号、姓名、岗位、部门，id 用于头像 */
interface MineUserInfo extends UserInfo {
  id?: string;
}

/** 头像操作菜单项 */
interface AvatarAction {
  name: string;
  key: "change" | "delete";
  color?: string;
}

const router = useRouter();
const userStore = useUserStore();

const info = ref<MineUserInfo>({ userName: "", name: "" });
const pwdVisible = ref(false);
const submitting = ref(false);
const pwdForm = reactive({ userName: "", oldPwd: "", newPwd: "", confirmPwd: "" });
const pwdFormRef = ref<FormInstance>();

const avatarInputRef = ref<HTMLInputElement>();
const avatarSheetVisible = ref(false);
const cropperVisible = ref(false);
const cropperLoading = ref(false);
const cropperSrc = ref("");
/** 头像版本标记：换/删头像后递增，拼到头像 URL 上绕开浏览器缓存 */
const avatarVersion = ref(0);

const totpVisible = ref(false);
const totpMode = ref<"bind" | "unbind">("bind");
const totpSwitchLoading = ref(false);
const totpLoginEnabled = computed(() => info.value.totpLoginEnabled ?? true);

const avatarActions = computed<AvatarAction[]>(() => {
  const actions: AvatarAction[] = [{ name: "更换头像", key: "change" }];
  if (info.value.avatar) actions.push({ name: "删除头像", key: "delete", color: "#ee0a24" });
  return actions;
});

/** 校验规则与 PC 修改密码弹窗保持一致 */
const pwdRules: Record<"oldPwd" | "newPwd" | "confirmPwd", FieldRule[]> = {
  oldPwd: [
    { required: true, message: "原密码不能为空" },
    { validator: (value: string) => !containsWhitespace(value), message: "原密码不能包含空格" }
  ],
  newPwd: [
    { required: true, message: "新密码不能为空" },
    { validator: (value: string) => !containsWhitespace(value), message: "新密码不能包含空格" },
    { validator: (value: string) => value !== pwdForm.oldPwd, message: "新密码不能与旧密码一致" }
  ],
  confirmPwd: [
    { required: true, message: "确认密码不能为空" },
    { validator: (value: string) => !containsWhitespace(value), message: "确认密码不能包含空格" },
    { validator: (value: string) => value === pwdForm.newPwd, message: "两次输入的密码不一致" }
  ]
};

const loadInfo = async () => {
  const { data } = await userApi().getUserInfo();
  info.value = data;
  pwdForm.userName = data.userName || "";
  userStore.setUserInfo(data);
};

onMounted(() => {
  loadInfo();
});

// 切回页签时静默刷新：失败保留旧数据，不打断用户
usePageActivation(() => {
  loadInfo().catch(() => {});
});

const onAvatarSelect = (action: ActionSheetAction) => {
  if ((action as AvatarAction).key === "change") avatarInputRef.value?.click();
  else onDeleteAvatar();
};

const onAvatarChange = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    cropperSrc.value = String(ev.target?.result || "");
    if (cropperSrc.value) cropperVisible.value = true;
  };
  reader.onerror = () => showToast("图片读取失败，请重试");
  reader.readAsDataURL(file);
};

const onCropConfirm = async (blob: Blob) => {
  cropperLoading.value = true;
  try {
    await userApi().updateAvatar(new File([blob], "avatar.png", { type: "image/png" }));
    cropperVisible.value = false;
    await loadInfo();
    avatarVersion.value = Date.now();
    showToast("头像已更新");
  } finally {
    cropperLoading.value = false;
  }
};

const onDeleteAvatar = async () => {
  try {
    await showConfirmDialog({ title: "温馨提示", message: "确定要删除头像吗？" });
  } catch {
    return;
  }
  await userApi().updateAvatar(null);
  await loadInfo();
  avatarVersion.value = Date.now();
  showToast("头像已删除");
};

const openTotpDialog = (mode: "bind" | "unbind") => {
  totpMode.value = mode;
  totpVisible.value = true;
};

const onTotpSuccess = () => {
  loadInfo().catch(() => {});
};

const onTotpLoginSwitch = async (value: string | number | boolean) => {
  const enabled = value === true;
  const previous = info.value.totpLoginEnabled;
  info.value = { ...info.value, totpLoginEnabled: enabled };
  totpSwitchLoading.value = true;
  try {
    await authApi().totpLoginSwitch(enabled);
    showToast(enabled ? "已开启登录验证" : "已关闭登录验证");
  } catch {
    info.value = { ...info.value, totpLoginEnabled: previous };
  } finally {
    totpSwitchLoading.value = false;
  }
};

const resetPwdForm = () => {
  pwdForm.oldPwd = "";
  pwdForm.newPwd = "";
  pwdForm.confirmPwd = "";
  pwdFormRef.value?.resetValidation();
};

const onSubmitPwd = async () => {
  submitting.value = true;
  try {
    await userApi().updatePwd({ oldPwd: rsaEncrypt(pwdForm.oldPwd), newPwd: rsaEncrypt(pwdForm.newPwd) });
    pwdVisible.value = false;
    showToast("修改成功");
  } finally {
    submitting.value = false;
  }
};

const onLogout = async () => {
  try {
    await showConfirmDialog({ title: "温馨提示", message: "确定退出登录吗？" });
  } catch {
    return;
  }
  await authApi().logout();
  Cookies.remove(LOGIN_FLAG_COOKIE);
  resetRouter();
  await router.push(LOGIN_URL);
};
</script>

<style scoped lang="scss">
.mine-page {
  flex: 1;
  padding: 16px 0 24px;
  background: #f7f8fa;
}

.mine-header {
  display: flex;
  align-items: center;
  margin: 0 16px 12px;
  padding: 20px 16px;
  background: #fff;
  border-radius: 12px;
}

.mine-header__avatar {
  position: relative;
  flex: none;
  padding: 0;
  background: none;
  border: none;
}

.mine-header__camera {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  color: #fff;
  background: var(--van-primary-color, #1989fa);
  border: 2px solid #fff;
  border-radius: 50%;

  :deep(.van-icon) {
    font-size: 12px;
  }
}

.mine-file {
  display: none;
}

.mine-header__meta {
  min-width: 0;
  margin-left: 16px;
}

.mine-header__name {
  overflow: hidden;
  font-size: 18px;
  font-weight: 600;
  color: #323233;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mine-header__account {
  margin-top: 4px;
  font-size: 13px;
  color: #969799;
}

.mine-menu {
  margin-top: 12px;
}

.mine-footer {
  margin: 24px 16px 0;
}

.mine-pwd {
  padding: 20px 0 24px;
}

.mine-pwd__title {
  padding-bottom: 16px;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  color: #323233;
}

.mine-pwd__actions {
  margin: 24px 16px 0;
}

// 隐藏的账号字段：满足浏览器对密码表单附带 username 的无障碍要求
.mine-pwd__account {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
}
</style>