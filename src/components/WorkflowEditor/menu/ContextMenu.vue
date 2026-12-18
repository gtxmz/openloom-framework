<template>
  <Teleport to="body">
    <Transition name="wf-menu">
      <div v-if="visible" ref="menuRef" class="wf-context-menu" :style="menuStyle">
        <div
          v-for="(item, index) in items"
          :key="index"
          class="menu-item"
          :class="{ danger: item.danger }"
          @click="handleItemClick(item)"
        >
          <Icon :icon="item.icon" width="15" height="15" class="menu-icon" />
          <span>{{ item.label }}</span>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { WorkflowMenuItem } from "../types";

const props = defineProps<{
  visible: boolean;
  /** 菜单弹出位置（客户端坐标） */
  x: number;
  y: number;
  items: WorkflowMenuItem[];
}>();

const emit = defineEmits<{
  close: [];
}>();

const menuRef = ref<HTMLElement | null>(null);
const adjustedX = ref(0);
const adjustedY = ref(0);

// 打开菜单或右键目标切换（位置变化）时，根据菜单实际尺寸做视口边界收敛
watch(
  () => ({ visible: props.visible, x: props.x, y: props.y }),
  async ({ visible }) => {
    if (!visible) return;
    adjustedX.value = props.x;
    adjustedY.value = props.y;
    await nextTick();
    const el = menuRef.value;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const maxX = window.innerWidth - width - 8;
    const maxY = window.innerHeight - height - 8;
    adjustedX.value = Math.max(8, Math.min(props.x, maxX));
    adjustedY.value = Math.max(8, Math.min(props.y, maxY));
  }
);

const menuStyle = computed(() => ({
  left: `${adjustedX.value}px`,
  top: `${adjustedY.value}px`
}));

const handleItemClick = (item: WorkflowMenuItem) => {
  item.onClick?.();
  emit("close");
};
</script>

<style scoped lang="scss">
.wf-context-menu {
  position: fixed;
  z-index: 3000;
  min-width: 140px;
  padding: 5px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 14%);
  transform-origin: top left;

  .menu-item {
    display: flex;
    gap: 8px;
    align-items: center;
    height: 32px;
    padding: 0 12px;
    font-size: 13px;
    color: #303133;
    cursor: pointer;
    border-radius: 4px;
    transition: background-color 0.15s;

    .menu-icon {
      flex-shrink: 0;
      color: #909399;
      transition: color 0.15s;
    }

    &:hover {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);

      .menu-icon {
        color: var(--el-color-primary);
      }
    }

    &.danger {
      color: var(--el-color-danger);

      .menu-icon {
        color: var(--el-color-danger);
      }

      &:hover {
        color: var(--el-color-danger);
        background: var(--el-color-danger-light-9);
      }
    }
  }
}

.wf-menu-enter-active,
.wf-menu-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.wf-menu-enter-from,
.wf-menu-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
</style>
