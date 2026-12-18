<template>
  <svg class="df-figure" viewBox="0 0 560 175" role="img" aria-label="关联示意">
    <text x="10" y="16" class="df-figure__caption">上游 1（左输入）</text>
    <rect x="10" y="26" width="140" height="26" class="df-figure__head" />
    <text x="45" y="43" class="df-figure__th">id</text>
    <text x="115" y="43" class="df-figure__th">姓名</text>
    <rect x="10" y="52" width="140" height="24" class="df-figure__cell" />
    <text x="45" y="68" class="df-figure__td">1</text>
    <text x="115" y="68" class="df-figure__td">张三</text>
    <rect x="10" y="76" width="140" height="24" class="df-figure__cell" />
    <text x="45" y="92" class="df-figure__td">2</text>
    <text x="115" y="92" class="df-figure__td">李四</text>

    <text x="10" y="124" class="df-figure__caption">上游 2（右输入）</text>
    <rect x="10" y="134" width="140" height="26" class="df-figure__head" />
    <text x="45" y="151" class="df-figure__th">id</text>
    <text x="115" y="151" class="df-figure__th">部门</text>
    <rect x="10" y="160" width="140" height="12" class="df-figure__cell" />
    <text x="45" y="170" class="df-figure__td">1</text>
    <text x="115" y="170" class="df-figure__td">采购</text>

    <path d="M 165 70 C 220 70 220 90 270 90" class="df-figure__line" />
    <path d="M 165 160 C 220 160 220 120 270 110" class="df-figure__line" />
    <text x="205" y="76" class="df-figure__hint">按主键列</text>
    <text x="205" y="132" class="df-figure__hint">等值配对</text>
    <path d="M 288 92 L 308 92 L 308 84 L 328 100 L 308 116 L 308 108 L 288 108 Z" class="df-figure__arrow" />

    <text x="345" y="16" class="df-figure__caption">输出（两表按行拼列）</text>
    <rect x="345" y="26" width="205" height="26" class="df-figure__head" />
    <text x="380" y="43" class="df-figure__th">id</text>
    <text x="445" y="43" class="df-figure__th">姓名</text>
    <text x="515" y="43" class="df-figure__th">部门</text>
    <rect x="345" y="52" width="205" height="24" class="df-figure__cell" />
    <rect x="480" y="52" width="70" height="24" class="df-figure__cell--accent" />
    <text x="380" y="68" class="df-figure__td">1</text>
    <text x="445" y="68" class="df-figure__td">张三</text>
    <text x="515" y="68" class="df-figure__td">采购</text>
    <rect x="345" y="76" width="205" height="24" class="df-figure__cell" />
    <rect x="480" y="76" width="70" height="24" class="df-figure__cell--accent" />
    <text x="380" y="92" class="df-figure__td">2</text>
    <text x="445" y="92" class="df-figure__td">李四</text>
    <text x="515" y="92" class="df-figure__td">∅</text>
    <text x="435" y="126" class="df-figure__hint" text-anchor="middle">内/左/右/全 决定未匹配行是否保留</text>
    <text x="435" y="144" class="df-figure__hint" text-anchor="middle">右表同名列自动加后缀，避免覆盖</text>
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "DfJoinFigure" });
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
.df-figure__line {
  fill: none;
  stroke: var(--el-color-primary);
  stroke-width: 1.5;
  opacity: 0.6;
}
</style>
