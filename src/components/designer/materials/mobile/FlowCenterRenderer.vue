<template>
  <div
    class="flow-center-mobile-renderer"
    :class="{ 'is-design': isDesign, 'is-fill-height': declaredFillHeight }"
    :style="rootStyle"
  >
    <!-- 搜索行：关键词 + 筛选入口（移动端不渲染 PC 的标题/查看全部插槽） -->
    <van-search
      v-model="keywordInput"
      class="fc-mobile-search"
      shape="round"
      show-action
      :disabled="isDesign"
      placeholder="输入流程标题搜索"
      @update:model-value="onKeywordInput"
      @search="applyKeyword"
      @clear="applyKeyword"
    >
      <template #action>
        <div class="fc-filter-entry" :class="{ 'is-active': activeFilterCount > 0 }" @click.stop="openFilterSheet">
          <van-icon name="filter-o" />
          <span class="fc-filter-text">筛选</span>
          <span v-if="activeFilterCount > 0" class="fc-filter-badge">{{ activeFilterCount }}</span>
        </div>
      </template>
    </van-search>

    <!-- 标签头：5 个事宜共享一套条件，标签名与数量口径与 PC 一致；超过 3 个横向滚动；右侧固定刷新入口 -->
    <div class="fc-mobile-tabs-wrap">
      <van-tabs v-model:active="activeTab" class="fc-mobile-tabs" :swipe-threshold="3">
        <van-tab v-for="tab in FLOW_CENTER_TAB_DEFS" :key="tab.key" :name="tab.key" :title="tabTitle(tab)" />
      </van-tabs>
      <div class="fc-mobile-refresh" @click.stop="onRefresh">
        <van-icon :class="{ loading: refreshing }" name="replay" />
      </div>
    </div>

    <!-- 列表区独立于标签内容区，只渲染当前事宜（避免隐藏面板的 van-list 自动加载） -->
    <div ref="listRef" class="fc-mobile-list">
      <van-list
        v-if="!isDesign"
        :key="`${activeTab}-${generation}`"
        v-model:loading="panels[activeTab].loading"
        :finished="panels[activeTab].finished"
        :finished-text="finishedText"
        @load="onListLoad"
      >
        <div
          v-for="(row, index) in panels[activeTab].rows"
          :key="row.id ?? index"
          class="fc-mobile-card"
          @click="onRowClick(activeTab, row)"
        >
          <div class="fc-card-head">
            <span class="fc-card-title" :class="{ 'is-unread': flowCenterRowUnread(activeTab, row) }">
              {{ flowCenterRowTitle(activeTab, row) }}
            </span>
            <span v-if="flowCenterRowUnread(activeTab, row)" class="fc-new-tag">NEW</span>
            <span v-if="flowCenterRowDraft(activeTab, row)" class="fc-draft-tag">草稿</span>
            <van-icon name="arrow" class="fc-card-arrow" />
          </div>
          <div class="fc-card-meta">
            <template v-if="tabColumns(activeTab) === 3">
              <span class="fc-meta-text">{{ row.initiatorName || "--" }}</span>
              <span class="fc-meta-divider">·</span>
              <span class="fc-meta-text">{{ flowCenterDateOnly(row.submitTime) }}</span>
            </template>
            <span v-else class="fc-meta-text">{{ flowCenterRowExtra(activeTab, row) || "--" }}</span>
          </div>
        </div>
      </van-list>

      <!-- 设计态：本地示例卡片（零请求），标签可切换查看各事宜行布局 -->
      <template v-else>
        <div v-for="(row, index) in sampleRows" :key="row.id ?? index" class="fc-mobile-card">
          <div class="fc-card-head">
            <span class="fc-card-title" :class="{ 'is-unread': flowCenterRowUnread(activeTab, row) }">
              {{ flowCenterRowTitle(activeTab, row) }}
            </span>
            <span v-if="flowCenterRowUnread(activeTab, row)" class="fc-new-tag">NEW</span>
            <span v-if="flowCenterRowDraft(activeTab, row)" class="fc-draft-tag">草稿</span>
            <van-icon name="arrow" class="fc-card-arrow" />
          </div>
          <div class="fc-card-meta">
            <template v-if="tabColumns(activeTab) === 3">
              <span class="fc-meta-text">{{ row.initiatorName || "--" }}</span>
              <span class="fc-meta-divider">·</span>
              <span class="fc-meta-text">{{ flowCenterDateOnly(row.submitTime) }}</span>
            </template>
            <span v-else class="fc-meta-text">{{ flowCenterRowExtra(activeTab, row) || "--" }}</span>
          </div>
        </div>
      </template>

      <van-empty v-if="showEmpty" image="search" description="暂无数据" />
    </div>

    <!-- 筛选弹层：草稿态，点「查询」才生效 -->
    <FlowCenterFilterSheet
      v-if="!isDesign"
      v-model:show="sheetVisible"
      :model-value="filter"
      :tab="activeTab"
      @confirm="onFilterConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from "vue";
