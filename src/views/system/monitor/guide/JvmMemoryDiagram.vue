<template>
  <figure class="diagram">
    <svg viewBox="0 0 720 300" role="img" aria-labelledby="jvm-mem-title">
      <title id="jvm-mem-title">JVM 内存结构：堆、非堆与直接内存</title>

      <rect class="frame" x="16" y="28" width="424" height="200" rx="10" />
      <text class="t-title" x="30" y="50">堆 Heap（受 -Xmx 约束）</text>

      <rect class="box-new" x="32" y="62" width="168" height="150" rx="6" />
      <text class="t-label" x="116" y="128" text-anchor="middle">Eden</text>
      <text class="t-sub" x="116" y="148" text-anchor="middle">新对象分配区</text>

      <rect class="box-new" x="208" y="62" width="96" height="72" rx="6" />
      <text class="t-label" x="256" y="92" text-anchor="middle">Survivor 0</text>
      <text class="t-sub" x="256" y="110" text-anchor="middle">存活区</text>

      <rect class="box-new" x="208" y="142" width="96" height="70" rx="6" />
      <text class="t-label" x="256" y="170" text-anchor="middle">Survivor 1</text>
      <text class="t-sub" x="256" y="188" text-anchor="middle">存活区</text>

      <rect class="box-old" x="312" y="62" width="112" height="150" rx="6" />
      <text class="t-label" x="368" y="128" text-anchor="middle">Old</text>
      <text class="t-sub" x="368" y="148" text-anchor="middle">老年代</text>
      <text class="t-sub" x="368" y="166" text-anchor="middle">长寿命对象</text>

      <rect class="frame" x="456" y="28" width="248" height="200" rx="10" />
      <text class="t-title" x="470" y="50">非堆 Non-Heap（不受 -Xmx 约束）</text>

      <rect class="box-non" x="472" y="62" width="216" height="46" rx="6" />
      <text class="t-label" x="580" y="90" text-anchor="middle">Metaspace 类元数据</text>

      <rect class="box-non" x="472" y="118" width="216" height="44" rx="6" />
      <text class="t-label" x="580" y="145" text-anchor="middle">CodeCache JIT 编译产物</text>

      <rect class="box-non" x="472" y="172" width="216" height="40" rx="6" />
      <text class="t-sub" x="580" y="197" text-anchor="middle">压缩类空间 Compressed Class Space</text>

      <rect class="box-direct" x="16" y="244" width="688" height="44" rx="8" />
      <text class="t-label" x="32" y="263">直接内存 Direct Buffer</text>
      <text class="t-sub" x="32" y="280">堆外分配，由 -XX:MaxDirectMemorySize 约束（NIO / Netty 常用）</text>
    </svg>
    <figcaption>
      堆是对象的主要存放区，受 -Xmx 约束；Metaspace、CodeCache、压缩类空间属于非堆，单独扩容；直接内存位于堆外，
      不计入 -Xmx，占满一样会让进程被系统杀掉。
    </figcaption>
  </figure>
</template>

<script lang="ts" setup>
defineOptions({ name: "JvmMemoryDiagram" });
</script>

<style lang="scss" scoped>
.diagram {
  margin: 4px 0 12px;

  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .frame {
    fill: none;
    stroke: var(--el-border-color);
    stroke-dasharray: 5 4;
  }

  .box-new {
    fill: var(--el-color-primary-light-8);
    stroke: var(--el-color-primary-light-5);
  }

  .box-old {
    fill: var(--el-color-warning-light-9);
    stroke: var(--el-color-warning-light-5);
  }

  .box-non {
    fill: var(--el-color-success-light-9);
    stroke: var(--el-color-success-light-5);
  }

  .box-direct {
    fill: var(--el-color-info-light-9);
    stroke: var(--el-color-info-light-4);
    stroke-dasharray: 4 3;
  }

  .t-title {
    fill: var(--el-text-color-primary);
    font-size: 13px;
    font-weight: 600;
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
