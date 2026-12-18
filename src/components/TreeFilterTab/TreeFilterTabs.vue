<template>
  <div class="filterTabsContainer" :style="{ '--right-header-width': `${rightHeaderWidth}px` }">
    <div ref="rightHeaderRef" class="rightHeader">
      <slot name="rightHeader" />
    </div>
    <el-tabs class="filterTabs" :class="{ 'has-right-header': !!$slots.rightHeader }" type="border-card">
      <slot />
    </el-tabs>
    <div class="filterTabsResize">
      <div class="filterTabsResizeImg" @mousedown="handleMouseDown" />
    </div>
  </div>
</template>
<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

interface TreeFilterTabsProps {
  width?: number; //宽度
  minWidth?: number; //最小宽度
  maxWidth?: number; //最大宽度
}

const props = withDefaults(defineProps<TreeFilterTabsProps>(), {
  width: 300
});
//定义一个响应式的宽度变量，组件加载后默认将父组件传递的width赋值给它，后续resize的时候需要用到这个变量
const compWidth = ref(300);
//右上方插槽的实际宽度，用于给页签头预留空间，避免窄屏下悬浮控件盖住页签
const rightHeaderRef = ref<HTMLElement>();
const rightHeaderWidth = ref(0);
let rightHeaderObserver: ResizeObserver | undefined;
//给css变量提供响应式的值
const tabsWidth = computed(() => {
  return compWidth.value + "px";
});
//鼠标按下事件
const handleMouseDown = (e: MouseEvent) => {
  //记录原有的事件函数
  const oldOnmousemove = document.onmousemove;
  const oldOnmouseup = document.onmouseup;
  const oldOnselectstart = document.onselectstart;
  //解决拖动时会选中文字的问题
  document.onselectstart = () => {
    return false;
  };
  //初始的X轴位置
  const startX = e.clientX;
  //鼠标按下时TreeFilterTabs的宽度
  const startWidth = compWidth.value;
  //鼠标拖动事件
  document.onmousemove = function (e: MouseEvent) {
    //TreeFilterTabs的宽度为鼠标按下时TreeFilterTabs的宽度加上鼠标在X轴移动的距离
    let newWidth = startWidth + (e.clientX - startX);
    if (props.maxWidth && newWidth > props.maxWidth) {
      newWidth = props.maxWidth;
    }
    if (props.minWidth && newWidth < props.minWidth) {
      newWidth = props.minWidth;
    }
    compWidth.value = newWidth;
  };
  //鼠标松开事件
  document.onmouseup = function () {
    //恢复原有的事件函数
    document.onmousemove = oldOnmousemove;
    document.onmouseup = oldOnmouseup;
    //此处不恢复会导致后续无法选中文字
    document.onselectstart = oldOnselectstart;
  };
  return false;
};
onMounted(() => {
  compWidth.value = props.width;
  if (!rightHeaderRef.value) return;
  rightHeaderWidth.value = rightHeaderRef.value.getBoundingClientRect().width;
  rightHeaderObserver = new ResizeObserver(entries => {
    rightHeaderWidth.value = entries[0]?.target.getBoundingClientRect().width ?? 0;
  });
  rightHeaderObserver.observe(rightHeaderRef.value);
});
onBeforeUnmount(() => rightHeaderObserver?.disconnect());
</script>
<style lang="scss" scoped>
// 提高特异性覆盖布局层给 border-card 内容区加的全局内边距，让树背景铺满页面，避免四周露底色
.filterTabs.el-tabs--border-card :deep(.el-tabs__content) {
  height: calc(100% - 39px);
  padding: 0;
  background-color: var(--el-bg-color);
}

:deep(.el-tab-pane) {
  height: 100%;
}

.filterTabsContainer {
  --tabs-Width: v-bind(tabsWidth);
  // 宽度严格跟随拖拽值，避免页签头的最小内容宽度把外层撑住、内部树继续收窄
  width: var(--tabs-Width);
  min-width: 0;
  flex: none;
  margin-right: var(--element-spacing);
  display: flex;
  justify-content: flex-start;
  position: relative;
}

.filterTabs {
  width: 100%;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  box-sizing: border-box;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  box-shadow: 0 0 12px rgb(0 0 0 / 5%);
}

.filterTabsResize {
  position: relative;
  right: 2px;
  float: left;
  width: 0;
  height: 100%;
  //background: #eeff00;
  //overflow: hidden;
}

.filterTabsResizeImg {
  cursor: w-resize;
  position: relative;
  background-image: url("../../assets/icons/w-resize.svg");
  left: -9px;
  top: calc(50% - 10px);
  width: 20px;
  height: 20px;
  fill: #aaaa00;
}

// 右侧有悬浮插槽时给页签头预留空间，避免窄屏下控件盖住页签及滚动箭头
.filterTabs.has-right-header :deep(.el-tabs__header) {
  padding-right: calc(var(--right-header-width, 0px) + 8px);
}

.rightHeader {
  position: absolute;
  right: 0;
  float: right;
  z-index: 100;
}
</style>
