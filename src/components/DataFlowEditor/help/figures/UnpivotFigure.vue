<template>
  <svg class="df-figure" viewBox="0 0 560 170" role="img" aria-label="列转行示意">
    <text x="20" y="16" class="df-figure__caption">输入：宽表（1 行 × 多列）</text>
    <rect x="20" y="26" width="240" height="26" class="df-figure__head" />
    <text x="50" y="43" class="df-figure__th">id</text>
    <text x="110" y="43" class="df-figure__th">1月</text>
    <text x="170" y="43" class="df-figure__th">2月</text>
    <text x="230" y="43" class="df-figure__th">3月</text>
    <rect x="20" y="52" width="240" height="26" class="df-figure__cell" />
    <rect x="80" y="52" width="180" height="26" class="df-figure__cell--accent" />
    <text x="50" y="69" class="df-figure__td">1</text>
    <text x="110" y="69" class="df-figure__td">10</text>
    <text x="170" y="69" class="df-figure__td">20</text>
    <text x="230" y="69" class="df-figure__td">30</text>
    <text x="140" y="98" class="df-figure__hint">保留列原样带入，待转列逐列展开</text>

    <path d="M 290 52 L 318 52 L 318 40 L 342 65 L 318 90 L 318 78 L 290 78 Z" class="df-figure__arrow" />
    <text x="316" y="112" class="df-figure__hint" text-anchor="middle">行数 × 待转列数</text>

    <text x="370" y="16" class="df-figure__caption">输出：长表（每列 1 行）</text>
    <rect x="370" y="26" width="180" height="26" class="df-figure__head" />
    <text x="400" y="43" class="df-figure__th">id</text>
    <text x="460" y="43" class="df-figure__th">名称</text>
    <text x="520" y="43" class="df-figure__th">数值</text>
    <rect x="370" y="52" width="180" height="26" class="df-figure__cell" />
    <rect x="430" y="52" width="120" height="26" class="df-figure__cell--accent" />
    <text x="400" y="69" class="df-figure__td">1</text>
    <text x="460" y="69" class="df-figure__td">1月</text>
    <text x="520" y="69" class="df-figure__td">10</text>
    <rect x="370" y="78" width="180" height="26" class="df-figure__cell" />
    <rect x="430" y="78" width="120" height="26" class="df-figure__cell--accent" />
    <text x="400" y="95" class="df-figure__td">1</text>
    <text x="460" y="95" class="df-figure__td">2月</text>
    <text x="520" y="95" class="df-figure__td">20</text>
    <rect x="370" y="104" width="180" height="26" class="df-figure__cell" />
    <rect x="430" y="104" width="120" height="26" class="df-figure__cell--accent" />
    <text x="400" y="121" class="df-figure__td">1</text>
    <text x="460" y="121" class="df-figure__td">3月</text>
    <text x="520" y="121" class="df-figure__td">30</text>
    <text x="460" y="152" class="df-figure__hint" text-anchor="middle">名称 = 原列名，数值 = 原列值</text>
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "DfUnpivotFigure" });
</script>

<style scoped lang="scss">
.df-figure {
  display: block;
  width: 100%;
  max-width: 600px;
  height: auto;
  margin: 0 auto;
  font-family: inherit;
}
.df-figure__caption {
  font-size: 12px;
  fill: var(--el-text-color-secondary);
}
.df-figure__head {
  fill: var(--el-fill-color);
  stroke: var(--el-border-color);
  stroke-width: 1;
}
.df-figure__cell {
  fill: var(--el-bg-color);
  stroke: var(--el-border-color);
  stroke-width: 1;
}
.df-figure__cell--accent {
  fill: var(--el-color-primary-light-8, #d9ecff);
  stroke: var(--el-color-primary-light-5, #79bbff);
  stroke-width: 1;
}
.df-figure__th {
  font-size: 12px;
  font-weight: 600;
  fill: var(--el-text-color-primary);
  text-anchor: middle;
}
.df-figure__td {
  font-size: 12px;
  fill: var(--el-text-color-regular);
  text-anchor: middle;
}
.df-figure__hint {
  font-size: 12px;
  fill: var(--el-text-color-secondary);
}
.df-figure__arrow {
  fill: var(--el-color-primary);
  opacity: 0.75;
}
</style>
