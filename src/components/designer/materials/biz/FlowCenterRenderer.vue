<template>
  <div class="flow-center-renderer" :class="{ 'is-design': isDesign }" :style="style">
    <!-- 头部行：左标题区 + 右操作区（两个插槽；设计态可拖拽挂载子组件） -->
    <div class="fc-header">
      <!-- 设计态：两个可拖拽槽位 -->
      <template v-if="isDesign">
        <div
          v-for="zone in headerZones"
          :key="zone.key"
          class="fc-slot-zone"
          :class="[zone.className, { 'is-empty': !zone.children.length }]"
        >
          <draggable
            :model-value="zone.children"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="fc-slot-draggable"
            data-container-type="tableHeader"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @end="handleDragEnd"
            @update:model-value="children => onZoneUpdate(zone.key, children)"
          >
            <template #item="{ element }">
              <span
                class="fc-slot-child"
                :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
                @click.stop="designerContext?.selectComponent(element.id)"
              >
                <span
                  v-if="designerContext?.selectedComponentId === element.id"
                  class="fc-slot-child-toolbar"
                  @mousedown.stop
                  @click.stop
                >
                  <span class="fc-slot-child-label">{{ getComponentDisplayName(element) }}</span>
                  <span class="fc-slot-child-actions">
                    <el-icon title="复制" @click.stop="designerContext?.copyComponent(element.id)"><CopyDocument /></el-icon>
                    <el-icon title="删除" @click.stop="removeZoneChild(zone.key, element.id)"><Delete /></el-icon>
                  </span>
                </span>
                <span class="fc-slot-child-content">
                  <ComponentRenderer :schema="element" mode="design" />
                </span>
              </span>
            </template>
          </draggable>
          <span v-if="!zone.children.length" class="fc-slot-hint">{{ zone.hint }}</span>
        </div>
      </template>
      <!-- 预览/运行态：渲染插槽内组件 -->
      <template v-else>
        <div class="fc-header-left">
          <ComponentRenderer v-for="child in headerChildren" :key="child.id" :schema="child" :mode="mode" />
        </div>
        <div class="fc-header-right">
          <ComponentRenderer v-for="child in headerRightChildren" :key="child.id" :schema="child" :mode="mode" />
        </div>
      </template>
    </div>

    <!-- 固定内置 5 标签面板（标签名为全量数量，面板内显示条数由属性面板配置）；标签头右侧固定刷新入口 -->
    <div class="fc-tabs-wrap">
      <el-tabs v-model="activeTab" class="fc-tabs">
        <el-tab-pane v-for="t in FLOW_CENTER_TAB_DEFS" :key="t.key" :label="tabLabel(t)" :name="t.key">
          <div class="fc-rows">
            <div v-for="(row, idx) in panels[t.key].rows" :key="row.id ?? idx" class="fc-row">
              <div class="fc-cell-title">
                <span
                  class="fc-title"
                  :class="{ 'is-unread': flowCenterRowUnread(t.key, row) }"
                  @click="onTitleClick(t.key, row)"
                >
                  {{ flowCenterRowTitle(t.key, row) }}
                </span>
                <el-tag v-if="flowCenterRowUnread(t.key, row)" size="small" class="fc-new-tag" disable-transitions>NEW</el-tag>
                <el-tag v-if="flowCenterRowDraft(t.key, row)" size="small" class="fc-draft-tag" disable-transitions>草稿</el-tag>
              </div>
              <template v-if="t.columns === 3">
                <div class="fc-cell-fixed">
                  <FlowUserLink :user-id="String(row.initiatorId ?? '')" :name="String(row.initiatorName ?? '')" @click.stop />
                </div>
                <div class="fc-cell-fixed fc-cell-date">{{ flowCenterDateOnly(row.submitTime) }}</div>
              </template>
              <div v-else class="fc-cell-fixed fc-cell-date">{{ flowCenterRowExtra(t.key, row) }}</div>
            </div>
            <div v-if="loading[t.key]" class="fc-empty">加载中...</div>
            <div v-else-if="!panels[t.key].rows.length" class="fc-empty">暂无数据</div>
          </div>
        </el-tab-pane>
      </el-tabs>
      <span class="fc-tabs-refresh">
        <el-tooltip :enterable="false" effect="dark" placement="top">
          <template #content>刷新</template>
          <el-button circle plain type="primary" @click="onRefresh">
            <Icon :class="{ loading: refreshing }" icon="ep:refresh" width="20" />
          </el-button>
        </el-tooltip>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, provide, reactive, ref, watch, onMounted, defineAsyncComponent } from "vue";
