<template>
  <el-avatar
    class="user-avatar"
    :size="size"
    :src="showImage ? avatarUrl : undefined"
    :style="{ '--el-avatar-bg-color': showImage ? 'white' : primary }"
    @error="failed = true"
  >
    {{ text }}
  </el-avatar>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";
import { getEnv } from "@/config/env";
import { useGlobalStore } from "@/stores/modules/global";

const props = withDefaults(
  defineProps<{
    /** 用户ID（无 ID 时直接显示姓名文字色块） */
    userId?: string;
    /** 姓名（无图时取后两位作为兜底文字，与首页头像同规则） */
    name?: string;
    /** 头像尺寸（px） */
    size?: number;
  }>(),
  { userId: "", name: "", size: 36 }
);

const { primary } = storeToRefs(useGlobalStore());

/** 头像图加载失败标记：失败后退回文字色块（记录行无 avatar 元数据，需探测式加载） */
const failed = ref(false);

/** 无图兜底文字：姓名后两位（不足两位取全名），与首页右上角头像展示规则一致 */
const text = computed(() => {
  const name = (props.name || "").trim();
  return name.length > 2 ? name.slice(name.length - 2, name.length) : name;
});

const avatarUrl = computed(() => (props.userId ? `${getEnv("VITE_API_URL")}/user/getAvatar?userId=${props.userId}` : ""));

const showImage = computed(() => !!avatarUrl.value && !failed.value);
</script>

<style scoped>
.user-avatar {
  flex-shrink: 0;
  border: 1px solid rgba(0, 0, 0, 0.1);
}
</style>
