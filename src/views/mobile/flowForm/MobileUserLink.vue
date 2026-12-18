<template>
  <van-popover
    v-if="userId"
    v-model:show="visible"
    trigger="click"
    :placement="placement"
    theme="light"
    :offset="[0, 8]"
    :show-arrow="true"
  >
    <template #reference>
      <span ref="linkRef" v-bind="$attrs" class="m-user-link">{{ name }}</span>
    </template>
    <div class="m-user-card">
      <div v-if="loading" class="m-user-card__tip">加载中...</div>
      <div v-else-if="!user" class="m-user-card__tip">暂无人员信息</div>
      <template v-else>
        <div class="m-user-card__header">
          <MobileUserAvatar :user-id="userId" :name="user.name" :size="44" />
          <div class="m-user-card__info">
            <div class="m-user-card__name">
              {{ user.name }}
              <span v-if="genderLabel" class="m-user-card__gender">{{ genderLabel }}</span>
            </div>
            <div class="m-user-card__account">{{ user.account }}</div>
          </div>
        </div>
        <div v-if="user.deptNames && user.deptNames.length" class="m-user-card__row">
          <span class="row-label">部门</span>{{ user.deptNames.join("、") }}
        </div>
        <div v-if="user.postNames && user.postNames.length" class="m-user-card__row">
          <span class="row-label">岗位</span>{{ user.postNames.join("、") }}
        </div>
      </template>
    </div>
  </van-popover>
  <span v-else v-bind="$attrs" class="m-user-link">{{ name }}</span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useUserProfile } from "@/hooks/useUserProfile";
import MobileUserAvatar from "./MobileUserAvatar.vue";

/**
 * 移动端人员链接：点击姓名原位弹出人员详情卡片。
 *
 * <p>与 PC 的 FlowUserLink 共用 useUserProfile 缓存，只是外壳换成 Vant，
 * 移动端不引入 Element Plus。userId 为空时退化为纯文本。</p>
 */
defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    /** 用户ID（为空时仅展示姓名，不可点击） */
    userId?: string;
    name: string;
  }>(),
  { userId: "" }
);

const visible = ref(false);

const { user, loading, ensure } = useUserProfile(() => props.userId);

type Placement = "top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end";

/** 浮层尺寸（卡片 234 含内边距，内容约占 180 高），用于判断贴边情况 */
const POPOVER_WIDTH = 234;
const POPOVER_HEIGHT = 180;
const VIEWPORT_GAP = 12;

const linkRef = ref<HTMLElement | null>(null);
const placement = ref<Placement>("bottom");

/**
 * 按姓名位置挑锚点：Vant 气泡默认以触发元素居中定位，姓名贴屏幕边缘时卡片会被裁掉；
 * 左右放不下改用 start/end 对齐，下方高度不足翻到上方。
 */
function resolvePlacement(): Placement {
  const el = linkRef.value;
  if (!el) return "bottom";
  const rect = el.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  let align = "";
  if (centerX - POPOVER_WIDTH / 2 < VIEWPORT_GAP) {
    align = "-start";
  } else if (window.innerWidth - (centerX + POPOVER_WIDTH / 2) < VIEWPORT_GAP) {
    align = "-end";
  }
  const vertical = rect.bottom + POPOVER_HEIGHT + VIEWPORT_GAP > window.innerHeight ? "top" : "bottom";
  return `${vertical}${align}` as Placement;
}

watch(visible, shown => {
  if (!shown) return;
  placement.value = resolvePlacement();
  void ensure();
});

const genderLabel = computed(() => {
  if (user.value?.gender === "MAN") return "男";
  if (user.value?.gender === "WOMAN") return "女";
  return "";
});
</script>

<style scoped lang="scss">
.m-user-link {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  color: var(--van-primary-color, #1989fa);
  text-overflow: ellipsis;
  vertical-align: bottom;
  white-space: nowrap;
  cursor: pointer;

  // 触屏无 hover，用按压反馈提示可点
  &:active {
    opacity: 0.6;
  }
}

.m-user-card {
  box-sizing: border-box;
  width: 234px;
  padding: 10px 12px;
  font-size: 13px;
  color: var(--van-text-color, #323233);

  &__tip {
    color: var(--van-text-color-2, #969799);
  }

  &__header {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  &__info {
    min-width: 0;
  }

  &__name {
    font-size: 15px;
    font-weight: 600;
    color: var(--van-text-color, #323233);
  }

  &__gender {
    margin-left: 5px;
    font-size: 12px;
    font-weight: 400;
    color: var(--van-text-color-2, #969799);
  }

  &__account {
    margin-top: 2px;
    font-size: 12px;
    color: var(--van-text-color-2, #969799);
    word-break: break-all;
  }

  &__row {
    display: flex;
    gap: 6px;
    margin-top: 8px;
    line-height: 1.6;
    color: var(--van-text-color-2, #646566);
    word-break: break-all;

    .row-label {
      flex: none;
      color: var(--van-text-color-3, #969799);
    }
  }
}
</style>