import { routerKey, type Router } from "vue-router";
import { flowApi } from "@/api/modules/system/flow";
import { usePageActivation } from "@/hooks/usePageActivation";
import {
  FLOW_CENTER_TAB_DEFS,
  requestFlowCenterCount,
  requestFlowCenterPage,
  flowCenterDateOnly,
  flowCenterRowDraft,
  flowCenterRowExtra,
  flowCenterRowTitle,
  flowCenterRowUnread,
  type FlowCenterFilterState,
  type FlowCenterTabDef,
  type FlowCenterTabKey
} from "@/utils/flowCenterQuery";
import { CONTAINER_COMPONENT_ID_KEY } from "../../hooks/useContainerContext";
import type { ComponentSchema } from "../../types";
import FlowCenterFilterSheet from "./FlowCenterFilterSheet.vue";

defineOptions({ name: "MobileFlowCenterRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => props.style || {});
/** 组件是否声明高度 100%：仅在页面撑满链路（PageRenderer fill-height）下才真正获得确定高度 */
const declaredFillHeight = computed(() => String(rootStyle.value.height ?? "").trim() === "100%");

// provide 自身组件 ID：容器内子组件在事件代码中用 containerComponentId 引用本组件（与 PC 同口径）
provide(CONTAINER_COMPONENT_ID_KEY, computed(() => props.schema.id));

// 移动端为 SPA 内跳转（/bizForm 为静态移动路由），无 router 上下文时回退整页跳转
const router = inject(routerKey, null) as Router | null;

const p = computed(() => props.schema.props || {});
/** 每页条数：沿用 PC 属性面板的 panelSize（缺省 10） */
const pageSize = computed(() => Number(p.value.panelSize) || 10);

const activeTab = ref<FlowCenterTabKey>("todo");

/** 列表滚动容器：切换事宜/条件变更后回到顶部 */
const listRef = ref<HTMLElement>();

function resetListScroll() {
  if (listRef.value) listRef.value.scrollTop = 0;
}

function tabColumns(key: FlowCenterTabKey): 2 | 3 {
  return FLOW_CENTER_TAB_DEFS.find(tab => tab.key === key)?.columns ?? 3;
}

// ============================================================
// 标签数量（全量口径：仅待办/抄送/超时取数，不随查询条件变化）
// ============================================================
const counts = reactive<Record<FlowCenterTabKey, number>>({ todo: 0, done: 0, cc: 0, overdue: 0, mine: 0 });
let countsSeq = 0;
/** 数量请求在途（刷新按钮转圈指示的一部分） */
const countsLoading = ref(false);

function tabTitle(tab: FlowCenterTabDef): string {
  return tab.showCount ? `${tab.label}(${counts[tab.key]})` : tab.label;
}

async function loadCounts() {
  const seq = ++countsSeq;
  countsLoading.value = true;
  try {
    const keys: FlowCenterTabKey[] = ["todo", "cc", "overdue"];
    await Promise.all(
      keys.map(async key => {
        try {
          const total = await requestFlowCenterCount(key);
          if (seq === countsSeq) counts[key] = total;
        } catch {
          // 数量取数失败不阻断列表；错误提示由全局拦截器接管
        }
      })
    );
  } finally {
    if (seq === countsSeq) countsLoading.value = false;
  }
}

// ============================================================
// 各事宜分页面板（按共享条件懒加载，触底追加下一页）
// ============================================================
interface PanelState {
  rows: Record<string, any>[];
  /** 已加载到的页码（0 = 未加载） */
  pageNum: number;
  finished: boolean;
  loading: boolean;
  /** 是否已成功返回过至少一页（用于空态判定，失败不显示空态） */
  loaded: boolean;
  /** 请求在途去重（van-list 可能在请求期间重复触发 load） */
  fetching: boolean;
  /** 请求令牌：重置/新请求自增，过期响应直接丢弃 */
  seq: number;
}

const panels = reactive<Record<FlowCenterTabKey, PanelState>>({
  todo: createPanel(),
  done: createPanel(),
  cc: createPanel(),
  overdue: createPanel(),
  mine: createPanel()
});

function createPanel(): PanelState {
  return { rows: [], pageNum: 0, finished: false, loading: false, loaded: false, fetching: false, seq: 0 };
}

/** 列表重挂载令牌：条件变更/刷新时自增，触发 van-list 重新执行首屏检测 */
const generation = ref(0);

const filter = ref<FlowCenterFilterState>({});

function resetPanels() {
  generation.value++;
  (Object.keys(panels) as FlowCenterTabKey[]).forEach(key => {
    const panel = panels[key];
    panel.seq++;
    panel.rows = [];
    panel.pageNum = 0;
    panel.finished = false;
    panel.loading = false;
    panel.loaded = false;
    panel.fetching = false;
  });
  resetListScroll();
}

// 列表容器不随标签重建：切换事宜复位滚动；已加载过的事宜保留旧行先渲染，后台重取第 1 页覆盖
watch(activeTab, key => {
  if (isDesign.value) return; // 设计画布切标签不发请求
  refreshTabSilently(key);
  void loadCounts(); // 顶部数量与列表同步刷新（countsSeq 防乱序）
  void nextTick(resetListScroll);
});

/** 切到已加载过的事宜：保留旧行先渲染，后台重取第 1 页覆盖；从未成功加载过则交给 van-list 首屏加载 */
function refreshTabSilently(key: FlowCenterTabKey) {
  const panel = panels[key];
  if (!panel.loaded) return;
  panel.seq++; // 作废该事宜在途响应
  panel.fetching = false; // 否则 loadNextPage 会早退
  panel.loading = false;
  panel.finished = false; // 关掉「没有更多了」/空态判定，避免刷新窗口内闪空
  panel.pageNum = 0; // 强制 nextPage=1，响应覆盖 rows
  // loaded 保持 true：它表示「曾成功加载过」，既是上面的分支判据，也避免空态语义被破坏
  void loadNextPage(key);
}

async function loadNextPage(key: FlowCenterTabKey) {
  const panel = panels[key];
  if (panel.fetching || panel.finished) {
    if (panel.finished) panel.loading = false;
    return;
  }
  const token = ++panel.seq;
  const nextPage = panel.pageNum + 1;
  panel.fetching = true;
  panel.loading = true;
  try {
    const page = await requestFlowCenterPage(key, { pageNum: nextPage, pageSize: pageSize.value }, filter.value);
    if (token !== panel.seq) return;
    panel.pageNum = nextPage;
    panel.rows = nextPage === 1 ? page.data : panel.rows.concat(page.data);
    panel.loaded = true;
    // 短页或已取满即结束：本地摘除行后分页偏移可能错位，短页判定兜底避免死循环
    if (page.data.length < pageSize.value || panel.rows.length >= page.total) {
      panel.finished = true;
    }
  } catch {
    // 失败即停止 van-list 自动重试（错误提示由全局拦截器接管）
    if (token === panel.seq) panel.finished = true;
  } finally {
    if (token === panel.seq) {
      panel.fetching = false;
      panel.loading = false;
    }
  }
}

/** van-list 触底加载（含首屏自动检测） */
function onListLoad() {
  if (isDesign.value) return;
  const panel = panels[activeTab.value];
  // 请求在途时保持 loading，由在途请求收尾；不能让 loading 提前落下，否则会反复触发 load
  if (panel.fetching) return;
  if (panel.finished) {
    panel.loading = false;
    return;
  }
  void loadNextPage(activeTab.value);
}

const finishedText = computed(() => {
  const panel = panels[activeTab.value];
  return !isDesign.value && panel.finished && panel.rows.length > 0 ? "没有更多了" : "";
});

const showEmpty = computed(() => {
  const panel = panels[activeTab.value];
  return !isDesign.value && panel.loaded && panel.finished && !panel.loading && panel.rows.length === 0;
});

// ============================================================
// 关键词搜索（防抖 400ms）
// ============================================================
const keywordInput = ref(filter.value.keyword ?? "");
let keywordTimer: ReturnType<typeof setTimeout> | undefined;

function onKeywordInput() {
  if (keywordTimer) clearTimeout(keywordTimer);
  keywordTimer = setTimeout(applyKeyword, 400);
}

/** 关键词立即生效（回车/清空也走这里） */
function applyKeyword() {
  if (keywordTimer) {
    clearTimeout(keywordTimer);
    keywordTimer = undefined;
  }
  const next = keywordInput.value.trim();
  if (next === (filter.value.keyword ?? "")) return;
  filter.value = { ...filter.value, keyword: next || undefined };
  resetPanels();
}

// ============================================================
// 筛选弹层（5 个事宜共享一套条件）
// ============================================================
const sheetVisible = ref(false);

/** 生效条件数（moduleId 只收窄业务下拉、不参与查询，操作时间仅已办生效） */
const activeFilterCount = computed(() => {
  const current = filter.value;
  let count = 0;
  if (current.businessId) count++;
  if (current.workflowId) count++;
  if (current.currentNodeNames) count++;
  if (current.state) count++;
  if (isRange(current.startDateRange)) count++;
  if (isRange(current.receiveDateRange)) count++;
  if (activeTab.value === "done" && isRange(current.operateDateRange)) count++;
  return count;
});

function isRange(value?: string[]): boolean {
  return Array.isArray(value) && value.length === 2 && !!value[0] && !!value[1];
}

function openFilterSheet() {
  if (isDesign.value) return;
  sheetVisible.value = true;
}

function onFilterConfirm(next: FlowCenterFilterState) {
  // 搜索框与筛选弹层共用一份条件：以搜索框当前输入为准覆盖 keyword
  filter.value = { ...next, keyword: keywordInput.value.trim() || undefined };
  resetPanels();
}

// ============================================================
// 行点击：与 PC 同口径分流（待办/超时 → 办理页，抄送/已办/我的请求 → 只读详情）
// ============================================================
/** 标记请求 fire-and-forget（失败由全局拦截器弹错，不阻塞跳转） */
function markRead(req: () => Promise<any>) {
  req().catch(() => {});
}

function removeRow(key: FlowCenterTabKey, row: Record<string, any>) {
  const panel = panels[key];
  panel.rows = panel.rows.filter(item => item !== row);
  if (counts[key] > 0) counts[key]--;
  // 本地摘除后若当前页已空且还有后续页，补拉一页避免出现"空列表但未到底"
  if (panel.rows.length === 0 && !panel.finished) void loadNextPage(key);
}

/** 打开业务表单：统一按实例打开，审批还是查看由服务端按「我是否还有该实例待办」判定 */
function goForm(instanceId: string) {
  const query = { instanceId };
  if (router) {
    router.push({ path: "/mobileFlowForm", query });
    return;
  }
  window.location.href = `/mobileFlowForm?${new URLSearchParams(query).toString()}`;
}

function onRowClick(key: FlowCenterTabKey, row: Record<string, any>) {
  if (isDesign.value) return;
  if (key === "todo") {
    // 待办：标记已查看（NEW 消失、行保留）→ 表单页
    markRead(() => flowApi().markTaskRead({ taskId: String(row.id ?? "") }));
    row.isRead = true;
    goForm(String(row.instanceId ?? ""));
  } else if (key === "overdue") {
    // 超时：标记已查看（从超时列表消失）→ 表单页
    markRead(() => flowApi().markTaskRead({ taskId: String(row.id ?? "") }));
    removeRow("overdue", row);
    goForm(String(row.instanceId ?? ""));
  } else if (key === "cc") {
    // 抄送：标记已查看（从抄送列表消失）→ 表单页
    markRead(() => flowApi().markCcRead({ ccId: String(row.id ?? "") }));
    removeRow("cc", row);
    goForm(String(row.instanceId ?? ""));
  } else {
    // 已办/我的请求 → 表单页；我的请求的 id 即实例 id（该接口不返回 instanceId）
    goForm(String(row.instanceId ?? row.id ?? ""));
  }
}

// ============================================================
// 设计态示例行（零请求，展示各事宜行布局与未读样式）
// ============================================================
const SAMPLE_ROWS: Record<FlowCenterTabKey, Record<string, any>[]> = {
  todo: [
    { id: "1001", instanceId: "801", instanceTitle: "张三的差旅报销申请", initiatorId: "1", initiatorName: "张三", submitTime: "2026-01-01 09:30:00", isRead: false },
    { id: "1002", instanceId: "802", instanceTitle: "李四的请假申请", initiatorId: "2", initiatorName: "李四", submitTime: "2026-01-02 14:20:00", isRead: true }
  ],
  done: [
    { id: "2001", instanceId: "803", instanceTitle: "王五的采购申请", initiatorId: "3", initiatorName: "王五", submitTime: "2026-01-03 10:00:00", finishTime: "2026-01-03 11:05:00" },
    { id: "2002", instanceId: "804", instanceTitle: "赵六的用章申请", initiatorId: "4", initiatorName: "赵六", submitTime: "2026-01-04 15:10:00", finishTime: "2026-01-04 16:20:00" }
  ],
  cc: [
    { id: "3001", instanceId: "805", instanceTitle: "钱七的合同审批", initiatorId: "5", initiatorName: "钱七", submitTime: "2026-01-05 09:00:00", isRead: false },
    { id: "3002", instanceId: "806", instanceTitle: "孙八的付款申请", initiatorId: "6", initiatorName: "孙八", submitTime: "2026-01-06 11:00:00", isRead: false }
  ],
  overdue: [
    { id: "4001", instanceId: "807", instanceTitle: "周九的入职审批", initiatorId: "7", initiatorName: "周九", submitTime: "2026-01-07 09:00:00", isRead: false },
    { id: "4002", instanceId: "808", instanceTitle: "吴十的调岗申请", initiatorId: "8", initiatorName: "吴十", submitTime: "2026-01-08 16:30:00", isRead: false }
  ],
  mine: [
    { id: "5001", instanceId: "809", title: "我的差旅报销申请", initiatorId: "1", initiatorName: "张三", startTime: "2026-01-09 09:00:00" },
    { id: "5002", instanceId: "810", title: "我的请假申请", initiatorId: "1", initiatorName: "张三", startTime: "2026-01-10 14:00:00" }
  ]
};

const sampleRows = computed(() => SAMPLE_ROWS[activeTab.value]);

// ============================================================
// 生命周期与刷新
// ============================================================
/** 重新查询数量与全部事宜（暴露给容器方法/事件调用） */
function refresh() {
  if (isDesign.value) return;
  void loadCounts();
  resetPanels();
}

/** 刷新中：数量请求或当前标签列表请求在途（刷新按钮的转圈指示） */
const refreshing = computed(() => countsLoading.value || panels[activeTab.value].loading);

/** 刷新按钮：重取数量并重置全部标签的面板（加载中忽略重复点击） */
function onRefresh() {
  if (refreshing.value) return;
  refresh();
}

onMounted(() => {
  if (isDesign.value) {
    FLOW_CENTER_TAB_DEFS.forEach(tab => {
      counts[tab.key] = SAMPLE_ROWS[tab.key].length;
    });
    return;
  }
  void loadCounts();
});

// 页面重新可见（办理返回、切回页签）：重取数量并重建列表面板；设计态不请求
usePageActivation(refresh, () => !isDesign.value);

onUnmounted(() => {
  if (keywordTimer) clearTimeout(keywordTimer);
});

defineExpose({
  /** 重新查询数量与全部事宜的数据 */
  refresh
});
</script>

<style scoped lang="scss">
.flow-center-mobile-renderer {
  width: 100%;
  min-height: 100px;
  display: flex;
  flex-direction: column;
  // 页面高度固定且组件声明 height:100% 时由页面撑满链路分配高度（PageRenderer fill-height）；
  // 普通页面中父级非 flex 容器，该属性不生效，组件仍按内容自然高度展示
  flex: 1 1 auto;
  box-sizing: border-box;

  // 页面撑满链路生效且组件声明 100% 时：根裁剪溢出，列表区成为内部滚动容器；
  // 其余场景列表不设滚动，van-list 仍以页面为滚动父级（页面整体滚动 + 触底加载）
  &.is-fill-height:not(.is-design) {
    overflow: hidden;

    .fc-mobile-list {
      overflow-y: var(--page-fill-content-overflow, visible);
      -webkit-overflow-scrolling: touch;
    }
  }

  /* 设计态：整体不响应交互（避免画布误触），仅标签头放开以保证可切换预览 */
  &.is-design {
    pointer-events: none;

    .fc-mobile-tabs {
      pointer-events: auto;
    }
  }
}

// 搜索行与标签头固定，不参与列表区的高度分配
.fc-mobile-search,
.fc-mobile-tabs-wrap {
  flex-shrink: 0;
}

.fc-mobile-tabs-wrap {
  position: relative;
}

// 标签头右侧刷新入口（与 PC 口径一致：重取数量并重置全部标签面板）
.fc-mobile-refresh {
  position: absolute;
  top: 0;
  right: 4px;
  width: 32px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #646566;
  font-size: 20px;
  cursor: pointer;

  &:active {
    color: #323233;
  }
}

.fc-filter-entry {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 28px;
  padding: 0 8px;
  border-radius: 14px;
  background: #f2f3f5;
  color: #646566;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.2s,
    background-color 0.2s;

  &.is-active {
    color: var(--van-primary-color, #1989fa);
    background: rgba(25, 137, 250, 0.1);
  }
}

.fc-filter-badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--van-primary-color, #1989fa);
  color: #fff;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
}

.fc-mobile-tabs {
  :deep(.van-tabs__wrap) {
    height: 40px;
    /* 右侧预留刷新入口宽度：标签多时滚动区不钻到图标下方 */
    padding-right: 40px;
  }

  :deep(.van-tab) {
    padding: 0 12px;
    font-size: 13px;
  }

  /* 标签头仅作切换条，列表内容由下方独立区域承载 */
  :deep(.van-tabs__content) {
    display: none;
  }
}

// 列表区：组件根高度确定时撑满剩余空间；高度未确定时 flex 不分配空间，按内容自然高度展示
.fc-mobile-list {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding: 4px 0 8px;
}

// 设计态：示例卡片按自然高度展示，不内部滚动（设计画布整体可滚动查看）
.is-design .fc-mobile-list {
  flex: 0 0 auto;
  min-height: 160px;
  overflow: visible;
}

.fc-mobile-card {
  margin: 0 12px 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);

  &:active {
    background: #f7f8fa;
  }
}

.fc-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.fc-card-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  color: #323233;

  &.is-unread {
    font-weight: 600;
  }
}

.fc-new-tag {
  flex-shrink: 0;
  height: 16px;
  padding: 0 4px;
  border-radius: 2px;
  background: #ffe58f;
  color: #ad6800;
  font-size: 10px;
  line-height: 16px;
}

.fc-draft-tag {
  flex-shrink: 0;
  height: 16px;
  padding: 0 4px;
  border-radius: 2px;
  background: #f2f3f5;
  color: #646566;
  font-size: 10px;
  line-height: 16px;
}

.fc-card-arrow {
  flex-shrink: 0;
  color: #c8c9cc;
  font-size: 14px;
}

.fc-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 12px;
  color: #969799;
}

.fc-meta-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fc-meta-divider {
  color: #dcdee0;
}
</style>
