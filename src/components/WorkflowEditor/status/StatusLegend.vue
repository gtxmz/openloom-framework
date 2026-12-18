<template>
  <div class="status-legend" :style="{ height: `${OVERLAY_SIZE}px` }">
    <div class="legend-item">
      <span class="legend-dot" style="background: #c0c4cc" />
      <span class="legend-label">未完成</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot" style="background: #e6a23c" />
      <span class="legend-label">进行中</span>
    </div>
    <div class="legend-item">
      <span class="legend-dot" style="background: #67c23a" />
      <span class="legend-label">已完成</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { OVERLAY_SIZE } from "../canvasOverlay";
</script>

<style scoped lang="scss">
.status-legend {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: flex;
  gap: 14px;
  align-items: center;
  box-sizing: border-box;
  // 高度由模板按画布浮层常量绑定，与竖排工具栏宽度保持一致
  padding: 0 14px;
  background: rgb(255 255 255 / 92%);
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);
  user-select: none;

  .legend-item {
    display: flex;
    gap: 5px;
    align-items: center;

    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }

    .legend-label {
      font-size: 12px;
      color: #606266;
    }
  }
}
</style>
