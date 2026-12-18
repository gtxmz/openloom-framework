<!-- 侧边栏菜单宽度拖拽调节手柄 -->
<template>
  <!-- 常驻拖拽点：2列×3行小圆点，悬浮骑在菜单右边框上，仅此处可拖拽调宽，双击恢复默认 -->
  <div class="menu-width-drag-grip" title="拖拽调节宽度，双击恢复默认" @dblclick="handleDblClick" @mousedown="handleMouseDown" />
</template>

<script lang="ts" setup>
import { onBeforeUnmount } from "vue";
import { useGlobalStore } from "@/stores/modules/global";

interface Props {
  min?: number;
  max?: number;
}

const props = withDefaults(defineProps<Props>(), { min: 160, max: 400 });

const DEFAULT_MENU_WIDTH = 210;

const globalStore = useGlobalStore();

let dragStartX = 0;
let dragStartWidth = DEFAULT_MENU_WIDTH;

// 限制宽度范围，超出自动截断
const clampWidth = (width: number) => Math.min(props.max, Math.max(props.min, width));

const handleMouseMove = (e: MouseEvent) => {
  globalStore.setGlobalState("menuWidth", clampWidth(dragStartWidth + e.clientX - dragStartX));
};

const handleMouseUp = () => {
  document.removeEventListener("mousemove", handleMouseMove);
  document.removeEventListener("mouseup", handleMouseUp);
  document.body.classList.remove("menu-width-dragging");
};

const handleMouseDown = (e: MouseEvent) => {
  e.preventDefault();
  dragStartX = e.clientX;
  dragStartWidth = clampWidth(globalStore.menuWidth);
  // 拖拽期间禁用宽度过渡动画与文本选中
  document.body.classList.add("menu-width-dragging");
  document.addEventListener("mousemove", handleMouseMove);
  document.addEventListener("mouseup", handleMouseUp);
};

// 双击恢复默认宽度
const handleDblClick = () => {
  globalStore.setGlobalState("menuWidth", DEFAULT_MENU_WIDTH);
};

onBeforeUnmount(() => {
  document.removeEventListener("mousemove", handleMouseMove);
  document.removeEventListener("mouseup", handleMouseUp);
  document.body.classList.remove("menu-width-dragging");
});
</script>

<style lang="scss" scoped>
/* 拖拽点本体（8×14）悬浮骑在菜单右边框上，四周 6px 内边距扩大命中区域 */
.menu-width-drag-grip {
  position: absolute;
  top: 50%;
  right: -10px;
  z-index: 10;
  width: 8px;
  height: 14px;
  padding: 6px;
  color: #a8abb2;
  cursor: col-resize;
  transform: translateY(-50%);

  &::before {
    position: absolute;
    top: 6px;
    left: 6px;
    width: 2px;
    height: 2px;
    content: "";
    border-radius: 50%;
    background-color: currentColor;
    /* 基准点 + 5 个 shadow 组成 2 列 × 3 行圆点 */
    box-shadow:
      6px 0 currentColor,
      0 6px currentColor,
      6px 6px currentColor,
      0 12px currentColor,
      6px 12px currentColor;
    transition:
      background-color 0.2s ease,
      box-shadow 0.2s ease;
  }

  &:hover {
    color: var(--el-color-primary);
  }
}

/* 拖拽中鼠标移出拖拽点，小圆点仍保持主题色 */
body.menu-width-dragging .menu-width-drag-grip {
  color: var(--el-color-primary);
}
</style>

<style lang="scss">
/* 拖拽期间禁用宽度过渡动画，保证跟手 */
body.menu-width-dragging {
  cursor: col-resize;
  user-select: none;

  .aside-box,
  .el-aside {
    transition: none !important;
  }
}
</style>
