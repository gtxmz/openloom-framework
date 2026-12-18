<template>
  <svg class="df-figure" viewBox="0 0 560 180" role="img" aria-label="字段映射示意">
    <text x="20" y="16" class="df-figure__caption">输入列</text>
    <rect x="20" y="26" width="130" height="24" class="df-figure__head" />
    <text x="85" y="42" class="df-figure__th">id</text>
    <rect x="20" y="50" width="130" height="22" class="df-figure__cell" />
    <text x="85" y="65" class="df-figure__td">name</text>
    <rect x="20" y="72" width="130" height="22" class="df-figure__cell" />
    <text x="85" y="87" class="df-figure__td">old_col</text>
    <rect x="20" y="94" width="130" height="22" class="df-figure__cell--muted" />
    <text x="85" y="109" class="df-figure__td">drop_me</text>
    <rect x="20" y="116" width="130" height="22" class="df-figure__cell" />
    <text x="85" y="131" class="df-figure__td">amount</text>

    <path d="M 168 74 L 250 74" class="df-figure__line" />
    <path d="M 168 85 L 250 85" class="df-figure__line" />
    <path d="M 168 127 L 250 127" class="df-figure__line" />
    <path d="M 250 60 L 300 60" class="df-figure__line" />
    <text x="255" y="56" class="df-figure__hint">改名 name → user_name</text>
    <text x="255" y="82" class="df-figure__hint">换算/拼接表达式</text>
    <text x="255" y="108" class="df-figure__hint">剔除 drop_me</text>
    <text x="255" y="152" class="df-figure__hint">新增 created_at（表达式取值）</text>
    <path d="M 330 85 L 360 85 L 360 77 L 380 92 L 360 107 L 360 99 L 330 99 Z" class="df-figure__arrow" />

    <text x="400" y="16" class="df-figure__caption">输出列（追加或覆盖同名列）</text>
    <rect x="400" y="26" width="140" height="24" class="df-figure__head" />
    <text x="470" y="42" class="df-figure__th">id</text>
    <rect x="400" y="50" width="140" height="22" class="df-figure__cell--accent" />
    <text x="470" y="65" class="df-figure__td">user_name</text>
    <rect x="400" y="72" width="140" height="22" class="df-figure__cell--accent" />
    <text x="470" y="87" class="df-figure__td">created_at</text>
    <rect x="400" y="94" width="140" height="22" class="df-figure__cell" />
    <text x="470" y="109" class="df-figure__td">amount</text>
    <rect x="400" y="116" width="140" height="22" class="df-figure__cell" />
    <text x="470" y="131" class="df-figure__td">…其余原始列保留</text>
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "DfMappingFigure" });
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
.df-figure__cell--muted {
  fill: var(--el-fill-color-lighter);
  stroke: var(--el-border-color-lighter);
  stroke-width: 1;
  stroke-dasharray: 4 3;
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
  opacity: 0.5;
}
</style>
