<template>
  <figure class="diagram">
    <svg viewBox="0 0 720 300" role="img" aria-labelledby="gc-cycle-title">
      <title id="gc-cycle-title">垃圾回收循环与累计值、增量值的区别</title>

      <defs>
        <marker :id="arrowId" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path class="arrow-head" d="M0,0 L8,4 L0,8 Z" />
        </marker>
      </defs>

      <rect class="box-step" x="24" y="36" width="160" height="60" rx="6" />
      <text class="t-label" x="104" y="62" text-anchor="middle">Eden 分配新对象</text>
      <text class="t-sub" x="104" y="82" text-anchor="middle">空间不足触发 Minor GC</text>

      <rect class="box-step" x="232" y="36" width="200" height="60" rx="6" />
      <text class="t-label" x="332" y="62" text-anchor="middle">Minor GC</text>
      <text class="t-sub" x="332" y="82" text-anchor="middle">存活对象复制到 Survivor</text>

      <rect class="box-step" x="476" y="36" width="180" height="60" rx="6" />
      <text class="t-label" x="566" y="62" text-anchor="middle">对象反复存活</text>
      <text class="t-sub" x="566" y="82" text-anchor="middle">晋升到 Old 老年代</text>

      <rect class="box-full" x="476" y="140" width="180" height="60" rx="6" />
      <text class="t-label" x="566" y="166" text-anchor="middle">Old 占用持续上升</text>
      <text class="t-sub" x="566" y="186" text-anchor="middle">接近上限</text>

      <rect class="box-full" x="232" y="140" width="200" height="60" rx="6" />
      <text class="t-label" x="332" y="166" text-anchor="middle">Full GC</text>
      <text class="t-sub" x="332" y="186" text-anchor="middle">整理整堆，暂停应用</text>

      <rect class="box-step" x="24" y="140" width="160" height="60" rx="6" />
      <text class="t-label" x="104" y="166" text-anchor="middle">空间释放</text>
      <text class="t-sub" x="104" y="186" text-anchor="middle">应用恢复运行</text>

      <line class="arrow" x1="188" y1="66" x2="226" y2="66" :marker-end="`url(#${arrowId})`" />
      <line class="arrow" x1="436" y1="66" x2="470" y2="66" :marker-end="`url(#${arrowId})`" />
      <line class="arrow" x1="566" y1="100" x2="566" y2="134" :marker-end="`url(#${arrowId})`" />
      <line class="arrow" x1="472" y1="170" x2="438" y2="170" :marker-end="`url(#${arrowId})`" />
      <line class="arrow" x1="228" y1="170" x2="190" y2="170" :marker-end="`url(#${arrowId})`" />
      <line class="arrow" x1="104" y1="136" x2="104" y2="102" :marker-end="`url(#${arrowId})`" />

      <text class="t-sub" x="24" y="240">累计值（卡片上的数字）</text>
      <line class="axis" x1="24" y1="284" x2="344" y2="284" />
      <polyline class="line-total" points="28,284 88,284 88,270 148,270 148,256 208,256 208,246 268,246 268,240 328,240" />

      <text class="t-sub" x="376" y="240">本页曲线（相邻采样差值）</text>
      <line class="axis" x1="376" y1="284" x2="696" y2="284" />
      <polyline
        class="line-delta"
        points="380,284 412,284 412,254 424,254 424,284 456,284 488,284 488,244 500,244 500,284 532,284 564,284 564,262 576,262 576,284 608,284 640,284 640,250 652,250 652,284 684,284"
      />
    </svg>
    <figcaption>
      Minor GC 只清新生代、代价低；Full GC 会整理整个堆并暂停应用，次数与耗时都应尽量接近 0。
      累计值只能看「一共发生过多少」，判断「现在是否在频繁回收」要看本页曲线（相邻采样的差值）。
    </figcaption>
  </figure>
</template>

<script lang="ts" setup>
defineOptions({ name: "GcCycleDiagram" });

const arrowId = `gc-arrow-${Math.random().toString(36).slice(2, 8)}`;
</script>

<style lang="scss" scoped>
.diagram {
  margin: 4px 0 12px;

  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .box-step {
    fill: var(--el-color-primary-light-9);
    stroke: var(--el-color-primary-light-5);
  }

  .box-full {
    fill: var(--el-color-warning-light-9);
    stroke: var(--el-color-warning-light-5);
  }

  .arrow {
    fill: none;
    stroke: var(--el-text-color-secondary);
    stroke-width: 1.5;
  }

  .arrow-head {
    fill: var(--el-text-color-secondary);
  }

  .axis {
    stroke: var(--el-border-color);
    stroke-width: 1;
  }

  .line-total {
    fill: none;
    stroke: var(--el-color-primary);
    stroke-width: 2;
  }

  .line-delta {
    fill: none;
    stroke: var(--el-color-success);
    stroke-width: 2;
  }

  .t-label {
    fill: var(--el-text-color-primary);
    font-size: 12px;
  }

  .t-sub {
    fill: var(--el-text-color-secondary);
    font-size: 11px;
  }

  figcaption {
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
  }
}
</style>
