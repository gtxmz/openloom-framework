<template>
  <el-popover
    v-if="userId"
    v-model:visible="visible"
    trigger="click"
    placement="bottom"
    :width="280"
    :persistent="false"
    @show="onShow"
  >
    <template #reference>
      <span class="user-link">{{ name }}</span>
    </template>
    <div class="user-card">
      <el-icon class="user-card__close" @click="visible = false"><Close /></el-icon>
      <div v-if="!user" class="user-card__loading">加载中...</div>
      <template v-else>
        <div class="user-card__header">
          <UserAvatar :user-id="userId" :name="user.name" :size="48" />
          <div class="user-card__info">
            <div class="user-card__name">
              {{ user.name }}
              <span v-if="genderLabel" class="user-card__gender">{{ genderLabel }}</span>
            </div>
            <div class="user-card__account">{{ user.account }}</div>
          </div>
        </div>
        <div v-if="user.deptNames && user.deptNames.length" class="user-card__row">
          <span class="row-label">部门</span>{{ user.deptNames.join("、") }}
        </div>
        <div v-if="user.postNames && user.postNames.length" class="user-card__row">
          <span class="row-label">岗位</span>{{ user.postNames.join("、") }}
        </div>
      </template>
    </div>
  </el-popover>
  <span v-else>{{ name }}</span>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Close } from "@element-plus/icons-vue";
import { useUserProfile } from "@/hooks/useUserProfile";
import UserAvatar from "@/components/UserAvatar.vue";

const props = defineProps<{
  /** 用户ID（为空时仅展示姓名，不可点击） */
  userId?: string;
  name: string;
}>();

const visible = ref(false);

const { user, ensure } = useUserProfile(() => props.userId);

const genderLabel = computed(() => {
  if (user.value?.gender === "MAN") return "男";
  if (user.value?.gender === "WOMAN") return "女";
  return "";
});

function onShow() {
  void ensure();
}
</script>

<style scoped lang="scss">
.user-link {
  cursor: pointer;

  &:hover {
    color: var(--el-color-primary);
    text-decoration: underline;
  }
}

.user-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;

  &__close {
    position: absolute;
    top: 0;
    right: 0;
    font-size: 14px;
    color: var(--el-text-color-secondary);
    cursor: pointer;

    &:hover {
      color: var(--el-color-primary);
    }
  }

  &__loading {
    color: var(--el-text-color-secondary);
  }

  &__header {
    display: flex;
    align-items: center;
    gap: 12px;
    /* 让开右上角关闭钮，长姓名不与它重叠 */
    padding-right: 20px;
  }

  &__info {
    min-width: 0;
  }

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__gender {
    margin-left: 6px;
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__account {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__row {
    display: flex;
    gap: 8px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
    word-break: break-all;

    .row-label {
      flex-shrink: 0;
      color: var(--el-text-color-secondary);
    }
  }
}
</style>
