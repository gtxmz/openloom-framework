<template>
  <div v-if="loading" class="chart-loading-mask" aria-busy="true">
    <span class="chart-loading-spinner" />
    <span class="chart-loading-text">加载中...</span>
  </div>
</template>

<script setup lang="ts">
/**
 * 图表加载遮罩。
 * 图表渲染器被移动端白名单（mobileSafePcRenderers）直接复用，而移动端不注册 Element Plus，
 * 因此不能使用 v-loading 指令，遮罩必须自带且不依赖任何 UI 库。
 */
defineProps<{ loading?: boolean }>();
</script>

<style scoped>
.chart-loading-mask {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: rgba(255, 255, 255, 0.72);
}

.chart-loading-spinner {
  width: 24px;
  height: 24px;
  border: 2px solid #e4e7ed;
  border-top-color: #7d7e80;
  border-radius: 50%;
  animation: chart-loading-rotate 0.8s linear infinite;
}

.chart-loading-text {
  font-size: 12px;
  color: #909399;
}

@keyframes chart-loading-rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>