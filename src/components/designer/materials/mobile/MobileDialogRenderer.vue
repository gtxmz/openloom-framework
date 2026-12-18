<template>
  <div class="mobile-dialog-wrapper" :style="rootStyle">
    <!-- ==================== 设计模式：模拟对话框外观，展示三个可拖拽区域 ==================== -->
    <template v-if="isDesign">
      <div class="m-dialog-design">
        <!-- 标题区：customTitle=false 显示默认标题（返回图标 + 居中标题），true 时可拖拽 -->
        <div class="m-dialog-zone m-dialog-zone--header">
          <span class="m-dialog-zone-label">标题区</span>
          <div v-if="!customTitle" class="m-dialog-default-header">
            <van-icon name="arrow-left" class="m-dialog-default-back" />
            <span class="m-dialog-default-title">{{ title }}</span>
            <span class="m-dialog-default-spacer" />
          </div>
          <draggable
            v-else
            v-model="headerChildrenList"
            :group="zoneGroup"
            :animation="200"
            item-key="id"
            class="m-dialog-draggable"
            data-container-type="dialogHeader"
            ghost-class="m-dialog-ghost"
            :move="handleDragMove"
            @add="onZoneChildAdd('header')"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerContext?.selectedComponentId === element.id"
                @select="designerContext?.selectComponent(element.id)"
                @remove="designerContext?.removeComponent(element.id)"
                @copy="designerContext?.copyComponent(element.id)"
              />
            </template>
            <template #footer>
              <div class="m-dialog-empty-hint">拖入组件到此区域</div>
            </template>
          </draggable>
        </div>

        <!-- 内容区：始终可拖拽 -->
        <div class="m-dialog-zone m-dialog-zone--body">
          <span class="m-dialog-zone-label">内容区</span>
          <draggable
            v-model="childrenList"
            :group="zoneGroup"
            :animation="200"
            item-key="id"
            class="m-dialog-draggable"
            data-container-type="dialogBody"
            ghost-class="m-dialog-ghost"
            :move="handleDragMove"
            @add="onZoneChildAdd('body')"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerContext?.selectedComponentId === element.id"
                @select="designerContext?.selectComponent(element.id)"
                @remove="designerContext?.removeComponent(element.id)"
                @copy="designerContext?.copyComponent(element.id)"
              />
            </template>
            <template #footer>
              <div class="m-dialog-empty-hint">拖入组件到此区域</div>
            </template>
          </draggable>
        </div>

        <!-- 按钮区：customButtons=false 显示默认按钮（取消/确认占一行），true 时可拖拽 -->
        <div class="m-dialog-zone m-dialog-zone--footer">
          <span class="m-dialog-zone-label">按钮区</span>
          <div v-if="!customButtons" class="m-dialog-default-footer">
            <van-button size="small" plain>{{ cancelText }}</van-button>
            <van-button size="small" type="primary">{{ confirmText }}</van-button>
          </div>
          <draggable
            v-else
            v-model="footerChildrenList"
            :group="zoneGroup"
            :animation="200"
            item-key="id"
            class="m-dialog-draggable"
            data-container-type="dialogFooter"
            ghost-class="m-dialog-ghost"
            :move="handleDragMove"
            @add="onZoneChildAdd('footer')"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerContext?.selectedComponentId === element.id"
                @select="designerContext?.selectComponent(element.id)"
                @remove="designerContext?.removeComponent(element.id)"
                @copy="designerContext?.copyComponent(element.id)"
              />
            </template>
            <template #footer>
              <div class="m-dialog-empty-hint">拖入组件到此区域</div>
            </template>
          </draggable>
        </div>
      </div>
    </template>

    <!-- ==================== 预览/渲染模式：van-popup 弹层 ==================== -->
    <!-- 默认不显示，显隐通过 api.callMethod(open/close) 或 api.setVisible 控制 -->
    <van-popup
      v-else
      v-model:show="show"
      position="center"
      :round="dialogRound"
      :style="popupStyle"
      :close-on-click-overlay="closeOnClickOverlay"
      :z-index="VANT_Z_INDEX"
      :teleport="resolveVantTeleport()"
      class="m-dialog-popup"
      @open="handleOpen"
      @close="handleClose"
    >
      <div class="m-dialog">
        <!-- 标题区域 -->
        <!-- 自定义标题时改为块级布局：子组件按普通文档流排布（行内组件并排、块级组件独占一行），与画布一致 -->
        <div class="m-dialog-header" :class="{ 'm-dialog-header--custom': customTitle }">
          <template v-if="!customTitle">
            <van-icon name="arrow-left" class="m-dialog-back" @click="onBackClick" />
            <span class="m-dialog-title">{{ title }}</span>
            <span class="m-dialog-spacer" />
          </template>
          <template v-else>
            <ComponentRenderer v-for="child in headerChildrenList" :key="child.id" :schema="child" :mode="mode" />
          </template>
        </div>
        <!-- 内容区域：超过最大高度时滚动 -->
        <div class="m-dialog-body" :style="bodyStyle">
          <template v-if="childrenList.length">
            <ComponentRenderer v-for="child in childrenList" :key="child.id" :schema="child" :mode="mode" />
          </template>
          <div v-else class="m-dialog-body-empty">暂无内容</div>
        </div>
        <!-- 按钮区域 -->
        <!-- 自定义按钮时改为块级布局：子组件按普通文档流排布（避免 flex 拉伸导致标签等组件异常变高），与画布一致 -->
        <div class="m-dialog-footer" :class="{ 'm-dialog-footer--custom': customButtons }">
          <template v-if="!customButtons">
            <van-button size="small" class="m-dialog-btn" @click="onCancelClick">{{ cancelText }}</van-button>
            <van-button size="small" type="primary" class="m-dialog-btn" @click="onConfirmClick">{{ confirmText }}</van-button>
          </template>
          <template v-else>
            <ComponentRenderer v-for="child in footerChildrenList" :key="child.id" :schema="child" :mode="mode" />
          </template>
        </div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject, defineAsyncComponent } from "vue";
