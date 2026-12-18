<template>
  <svg class="df-figure" viewBox="0 0 560 170" role="img" aria-label="行转列示意">
    <text x="20" y="16" class="df-figure__caption">输入：长表（名称分散在多行）</text>
    <rect x="20" y="26" width="180" height="26" class="df-figure__head" />
    <text x="50" y="43" class="df-figure__th">id</text>
    <text x="110" y="43" class="df-figure__th">名称</text>
    <text x="170" y="43" class="df-figure__th">数值</text>
    <rect x="20" y="52" width="180" height="26" class="df-figure__cell" />
    <rect x="80" y="52" width="120" height="26" class="df-figure__cell--accent" />
    <text x="50" y="69" class="df-figure__td">1</text>
    <text x="110" y="69" class="df-figure__td">1月</text>
    <text x="170" y="69" class="df-figure__td">10</text>
    <rect x="20" y="78" width="180" height="26" class="df-figure__cell" />
    <rect x="80" y="78" width="120" height="26" class="df-figure__cell--accent" />
    <text x="50" y="95" class="df-figure__td">1</text>
    <text x="110" y="95" class="df-figure__td">2月</text>
    <text x="170" y="95" class="df-figure__td">20</text>
    <rect x="20" y="104" width="180" height="26" class="df-figure__cell" />
    <rect x="80" y="104" width="120" height="26" class="df-figure__cell--accent" />
    <text x="50" y="121" class="df-figure__td">1</text>
    <text x="110" y="121" class="df-figure__td">3月</text>
    <text x="170" y="121" class="df-figure__td">30</text>
    <text x="110" y="152" class="df-figure__hint" text-anchor="middle">透视列取值去重后成为新列</text>

    <path d="M 230 70 L 258 70 L 258 58 L 282 83 L 258 108 L 258 96 L 230 96 Z" class="df-figure__arrow" />
    <text x="256" y="130" class="df-figure__hint" text-anchor="middle">分组聚合</text>

    <text x="310" y="16" class="df-figure__caption">输出：宽表（每组 1 行，取值变为列）</text>
    <rect x="310" y="26" width="240" height="26" class="df-figure__head" />
    <text x="340" y="43" class="df-figure__th">id</text>
    <text x="400" y="43" class="df-figure__th">1月</text>
    <text x="460" y="43" class="df-figure__th">2月</text>
    <text x="520" y="43" class="df-figure__th">3月</text>
    <rect x="310" y="52" width="240" height="26" class="df-figure__cell" />
    <rect x="370" y="52" width="180" height="26" class="df-figure__cell--accent" />
    <text x="340" y="69" class="df-figure__td">1</text>
    <text x="400" y="69" class="df-figure__td">10</text>
    <text x="460" y="69" class="df-figure__td">20</text>
    <text x="520" y="69" class="df-figure__td">30</text>
    <text x="420" y="152" class="df-figure__hint" text-anchor="middle">聚合方式决定多值合并（求和/计数/最大等）</text>
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "DfPivotFigure" });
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
