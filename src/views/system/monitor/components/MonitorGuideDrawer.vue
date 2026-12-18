<template>
  <el-drawer
    v-model="visible"
    title="系统监控说明"
    size="920px"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <div ref="bodyRef" class="guide-body" @scroll="onScroll">
      <aside class="guide-anchor">
        <div
          v-for="item in anchors"
          :key="item.id"
          class="anchor-item"
          :class="{ active: activeId === item.id }"
          @click="jump(item.id)"
        >
          {{ item.title }}
        </div>
      </aside>

      <div class="guide-content">
        <div class="guide-lead">
          <div class="lead-title">怎么读这页数据</div>
          <ul>
            <li>先看实时指标卡判断「现在有没有问题」，再看趋势曲线判断「正在变好还是变坏」。</li>
            <li>需要复盘就点「历史数据」，按时间范围看曲线和逐分钟明细。</li>
            <li>看形状比看单点有用：锯齿、阶梯、贴顶、尖刺，含义完全不同。</li>
          </ul>
        </div>

        <section id="sec-heap" class="sec">
          <h3 class="sec-title"><span class="sec-no">01</span>堆内存</h3>
          <p class="sec-desc">
            堆是对象的主要存放区，监控里的「堆已用 / 最大堆」就是这一块，由 <code>-Xmx</code> 封顶，放不下就抛
            OutOfMemoryError: Java heap space。
          </p>
          <JvmMemoryDiagram />
          <div class="sec-cols">
            <div class="sec-card">
              <div class="card-head look">看什么</div>
              <ul>
                <li>锯齿状上下：正常，说明 GC 在持续回收。</li>
                <li>抬升后不再回落（台阶上行）：有对象被长期持有，泄漏嫌疑。</li>
                <li>长期贴着上限、Full GC 后也降不下来：容量不足，先扩容再查泄漏。</li>
                <li>长期低于 40%：堆可能配大了，不报错但白占机器内存。</li>
              </ul>
            </div>
            <div class="sec-card">
              <div class="card-head check">怎么查</div>
              <ul>
                <li><code>jstat -gcutil &lt;pid&gt; 1000</code>：观察 O/E/S 与 FGC 的增长速度。</li>
                <li><code>jmap -dump:live,format=b,file=heap.hprof &lt;pid&gt;</code> 落堆现场。</li>
                <li>MAT 打开 hprof，看 Dominator Tree 找占比最大的对象与引用链。</li>
                <li>Arthas <code>dashboard</code> 实时看堆与 GC；<code>vmtool</code> 查大对象实例。</li>
              </ul>
            </div>
          </div>
          <div class="case">
            <div class="case-head">案例 · 定时任务把堆吃成一条斜线</div>
            <div class="case-row bad"><span class="case-tag">现象</span>每天 02:00 堆从 1.2G 抬到 2.4G，锯齿消失，白天也不回落。</div>
            <div class="case-row info"><span class="case-tag">判断</span>跑批把百万行数据一次性读进内存，临时集合处理完仍被静态字段引用。</div>
            <div class="case-row good"><span class="case-tag">处置</span>改为分页流式读取并释放引用，次日曲线恢复锯齿，峰值回到 1.4G。</div>
          </div>
        </section>

        <section id="sec-nonheap" class="sec">
          <h3 class="sec-title"><span class="sec-no">02</span>非堆内存</h3>
          <p class="sec-desc">
            非堆不存业务对象，放的是类元数据与编译产物：Metaspace、CodeCache、压缩类空间，以及页面单列的直接缓冲。
            它们不受 <code>-Xmx</code> 约束，要单独设上限。
          </p>
          <div class="sec-cols">
            <div class="sec-card">
              <div class="card-head look">看什么</div>
              <ul>
                <li>Metaspace 台阶上涨：加载了新类，通常发生在发版、改脚本、动态代理生成时。</li>
                <li>没有发版也没有改脚本却持续上涨：类加载泄漏（动态生成类、热部署残留）。</li>
                <li>CodeCache 逼近上限：JIT 停止编译，接口变慢但不报错，常伴随 CPU 升高。</li>
                <li>直接缓冲持续上涨：NIO / Netty 分配未释放，堆看着正常而进程内存被吃光。</li>
              </ul>
            </div>
            <div class="sec-card">
              <div class="card-head check">怎么查</div>
              <ul>
                <li><code>jcmd &lt;pid&gt; VM.metaspace</code>：按类加载器看 Metaspace 占用。</li>
                <li><code>jmap -clstats &lt;pid&gt;</code>：各加载器加载了多少类。</li>
                <li><code>jcmd &lt;pid&gt; VM.native_memory summary</code>：需开启 NativeMemoryTracking。</li>
                <li>Arthas <code>memory</code> 看各内存池；<code>vmtool</code> 查 DirectByteBuffer 实例。</li>
              </ul>
            </div>
          </div>
          <div class="case">
            <div class="case-head">案例 · Metaspace 慢慢爬到 OOM</div>
            <div class="case-row bad"><span class="case-tag">现象</span>Metaspace 每天涨 5~10MB，重启后回落，两三周后 OOM: Metaspace。</div>
            <div class="case-row info"><span class="case-tag">判断</span>旧版本引擎把编译产物定义在常驻加载器里，每改一次脚本就多一批类，旧类永不卸载。</div>
            <div class="case-row good"><span class="case-tag">处置</span>引擎改为按脚本记录分代：改脚本只替换该脚本的旧代，旧代在后续 GC 中连类一起卸载，曲线转回锯齿。</div>
          </div>
        </section>

        <section id="sec-gc" class="sec">
          <h3 class="sec-title"><span class="sec-no">03</span>GC</h3>
          <p class="sec-desc">
            卡片上的「累计次数 / 累计耗时」从进程启动开始算，只说明总量；趋势图是相邻采样的差值，才反映「现在回收得频不频繁」。
            Full GC 单列出来，因为它的代价和 Minor GC 不在一个量级。
          </p>
          <GcCycleDiagram />
          <div class="sec-cols">
            <div class="sec-card">
              <div class="card-head look">看什么</div>
              <ul>
                <li>Full GC 次数增量长期为 0：健康。</li>
                <li>每分钟都有 Full GC：老年代被长期对象占满，或大对象直接进老年代。</li>
                <li>单次 GC 耗时超过 1 秒：用户可感知停顿，接口超时、心跳失败常由此而来。</li>
                <li>GC 时间占比（区间 GC 耗时 ÷ 时间窗）超过 10%：吞吐被回收吃掉。</li>
                <li>次数没变多但单次耗时猛增：堆变大或对象图变复杂，扫描变慢。</li>
              </ul>
            </div>
            <div class="sec-card">
              <div class="card-head check">怎么查</div>
              <ul>
                <li>启动参数加 <code>-Xlog:gc*:file=gc.log:time,uptime:filecount=5,filesize=20M</code>。</li>
                <li><code>-XX:+HeapDumpBeforeFullGC</code>：Full GC 前自动落 dump 抓现场。</li>
                <li><code>jstat -gcutil &lt;pid&gt; 1000</code>：看 YGC/FGC 与耗时的增长节奏。</li>
                <li>Arthas <code>dashboard</code> / <code>jvm</code> 看 GC 概况与堆分区。</li>
              </ul>
            </div>
          </div>
          <div class="case">
            <div class="case-head">案例 · 夜间报表引发的 Full GC 尖刺</div>
            <div class="case-row bad"><span class="case-tag">现象</span>每天 01:30 Full GC 增量 2 次、单次 3.2 秒，同一分钟接口监控报警。</div>
            <div class="case-row info"><span class="case-tag">判断</span>报表把全部明细聚合进单个大集合，直接触发老年代回收。</div>
            <div class="case-row good"><span class="case-tag">处置</span>改为分批聚合、结果落库，Full GC 增量归零，报警消失。</div>
          </div>
        </section>

        <section id="sec-thread" class="sec">
          <h3 class="sec-title"><span class="sec-no">04</span>线程与类加载</h3>
          <p class="sec-desc">
            线程数反映并发与阻塞状况，已加载类反映类加载器的工作量。两者的绝对值意义不大，形状更重要。
          </p>
          <ThreadClassDiagram />
          <div class="sec-cols">
            <div class="sec-card">
              <div class="card-head look">看什么</div>
              <ul>
                <li>线程数随流量起伏：正常。</li>
                <li>阶梯上行、流量回落后不降：线程池泄漏或阻塞堆积（等锁、等连接、等 IO）。</li>
                <li>线程数逼近数千：先查阻塞点，再考虑扩大线程池。</li>
                <li>线程峰值：用于容量规划与线程池上限设置。</li>
                <li>已加载类台阶上涨：多数是发版或某个脚本换了新版本，旧代会在后续 GC 中退场，不能单独判定泄漏，见第 05 章。</li>
              </ul>
            </div>
            <div class="sec-card">
              <div class="card-head check">怎么查</div>
              <ul>
                <li><code>jstack &lt;pid&gt;</code> 间隔 5 秒连抓 3 次，比对同一线程是否总停在同一处。</li>
                <li>Arthas <code>thread -n 5</code> 看最忙线程，<code>thread -b</code> 找阻塞别人的线程。</li>
                <li><code>thread --state BLOCKED</code> 只看阻塞态，<code>thread --state WAITING</code> 看等待。</li>
                <li><code>jcmd &lt;pid&gt; VM.classloader_stats</code> 看各加载器的类数量。</li>
              </ul>
            </div>
          </div>
          <div class="case">
            <div class="case-head">案例 · 连接池没关，线程越堆越多</div>
            <div class="case-row bad"><span class="case-tag">现象</span>线程数从 120 一路涨到 800 不回落，CPU 不高，请求偶发变慢。</div>
            <div class="case-row info"><span class="case-tag">判断</span>每个请求都 new 一个 HTTP 客户端且未关闭，连接池线程持续堆积。</div>
            <div class="case-row good"><span class="case-tag">处置</span>客户端改为单例复用并设置超时，线程数回到 120 附近并随流量起伏。</div>
          </div>
        </section>

        <section id="sec-script" class="sec">
          <h3 class="sec-title"><span class="sec-no">05</span>平台脚本与元空间</h3>
          <p class="sec-desc">
            本平台大量使用运行时 Java 脚本（业务脚本、查询脚本、动态接口脚本、校验规则）。脚本由内置编译引擎在运行时编译成类，
            这些类的生命周期和普通类不同，会直接抬高「已加载类」与「Metaspace」两个指标。
          </p>
          <div class="facts">
            <div class="fact">
              <span class="fact-no">1</span>
              <div class="fact-text">每条脚本记录、每个内容版本各定义一个类加载器，编译产物类名仍形如 <code>Execable$N</code>。</div>
            </div>
            <div class="fact">
              <span class="fact-no">2</span>
              <div class="fact-text">每条记录只保留当前版本一代（默认上限 2048 条），改脚本即刻换新代，旧代立即失去引用。</div>
            </div>
            <div class="fact">
              <span class="fact-no">3</span>
              <div class="fact-text">旧代在后续 GC 中连同类一起卸载，已加载类与 Metaspace 的上限与脚本条数相关，不再随编辑次数累积。</div>
            </div>
            <div class="fact">
              <span class="fact-no">4</span>
              <div class="fact-text">正常调用命中当前代，不产生新类。台阶只应出现在改脚本/发布时，并应随 GC 回落。</div>
            </div>
          </div>
          <div class="sec-cols">
            <div class="sec-card">
              <div class="card-head look">怎么判</div>
              <ul>
                <li>把台阶出现的时间与操作日志里的脚本保存、发布记录对齐。</li>
                <li>台阶出现后在若干次 GC 内回落 → 正常换代，不是泄漏。</li>
                <li>台阶不回落且与脚本改动无关 → 再按类加载泄漏排查。</li>
                <li><code>VM.classloader_stats</code> 里脚本加载器数量应≈脚本条数，而不是编辑次数，可用来验证判断。</li>
              </ul>
            </div>
            <div class="sec-card">
              <div class="card-head check">怎么查</div>
              <ul>
                <li><code>jcmd &lt;pid&gt; VM.classloader_stats</code>：看各加载器定义了多少类。</li>
                <li><code>jmap -clstats &lt;pid&gt;</code>：同上，并展示加载器的父子关系。</li>
                <li>Arthas <code>classloader -t</code>：树状展示加载器与类数量。</li>
                <li><code>jcmd &lt;pid&gt; VM.metaspace</code>：确认 Metaspace 占用是否随类数量同步上涨。</li>
              </ul>
            </div>
          </div>
          <div class="tips">
            <div class="tips-head">容量建议</div>
            <ul>
              <li>显式设置 Metaspace 上限（<code>-XX:MaxMetaspaceSize</code>），按脚本条数 × 数 KB 估算、留 2~3 倍余量，避免无上限时把机器内存吃光。</li>
              <li>脚本规模明显增长后重新核算一次容量，并连续观察一天曲线再定值。</li>
              <li>发布/改脚本后观察一次完整 GC：旧代退场即会回落；长期不回落再排查是否有长任务持有旧代。</li>
            </ul>
          </div>
          <div class="case">
            <div class="case-head">案例 · 一周调了 30 多个脚本</div>
            <div class="case-row bad"><span class="case-tag">现象</span>一周改 30 多个脚本，Metaspace 抬升约 20MB 后呈锯齿，改完次日回落；堆与 GC 正常。</div>
            <div class="case-row info"><span class="case-tag">判断</span>每次保存只替换该脚本的旧代，抬升是多次换代的瞬时叠加。</div>
            <div class="case-row good"><span class="case-tag">处置</span>确认非泄漏；若持续不回落，再查是否被长任务或缓存持有。</div>
          </div>
        </section>

        <section id="sec-quick" class="sec">
          <h3 class="sec-title"><span class="sec-no">06</span>现象速查</h3>
          <p class="sec-desc">从现象直接定位先看哪一块，再决定下一步动作。</p>
          <el-table :data="quickRows" size="small" border>
            <el-table-column prop="scene" label="现象" width="250" />
            <el-table-column prop="focus" label="优先看" width="160" />
            <el-table-column prop="action" label="下一步" />
          </el-table>
        </section>
      </div>
    </div>
  </el-drawer>
