<template>
  <figure class="diagram">
    <svg viewBox="0 0 720 300" role="img" aria-labelledby="thread-class-title">
      <title id="thread-class-title">线程构成与类加载器层级</title>

      <rect class="frame" x="16" y="28" width="330" height="212" rx="10" />
      <text class="t-title" x="30" y="50">线程 Thread</text>

      <rect class="box-thread" x="32" y="64" width="146" height="48" rx="6" />
      <text class="t-label" x="105" y="84" text-anchor="middle">业务线程池</text>
      <text class="t-sub" x="105" y="101" text-anchor="middle">正常随流量起伏</text>

      <rect class="box-warn" x="194" y="64" width="138" height="48" rx="6" />
      <text class="t-label" x="263" y="84" text-anchor="middle">阻塞线程</text>
      <text class="t-sub" x="263" y="101" text-anchor="middle">等锁 / 等 IO</text>

      <rect class="box-thread" x="32" y="120" width="146" height="48" rx="6" />
      <text class="t-label" x="105" y="140" text-anchor="middle">GC 线程</text>
      <text class="t-sub" x="105" y="157" text-anchor="middle">回收时才活跃</text>

      <rect class="box-thread" x="194" y="120" width="138" height="48" rx="6" />
      <text class="t-label" x="263" y="140" text-anchor="middle">守护线程</text>
      <text class="t-sub" x="263" y="157" text-anchor="middle">框架后台任务</text>

      <text class="t-sub" x="32" y="196">线程数阶梯上行 → 线程池泄漏或请求阻塞堆积</text>
      <text class="t-sub" x="32" y="214">尖峰但能回落 → 短时并发，不必处理</text>

      <rect class="frame" x="374" y="28" width="330" height="212" rx="10" />
      <text class="t-title" x="388" y="50">类加载器 → Metaspace</text>

      <rect class="box-loader" x="388" y="56" width="302" height="34" rx="6" />
      <text class="t-label" x="402" y="78">Boot 引导类加载器 · JDK 核心类</text>

      <rect class="box-loader" x="388" y="98" width="302" height="34" rx="6" />
      <text class="t-label" x="402" y="120">Platform 平台类加载器 · JDK 模块</text>

      <rect class="box-loader" x="388" y="140" width="302" height="34" rx="6" />
      <text class="t-label" x="402" y="162">App 应用类加载器 · classpath 依赖</text>

      <rect class="box-custom" x="388" y="182" width="302" height="34" rx="6" />
      <text class="t-label" x="402" y="204">自定义类加载器 · 脚本编译产物 · 按记录分代</text>

      <text class="t-sub" x="388" y="230">旧代无人引用后，随 GC 与类一起卸载</text>
    </svg>
    <figcaption>
      线程数看形状：阶梯上行才是问题，流量尖峰后回落属正常。平台脚本按记录分代，每条记录当前版本一个加载器；
      改脚本只产生新代，旧代在 GC 后卸载，所以类数应与脚本条数同阶而非编辑次数（详见「平台脚本与元空间」）。
    </figcaption>
  </figure>
</template>

<script lang="ts" setup>
defineOptions({ name: "ThreadClassDiagram" });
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

  .box-thread {
    fill: var(--el-color-primary-light-9);
    stroke: var(--el-color-primary-light-5);
  }

  .box-warn {
    fill: var(--el-color-warning-light-9);
    stroke: var(--el-color-warning-light-5);
  }

  .box-loader {
    fill: var(--el-color-info-light-9);
    stroke: var(--el-color-info-light-4);
  }

  .box-custom {
    fill: var(--el-color-success-light-9);
    stroke: var(--el-color-success-light-5);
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
