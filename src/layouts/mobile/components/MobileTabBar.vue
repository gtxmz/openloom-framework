<template>
  <!-- 不使用 fixed/placeholder：标签栏作为移动布局中的流内底部块级元素，常驻占据真实空间，内容区在上方滚动，永不遮挡内容 -->
  <van-tabbar v-model="active" border safe-area-inset-bottom @change="onChange">
    <van-tabbar-item v-for="item in tabItems" :key="item.path">
      <template #icon>
        <IconValue :icon="item.icon" :size="22" />
      </template>
      {{ item.text }}
    </van-tabbar-item>
  </van-tabbar>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import IconValue from "@/components/IconValue/index.vue";
import type { MobileTabItem } from "@/utils/mobileTabs";

const props = defineProps<{
  tabItems: MobileTabItem[];
}>();

const emit = defineEmits<{
  switch: [path: string];
}>();

const route = useRoute();
const router = useRouter();
const active = ref(0);

/** 根据当前路由路径同步 active 下标 */
function syncActive() {
  const index = props.tabItems.findIndex(item => item.path === route.path);
  if (index !== -1) {
    active.value = index;
  } else if (active.value > props.tabItems.length - 1) {
    active.value = Math.max(props.tabItems.length - 1, 0);
  }
}

// 路由或页签变化时同步 active 状态
watch(() => [route.path, props.tabItems] as const, syncActive, { immediate: true });

/** 切换标签时跳转路由 */
function onChange(index: number | string) {
  const item = props.tabItems[Number(index)];
  if (item) {
    // 先上报切换意图，由布局层决定是否展示过渡遮罩（跳转结果以路由守卫为准）
    emit("switch", item.path);
    router.push(item.path).catch(() => {});
  }
}
</script>

<style scoped lang="scss">
:deep(.van-tabbar) {
  background-color: #fff;
  border-top: 1px solid #ebedf0;
}

// 作为 flex 列底部子项，禁止被压缩，保证常驻底部且高度稳定
.van-tabbar {
  flex-shrink: 0;
  position: static;
}

// 页签较多时标题保持单行，超出省略
:deep(.van-tabbar-item__text) {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