</template>

<script lang="ts" setup>
import { nextTick, ref } from "vue";
import JvmMemoryDiagram from "../guide/JvmMemoryDiagram.vue";
import GcCycleDiagram from "../guide/GcCycleDiagram.vue";
import ThreadClassDiagram from "../guide/ThreadClassDiagram.vue";

defineOptions({ name: "MonitorGuideDrawer" });

/** 章节锚点（与模板里的 section id 一一对应） */
const anchors = [
  { id: "sec-heap", title: "堆内存" },
  { id: "sec-nonheap", title: "非堆内存" },
  { id: "sec-gc", title: "GC" },
  { id: "sec-thread", title: "线程与类加载" },
  { id: "sec-script", title: "平台脚本与元空间" },
  { id: "sec-quick", title: "现象速查" }
];

const quickRows = [
  { scene: "堆台阶上行，Full GC 后也不降", focus: "堆内存", action: "落堆 dump，用 MAT 找最大对象与引用链" },
  { scene: "堆长期贴顶、Full GC 频繁", focus: "堆内存 / GC", action: "先扩容稳住业务，再按 dump 定位大对象" },
  { scene: "Full GC 增量为 0，但接口偶发卡顿", focus: "GC / 线程", action: "看单次 GC 耗时与线程阻塞，再查锁与慢 IO" },
  { scene: "Metaspace / 已加载类台阶上涨", focus: "平台脚本与元空间", action: "先看台阶是否随 GC 回落，再对脚本变更记录" },
  { scene: "CodeCache 接近上限", focus: "非堆内存", action: "评估是否需要调大 ReservedCodeCacheSize" },
  { scene: "线程数阶梯上行不回落", focus: "线程与类加载", action: "jstack 连抓三次，找阻塞点与泄漏的池" },
  { scene: "进程内存高但堆正常", focus: "非堆 / 直接内存", action: "查直接缓冲与 NativeMemoryTracking 汇总" },
  { scene: "页面提示数据滞后", focus: "页面顶部", action: "确认采集开关已开启、后端未卡住" }
];

