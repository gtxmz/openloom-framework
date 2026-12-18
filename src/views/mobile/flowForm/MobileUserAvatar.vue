<template>
  <div class="m-user-avatar" :class="{ 'is-fallback': !showImage }" :style="rootStyle">
    <img v-if="showImage" :src="avatarUrl" alt="" @error="failed = true" />
    <span v-else class="m-user-avatar__text">{{ text }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { getEnv } from "@/config/env";

/**
 * 移动端人员头像。
 *
 * <p>有头像图时白底展示，加载失败退回姓名后两位色块，展示规则与 PC 的 UserAvatar 一致；
 * 但 PC 版基于 el-avatar，移动端不引入 Element Plus，故单独实现。</p>
 */
const props = withDefaults(
  defineProps<{
    /** 用户ID（无 ID 时直接显示姓名文字色块） */
    userId?: string;
    /** 姓名（无图时取后两位作为兜底文字） */
    name?: string;
    /** 头像尺寸（px） */
    size?: number;
    /** 头像版本标记：换头像后传入新值，拼到 URL 上绕开浏览器缓存 */
    version?: string | number;
  }>(),
  { userId: "", name: "", size: 32, version: "" }
);

/** 头像图加载失败标记：失败后退回文字色块 */
const failed = ref(false);

const avatarUrl = computed(() => {
  if (!props.userId) return "";
  const versionPart = props.version ? `&v=${props.version}` : "";
  return `${getEnv("VITE_API_URL")}/user/getAvatar?userId=${props.userId}${versionPart}`;
});

watch(
  () => `${props.userId}|${props.version}`,
  () => {
    failed.value = false;
  }
);

const showImage = computed(() => !!avatarUrl.value && !failed.value);

const text = computed(() => {
  const name = (props.name || "").trim();
  return name.length > 2 ? name.slice(-2) : name;
});

const rootStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.max(12, Math.round(props.size * 0.32))}px`
}));
</script>

<style scoped lang="scss">
.m-user-avatar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #fff;
  border: 1px solid rgb(0 0 0 / 10%);
  border-radius: 50%;

  &.is-fallback {
    background: var(--van-primary-color, #1989fa);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &__text {
    color: #fff;
  }
}
</style>
