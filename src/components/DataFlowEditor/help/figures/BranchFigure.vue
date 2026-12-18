<template>
  <svg class="df-figure" viewBox="0 0 560 175" role="img" aria-label="分支示意">
    <rect x="20" y="68" width="110" height="38" rx="6" class="df-figure__node" />
    <text x="75" y="92" class="df-figure__node-text">上游数据</text>
    <path d="M 138 87 L 158 87 L 158 79 L 176 88 L 158 97 L 158 89 L 138 89 Z" class="df-figure__arrow" />
    <rect x="185" y="68" width="100" height="38" rx="6" class="df-figure__node--accent" />
    <text x="235" y="92" class="df-figure__node-text">分支</text>

    <path d="M 292 84 C 330 84 330 18 368 18" class="df-figure__line" />
    <path d="M 292 92 C 330 92 330 64 368 64" class="df-figure__line" />
    <path d="M 292 100 C 330 100 330 110 368 110" class="df-figure__line" />
    <path d="M 292 108 C 330 108 330 156 368 156" class="df-figure__line" />

    <rect x="375" y="4" width="150" height="28" rx="5" class="df-figure__leaf" />
    <text x="450" y="22" class="df-figure__leaf-text">下游 1（数据库输出）</text>
    <rect x="375" y="50" width="150" height="28" rx="5" class="df-figure__leaf" />
    <text x="450" y="68" class="df-figure__leaf-text">下游 2（API输出）</text>
    <rect x="375" y="96" width="150" height="28" rx="5" class="df-figure__leaf" />
    <text x="450" y="114" class="df-figure__leaf-text">下游 3</text>
    <rect x="375" y="142" width="150" height="28" rx="5" class="df-figure__leaf" />
    <text x="450" y="160" class="df-figure__leaf-text">下游 4</text>
    <text x="235" y="132" class="df-figure__hint" text-anchor="middle">同一份数据广播给连出的每条下游</text>
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: "DfBranchFigure" });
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
.df-figure__node {
  fill: var(--el-fill-color);
  stroke: var(--el-border-color);
  stroke-width: 1;
}
.df-figure__node--accent {
  fill: var(--el-color-primary-light-8, #d9ecff);
  stroke: var(--el-color-primary-light-5, #79bbff);
  stroke-width: 1;
}
.df-figure__node-text {
  font-size: 12px;
  fill: var(--el-text-color-primary);
  text-anchor: middle;
}
.df-figure__leaf {
  fill: var(--el-bg-color);
  stroke: var(--el-border-color);
  stroke-width: 1;
}
.df-figure__leaf-text {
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
  opacity: 0.55;
}
</style>