const visible = ref(false);
const activeId = ref(anchors[0].id);
const bodyRef = ref<HTMLElement>();

const open = () => {
  visible.value = true;
  activeId.value = anchors[0].id;
  nextTick(() => {
    if (bodyRef.value) bodyRef.value.scrollTop = 0;
  });
};

const jump = (id: string) => {
  activeId.value = id;
  const body = bodyRef.value;
  const target = body?.querySelector<HTMLElement>(`#${id}`);
  if (!body || !target) return;
  body.scrollTo({ top: target.offsetTop - 8, behavior: "smooth" });
};

const onScroll = () => {
  const body = bodyRef.value;
  if (!body) return;
  const line = body.getBoundingClientRect().top + 90;
  let current = anchors[0].id;
  for (const item of anchors) {
    const el = body.querySelector<HTMLElement>(`#${item.id}`);
    if (el && el.getBoundingClientRect().top <= line) current = item.id;
  }
  activeId.value = current;
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
:deep(.el-drawer__body) {
  padding: 0;
  overflow: hidden;
}

.guide-body {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 28px;
  height: 100%;
  padding: 20px 24px 48px;
  overflow: auto;
}

.guide-anchor {
  position: sticky;
  top: 0;
  flex: none;
  width: 120px;
  padding-top: 4px;

  .anchor-item {
    padding: 6px 10px;
    font-size: 13px;
    line-height: 1.5;
    color: var(--el-text-color-regular);
    cursor: pointer;
    border-left: 2px solid transparent;
    border-radius: 0 4px 4px 0;
    transition: all 0.2s;

    &:hover {
      color: var(--el-color-primary);
      background: var(--el-fill-color-light);
    }

    &.active {
      font-weight: 600;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      border-left-color: var(--el-color-primary);
    }
  }
}

.guide-content {
  flex: 1;
  min-width: 0;
  max-width: 760px;
}

.guide-lead {
  padding: 12px 14px;
  margin-bottom: 8px;
  background: var(--el-color-primary-light-9);
  border-radius: 6px;

  .lead-title {
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-color-primary-dark-2);
  }

  ul {
    margin: 0;
    padding-left: 18px;
  }

  li {
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}

.sec {
  padding: 16px 0 10px;
  border-top: 1px solid var(--el-border-color-lighter);

  &:first-of-type {
    border-top: none;
  }
}

.sec-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);

  .sec-no {
    padding: 1px 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-radius: 3px;
  }
}