import { routerKey, type Router } from "vue-router";
import { CopyDocument, Delete } from "@element-plus/icons-vue";
import { Icon } from "@iconify/vue/offline";
import draggable from "vuedraggable-es";
import FlowUserLink from "@/views/system/BizModule/FlowUserLink.vue";
import { flowApi } from "@/api/modules/system/flow";
import {
  FLOW_CENTER_TAB_DEFS,
  requestFlowCenterPage,
  flowCenterDateOnly,
  flowCenterRowDraft,
  flowCenterRowTitle,
  flowCenterRowExtra,
  flowCenterRowUnread,
  type FlowCenterTabKey
} from "@/utils/flowCenterQuery";
import { useReturnRefresh } from "@/hooks/useReturnRefresh";
import { getComponentDisplayName } from "../../components";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { CONTAINER_COMPONENT_ID_KEY } from "../../hooks/useContainerContext";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineOptions({ name: "FlowCenterRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  style?: Record<string, any>;
  eventHandlers?: Record<string, (...args: any[]) => void>;
}>();

const isDesign = computed(() => props.mode === "design");

// inject 设计器上下文（设计态用于选中/复制插槽内子组件）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

// provide 自身组件 ID：插槽内的子组件在事件代码中用 containerComponentId 引用本组件（如"查看全部"）
provide(CONTAINER_COMPONENT_ID_KEY, computed(() => props.schema.id));

// vue-router 实例：/bizForm 新页签解析完整地址、/flowCenterDetail 站内跳转（无 router 上下文时回退字符串拼接）
const router = inject(routerKey, null) as Router | null;

const p = computed(() => props.schema.props || {});
const panelSize = computed(() => Number(p.value.panelSize) || 10);

// ============================================================
// 头部插槽（headerChildren 标题区 / headerRightChildren 操作区）
// ============================================================
type SlotKey = "header" | "headerRight";

const headerChildren = computed<ComponentSchema[]>(() => props.schema.headerChildren ?? []);
const headerRightChildren = computed<ComponentSchema[]>(() => props.schema.headerRightChildren ?? []);

const headerZones = computed(() => [
  { key: "header" as SlotKey, className: "fc-slot-zone-left", children: headerChildren.value, hint: "拖拽组件到标题区" },
  { key: "headerRight" as SlotKey, className: "fc-slot-zone-right", children: headerRightChildren.value, hint: "拖拽组件到操作区" }
]);

const SLOT_FIELD: Record<SlotKey, "headerChildren" | "headerRightChildren"> = {
  header: "headerChildren",
  headerRight: "headerRightChildren"
};

function onZoneUpdate(slotKey: SlotKey, children: ComponentSchema[]) {
  props.schema[SLOT_FIELD[slotKey]] = children;
  designerContext?.pushHistory("更新流程中心插槽组件");
}

function removeZoneChild(slotKey: SlotKey, id: string) {
  const field = SLOT_FIELD[slotKey];
  props.schema[field] = (props.schema[field] ?? []).filter(c => c.id !== id);
  designerContext?.pushHistory("移除流程中心插槽组件");
  if (designerContext?.selectedComponentId === id) {
    designerContext.selectComponent(props.schema.id);
  }
}

// ============================================================
// 固定内置标签定义（columns=3：标题 | 提交人 | 提交日期；columns=2：组合串 | 附加列）
// ============================================================
type TabKey = FlowCenterTabKey;

const activeTab = ref<TabKey>("todo");

const panels = reactive<Record<TabKey, { rows: Record<string, any>[]; total: number }>>({
  todo: { rows: [], total: 0 },
  done: { rows: [], total: 0 },
  cc: { rows: [], total: 0 },
  overdue: { rows: [], total: 0 },
  mine: { rows: [], total: 0 }
});

const loading = reactive<Record<TabKey, boolean>>({ todo: false, done: false, cc: false, overdue: false, mine: false });

function tabLabel(t: { key: TabKey; label: string; showCount: boolean }): string {
  return t.showCount ? `${t.label}(${panels[t.key].total})` : t.label;
}

// ============================================================
// 设计态示例行（零请求，展示各面板行布局与未读样式）
// ============================================================
const SAMPLE_ROWS: Record<TabKey, Record<string, any>[]> = {
  todo: [
    { id: "1001", instanceId: "801", instanceTitle: "张三的差旅报销申请", initiatorId: "1", initiatorName: "张三", submitTime: "2026-01-01 09:30:00", isRead: false },
    { id: "1002", instanceId: "802", instanceTitle: "李四的请假申请", initiatorId: "2", initiatorName: "李四", submitTime: "2026-01-02 14:20:00", isRead: true }
  ],
  done: [
    { id: "2001", instanceId: "803", instanceTitle: "王五的采购申请", initiatorId: "3", initiatorName: "王五", submitTime: "2026-01-03 10:00:00", createTime: "2026-01-03 10:30:00", finishTime: "2026-01-03 11:05:00" },
    { id: "2002", instanceId: "804", instanceTitle: "赵六的用章申请", initiatorId: "4", initiatorName: "赵六", submitTime: "2026-01-04 15:10:00", createTime: "2026-01-04 15:40:00", finishTime: "2026-01-04 16:20:00" }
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

// ============================================================
// 数据查询（5 面板并发；标签数量=接口 total 全量数）
// ============================================================
async function fetchPanel(key: TabKey) {
  loading[key] = true;
  try {
    const page = await requestFlowCenterPage(key, { pageNum: 1, pageSize: panelSize.value });
    panels[key].rows = page.data;
    panels[key].total = page.total;
  } finally {
    loading[key] = false;
  }
}

function loadAll() {
  if (isDesign.value) return;
  // 各面板独立失败（错误提示由全局拦截器接管）
  FLOW_CENTER_TAB_DEFS.forEach(t => fetchPanel(t.key).catch(() => {}));
}

/** 任一标签在加载中即视为刷新中（刷新按钮的转圈指示） */
const refreshing = computed(() => FLOW_CENTER_TAB_DEFS.some(t => loading[t.key]));

/** 刷新按钮：重查全部标签的数据与数量（加载中忽略重复点击） */
function onRefresh() {
  if (refreshing.value) return;
  loadAll();
}

watch(panelSize, () => loadAll());

// ============================================================
// 行点击：标记查看 + 新页签打开（按类型分流）
// ============================================================
const { markOpened } = useReturnRefresh(loadAll, () => !isDesign.value);

/** 标记请求 fire-and-forget（失败弹错由全局拦截器接管，不阻塞跳转） */
function markRead(req: () => Promise<any>) {
  req().catch(() => {});
}

function removeRow(key: TabKey, row: Record<string, any>) {
  const panel = panels[key];
  panel.rows = panel.rows.filter(r => r !== row);
  panel.total = Math.max(0, panel.total - 1);
}

/** 打开业务表单：统一按实例打开，审批还是查看由服务端按「我是否还有该实例待办」判定 */
function openFlowForm(instanceId: string) {
  const query: Record<string, string> = { instanceId };
  const resolved = router?.resolve({ path: "/bizForm", query });
  window.open(resolved ? resolved.href : `/bizForm?${new URLSearchParams(query).toString()}`, "_blank");
}

function onTitleClick(key: TabKey, row: Record<string, any>) {
  if (isDesign.value) return;
  if (key === "todo") {
    // 待办：标记已查看（NEW 消失、行保留）→ 表单页
    markRead(() => flowApi().markTaskRead({ taskId: String(row.id ?? "") }));
    row.isRead = true;
    openFlowForm(String(row.instanceId ?? ""));
  } else if (key === "overdue") {
    // 超时：标记已查看（从超时列表消失）→ 表单页
    markRead(() => flowApi().markTaskRead({ taskId: String(row.id ?? "") }));
    removeRow("overdue", row);
    openFlowForm(String(row.instanceId ?? ""));
  } else if (key === "cc") {
    // 抄送：标记已查看（从抄送列表消失）→ 表单页
    markRead(() => flowApi().markCcRead({ ccId: String(row.id ?? "") }));
    removeRow("cc", row);
    openFlowForm(String(row.instanceId ?? ""));
  } else {
    // 已办/我的请求 → 表单页；我的请求列表的 id 即实例 id（该接口不返回 instanceId）
    openFlowForm(String(row.instanceId ?? row.id ?? ""));
  }
  markOpened();
}

// ============================================================
// 「查看全部」：站内标签页打开当前标签对应事宜的详情列表
// ============================================================
function openDetail() {
  const query = { tab: activeTab.value };
  if (router) {
    router.push({ path: "/flowCenterDetail", query });
    return;
  }
  window.open(`/flowCenterDetail?${new URLSearchParams(query).toString()}`, "_blank");
}

// ============================================================
// 生命周期
// ============================================================
onMounted(() => {
  if (isDesign.value) {
    (Object.keys(SAMPLE_ROWS) as TabKey[]).forEach(key => {
      panels[key].rows = SAMPLE_ROWS[key];
      panels[key].total = SAMPLE_ROWS[key].length;
    });
  } else {
    loadAll();
  }
});

defineExpose({
  /** 打开当前标签对应事宜的详情列表（站内标签页；供插槽内子组件事件 api.callMethod 调用） */
  openDetail,
  /** 重新查询全部标签的数据与数量 */
  refresh: loadAll
});
</script>

<style scoped lang="scss">
.flow-center-renderer {
  width: 100%;
  display: flex;
  flex-direction: column;

  /* 设计态：整体不响应鼠标交互（避免画布误触）；头部槽位区与标签头放开以保证拖拽/切换可交互 */
  &.is-design {
    pointer-events: none;

    .fc-slot-zone,
    .fc-tabs {
      pointer-events: auto;
    }

    /* 行区保持穿透（点击选中由画布容器接管；避免设计态误触用户卡片/跳转） */
    .fc-rows {
      pointer-events: none;
    }
  }
}

/* ==================== 头部行（两插槽） ==================== */
.fc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
}

.fc-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.fc-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 设计态槽位（仿业务列表工具栏插槽交互） */
.fc-slot-zone {
  position: relative;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 28px;
  padding: 2px 0;
}

.fc-slot-zone-left {
  flex: 1;
  min-width: 0;
}

.fc-slot-zone-right {
  flex-shrink: 0;
}

.fc-slot-zone.is-empty {
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  padding: 2px 8px;
  min-height: 30px;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.fc-slot-zone.is-empty:hover {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);
}

.fc-slot-draggable {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 24px;
  width: 100%;
}

.fc-slot-hint {
  font-size: 12px;
  color: #909399;
  pointer-events: none;
  user-select: none;
}

.fc-slot-child {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 1px 2px;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background 0.2s;
}

.fc-slot-child,
.fc-slot-child * {
  cursor: pointer !important;
  pointer-events: auto;
}

.fc-slot-child:hover {
  border-color: var(--el-color-primary);
}

.fc-slot-child.is-selected {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.fc-slot-child-toolbar {
  position: absolute;
  bottom: -20px;
  left: 0;
  height: 18px;
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--el-color-primary);
  color: white;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 0 0 4px 4px;
  z-index: 10;
  white-space: nowrap;
}

.fc-slot-child-actions .el-icon {
  cursor: pointer !important;
  margin-left: 3px;
  font-size: 14px;
}

.fc-slot-child-actions .el-icon:hover {
  opacity: 0.7;
}

/* ==================== 标签面板 ==================== */
.fc-tabs-wrap {
  position: relative;
  width: 100%;
}

.fc-tabs {
  width: 100%;

  :deep(.el-tabs__header) {
    margin-bottom: 6px;
  }

  /* 让位加在 nav-wrap 的 padding-right 上：标签滚动区会避开右侧按钮，
     而底线 ::after 按 padding box 计算宽度，仍然贯穿整条不断 */
  :deep(.el-tabs__nav-wrap) {
    padding-right: 40px;
  }
}

.fc-tabs-refresh {
  position: absolute;
  top: 0;
  right: 0;
  /* 宽度与 nav-wrap 的 padding-right 一致：按钮正好落在让位区内 */
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 行列表（无表头/无行线/无列线，各列左对齐） ==================== */
.fc-rows {
  display: flex;
  flex-direction: column;
}

.fc-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 8px;
  border-radius: 6px;
  transition: background-color 0.2s;
}

.fc-row:hover {
  background-color: var(--el-color-primary-light-9);
}

.fc-cell-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 150px;
  overflow: hidden;
}

.fc-title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  font-size: 13px;
  color: var(--el-text-color-primary);
  transition: color 0.2s;
}

.fc-title.is-unread {
  font-weight: 600;
}

.fc-title:hover {
  color: var(--el-color-primary);
}

.fc-new-tag {
  flex-shrink: 0;
  height: 16px;
  padding: 0 4px;
  font-size: 10px;
  --el-tag-bg-color: #ffe58f;
  --el-tag-border-color: #ffd666;
  --el-tag-text-color: #ad6800;
}

.fc-draft-tag {
  flex-shrink: 0;
  height: 16px;
  padding: 0 4px;
  font-size: 10px;
}

.fc-cell-fixed {
  flex-shrink: 0;
  width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}

.fc-cell-date {
  color: var(--el-text-color-regular);
}

.fc-empty {
  padding: 28px 0;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