import draggable from "vuedraggable-es";
import CanvasItem from "../../canvas/CanvasItem.vue";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { RUNTIME_STATES_KEY, setRuntimeState } from "../../hooks/useRuntimeState";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";
import { VANT_Z_INDEX, resolveVantTeleport } from "./vantLayer";
import { normalizeDialogSize } from "./dialogSize";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

defineOptions({ name: "MobileDialogRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计器上下文（设计模式使用）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);
// 运行时状态（预览/渲染模式使用，用于 api.setVisible 同步 hidden）
const runtimeStates = inject(RUNTIME_STATES_KEY, null);

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => props.style || {});

// ============================================================
// 属性读取
// ============================================================
/** 自定义标题：开启后标题区域可拖拽（隐藏默认返回图标+标题） */
const customTitle = computed(() => props.schema.props?.customTitle === true);
/** 自定义按钮：开启后按钮区域可拖拽（隐藏默认取消/确认按钮） */
const customButtons = computed(() => props.schema.props?.customButtons === true);
const title = computed(() => props.schema.props?.title || props.schema.label || "对话框");
const cancelText = computed(() => props.schema.props?.cancelText ?? "取消");
const confirmText = computed(() => props.schema.props?.confirmText ?? "确认");
const closeOnClickOverlay = computed(() => props.schema.props?.closeOnClickOverlay === true);
const bodyMaxHeight = computed(() => props.schema.props?.bodyMaxHeight || "60vh");

/** 弹窗宽度（默认 100% 占满屏幕宽度） */
const dialogWidth = computed(() => normalizeDialogSize(props.schema.props?.width));
/** 弹窗高度（默认 100% 占满屏幕高度） */
const dialogHeight = computed(() => normalizeDialogSize(props.schema.props?.height));

/** 是否全屏弹窗（宽度和高度均为 100%） */
const dialogFullScreen = computed(() => {
  return dialogWidth.value.trim() === "100%" && dialogHeight.value.trim() === "100%";
});

/** 弹层样式：默认占满整个区域，可手动修改宽度/高度应对特殊情况 */
const popupStyle = computed(() => ({
  width: dialogWidth.value,
  height: dialogHeight.value
}));

/** 非全屏（缩小尺寸）时显示圆角，全屏时圆角为 0 */
const dialogRound = computed(() => !dialogFullScreen.value);

// ============================================================
// 三个可拖拽区域的子组件列表（标题 / 内容 / 按钮）
// ============================================================
const headerChildrenList = computed({
  get() {
    return props.schema.headerChildren || [];
  },
  set(val: ComponentSchema[]) {
    props.schema.headerChildren = val;
  }
});

const childrenList = computed({
  get() {
    return props.schema.children || [];
  },
  set(val: ComponentSchema[]) {
    props.schema.children = val;
  }
});

const footerChildrenList = computed({
  get() {
    return props.schema.footerChildren || [];
  },
  set(val: ComponentSchema[]) {
    props.schema.footerChildren = val;
  }
});

/** 拖拽 group（普通多组件列表，与画布容器一致，允许拖入） */
const zoneGroup = { name: "designer", put: true };

/**
 * 区域子组件拖入后处理：记录历史并自动选中新拖入的组件（与 CanvasItem 容器行为一致）
 * 通过对比上一个历史快照找出新加入的组件
 */
function onZoneChildAdd(slot: "header" | "body" | "footer") {
  const slotKey: "headerChildren" | "children" | "footerChildren" =
    slot === "header" ? "headerChildren" : slot === "body" ? "children" : "footerChildren";
  const targetList = (props.schema[slotKey] as ComponentSchema[] | undefined) || [];
  const ctx = designerContext;
  if (!ctx) return;
  ctx.pushHistory("添加组件");
  const idx = ctx.historyIndex;
  if (idx > 0) {
    const prevSnapshot = ctx.history[idx - 1].snapshot;
    const findInSnapshot = (list: any[], id: string): any => {
      for (const comp of list) {
        if (comp.id === id) return comp;
        if (comp.children?.length) {
          const found = findInSnapshot(comp.children, id);
          if (found) return found;
        }
        if (comp.labelChildren?.length) {
          const found = findInSnapshot(comp.labelChildren, id);
          if (found) return found;
        }
        if (comp.headerChildren?.length) {
          const found = findInSnapshot(comp.headerChildren, id);
          if (found) return found;
        }
        if (comp.footerChildren?.length) {
          const found = findInSnapshot(comp.footerChildren, id);
          if (found) return found;
        }
      }
      return null;
    };
    const prevContainer = findInSnapshot(prevSnapshot.components, props.schema.id);
    const prevIds = new Set((prevContainer?.[slotKey] || []).map((c: any) => c.id));
    const newChild = targetList.find(c => !prevIds.has(c.id));
    if (newChild) {
      ctx.selectComponent(newChild.id);
    }
  }
}

// ============================================================
// 显隐控制（默认不显示弹层，显隐完全由 JS 控制）
// ============================================================
/**
 * 显隐控制：默认不显示弹层，显隐完全由 JS 控制
 * 唯一事实来源为运行时状态 hidden 字段（open/close 方法、api.setVisible 均写入该字段），
 * 最新一次调用生效；localVisible 仅作为未注入运行时状态时的兜底
 */
const localVisible = ref<boolean | null>(null);

const show = computed({
  get() {
    // 运行时状态（open/close/api.setVisible 写入）优先，最新调用生效
    const rs = runtimeStates?.[props.schema.id];
    if (rs?.hidden !== undefined) return !rs.hidden;
    // 无运行时状态：本地覆盖兜底
    if (localVisible.value !== null) return localVisible.value;
    // 画布手动隐藏（schema.hidden=true）不显示；未设置任何状态时默认不显示
    return props.schema.hidden !== undefined ? !props.schema.hidden : false;
  },
  set(val: boolean) {
    // 弹层被用户关闭（点击遮罩关闭时）清除本地覆盖并同步到运行时状态，
    // 后续 api.setVisible(id, true) 才能将 hidden 从 true 改为 false 重新打开
    if (!val) {
      localVisible.value = null;
      if (runtimeStates) {
        setRuntimeState(runtimeStates, props.schema.id, { hidden: true });
      }
    }
  }
});

/** 内容区样式：全屏时由 flex 占满剩余空间并滚动；非全屏时用 bodyMaxHeight 限制最大高度 */
const bodyStyle = computed(() => {
  const s: Record<string, any> = {};
  // 全屏模式下内容区自动占满剩余空间（.m-dialog-body 的 overflow-y: auto 负责滚动）
  if (!dialogFullScreen.value && bodyMaxHeight.value) {
    s.maxHeight = bodyMaxHeight.value;
    s.overflowY = "auto";
  }
  return s;
});

// ============================================================
// 事件处理
// ============================================================
function handleOpen() {
  props.eventHandlers?.open?.();
}

function handleClose() {
  props.eventHandlers?.close?.();
}

/** 点击返回图标：触发 back 事件并关闭对话框 */
function onBackClick() {
  close();
  props.eventHandlers?.back?.();
}

/** 点击取消按钮：触发 cancel 事件并关闭对话框 */
function onCancelClick() {
  close();
  props.eventHandlers?.cancel?.();
}

/** 点击确认按钮：触发 confirm 事件，不自动关闭（由事件代码通过 api.callMethod 关闭） */
function onConfirmClick() {
  props.eventHandlers?.confirm?.();
}

// ============================================================
// 暴露 API 方法（供 api.callMethod 调用）
// ============================================================
// open/close 与 api.setVisible 共用运行时状态通道（hidden 字段），
// 任一方式的最新调用都生效并覆盖前一次，互相可覆盖
function open() {
  localVisible.value = true;
  if (runtimeStates) {
    setRuntimeState(runtimeStates, props.schema.id, { hidden: false });
  }
}

function close() {
  localVisible.value = false;
  if (runtimeStates) {
    setRuntimeState(runtimeStates, props.schema.id, { hidden: true });
  }
}

defineExpose({ open, close });
</script>

<style scoped>
.mobile-dialog-wrapper {
  width: 100%;
}

/* ==================== 设计模式 ==================== */
.m-dialog-design {
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.m-dialog-zone {
  padding: 8px 10px;
}

.m-dialog-zone--header {
  border-bottom: 1px solid #f2f3f5;
  background: #fafafa;
}

.m-dialog-zone--body {
  min-height: 80px;
}

.m-dialog-zone--footer {
  border-top: 1px solid #f2f3f5;
  background: #fafafa;
}

.m-dialog-zone-label {
  display: block;
  font-size: 11px;
  color: #909399;
  margin-bottom: 6px;
  user-select: none;
  pointer-events: none;
}

/* 默认标题（返回图标 + 居中标题） */
.m-dialog-default-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;
  padding: 2px 0;
}

.m-dialog-default-back {
  font-size: 18px;
  color: #323233;
  flex-shrink: 0;
}

.m-dialog-default-title {
  flex: 1;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  color: #323233;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.m-dialog-default-spacer {
  width: 18px;
  flex-shrink: 0;
}

/* 默认按钮（取消 / 确认占一行） */
.m-dialog-default-footer {
  display: flex;
  gap: 10px;
  padding: 2px 0;
}

.m-dialog-default-footer :deep(.van-button) {
  flex: 1;
}

/* 拖拽区域 */
.m-dialog-draggable {
  min-height: 32px;
}

.m-dialog-empty-hint {
  color: #c8c9cc;
  font-size: 12px;
  text-align: center;
  padding: 8px 0;
}

.m-dialog-ghost {
  opacity: 0.4;
  border: 2px dashed #409eff !important;
  border-radius: 4px;
  background: rgba(64, 158, 255, 0.08);
}

/* ==================== 预览/渲染模式 ==================== */
/* 弹层默认占满整个屏幕（宽度/高度由属性控制，默认 100%），内部 flex 纵向布局 */
.m-dialog-popup {
  overflow: hidden;
  display: flex;
  /* 覆盖 Vant 居中弹层的全局 max-width: calc(100vw - 32px)：
     该规则会把 width:100% 压到「屏宽-32px」，两侧各露出 16px 遮罩；
     这里改为相对挂载容器（真机为视口、预览为手机框），宽度交由 width 属性决定 */
  max-width: 100%;
}

.m-dialog {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
}

.m-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 8px 12px;
  border-bottom: 1px solid #f2f3f5;
  flex-shrink: 0;
}

.m-dialog-back {
  font-size: 18px;
  color: #323233;
  cursor: pointer;
  flex-shrink: 0;
}

.m-dialog-title {
  flex: 1;
  text-align: center;
  font-size: 15px;
  font-weight: 600;
  color: #323233;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 自定义标题区域：块级布局，子组件按普通文档流排布（与画布一致：行内组件并排、块级组件独占一行） */
.m-dialog-header--custom {
  display: block;
}

.m-dialog-spacer {
  width: 18px;
  flex-shrink: 0;
}

.m-dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  -webkit-overflow-scrolling: touch;
}

.m-dialog-body-empty {
  text-align: center;
  color: #c8c9cc;
  font-size: 13px;
  padding: 24px 0;
}

.m-dialog-footer {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid #f2f3f5;
  flex-shrink: 0;
}

.m-dialog-btn {
  flex: 1;
}

/* 自定义按钮区域：块级布局，子组件按普通文档流排布（避免 flex 拉伸导致标签等组件异常变高） */
.m-dialog-footer--custom {
  display: block;
  gap: 0;
}
</style>