.sec-desc {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
}

.sec-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 8px 0;
}

.sec-card {
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;

  .card-head {
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);

    &::before {
      display: inline-block;
      width: 6px;
      height: 6px;
      margin-right: 6px;
      vertical-align: middle;
      content: "";
      border-radius: 50%;
    }

    &.look::before {
      background: var(--el-color-primary);
    }

    &.check::before {
      background: var(--el-color-success);
    }
  }

  ul {
    margin: 0;
    padding-left: 18px;
  }

  li {
    font-size: 12.5px;
    line-height: 1.85;
    color: var(--el-text-color-regular);
  }
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 8px 0;
}

.fact {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;

  .fact-no {
    flex: none;
    width: 18px;
    height: 18px;
    font-size: 11px;
    font-weight: 600;
    line-height: 18px;
    color: #fff;
    text-align: center;
    background: var(--el-color-primary);
    border-radius: 50%;
  }

  .fact-text {
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}

.tips {
  padding: 10px 14px;
  margin: 8px 0;
  background: var(--el-color-success-light-9);
  border-left: 3px solid var(--el-color-success);
  border-radius: 0 6px 6px 0;

  .tips-head {
    margin-bottom: 4px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-color-success-dark-2);
  }

  ul {
    margin: 0;
    padding-left: 18px;
  }

  li {
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }
}

.case {
  padding: 10px 14px;
  margin-top: 10px;
  background: var(--el-color-warning-light-9);
  border-left: 3px solid var(--el-color-warning);
  border-radius: 0 6px 6px 0;

  .case-head {
    margin-bottom: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-color-warning-dark-2);
  }

  .case-row {
    display: flex;
    gap: 8px;
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--el-text-color-regular);

    & + .case-row {
      margin-top: 2px;
    }

    .case-tag {
      flex: none;
      width: 30px;
      font-weight: 600;
    }

    &.bad .case-tag {
      color: var(--el-color-warning);
    }

    &.info .case-tag {
      color: var(--el-color-primary);
    }

    &.good .case-tag {
      color: var(--el-color-success);
    }
  }
}

code {
  padding: 0 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-color-primary-dark-2);
  background: var(--el-fill-color);
  border-radius: 3px;
}

@media (max-width: 1180px) {
  .guide-anchor {
    display: none;
  }
}

@media (max-width: 900px) {
  .sec-cols,
  .facts {
    grid-template-columns: 1fr;
  }
}
</style>
