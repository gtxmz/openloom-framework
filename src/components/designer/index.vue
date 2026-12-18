<template>
  <div class="designer-container">
    <!-- 右上角全屏按钮 -->
    <div v-if="props.showFullScreen && !isFullscreen" class="fullscreen-toggle" @click="toggleFullscreen">
      <i :class="'iconfont'">
        <FullScreen style="height: 14px; width: 14px" />
      </i>
    </div>
    <!-- 顶部工具栏 -->
    <div class="designer-toolbar">
      <div class="toolbar-left">
        <span class="designer-title"><slot name="title">可视化页面设计器</slot></span>
      </div>
      <div class="toolbar-center">
        <!-- 设备切换：根据 platform prop 决定显示方式 -->
        <el-radio-group v-if="props.platform === 'all'" v-model="designerStore.device" @change="onDeviceChange">
          <el-radio-button value="pc">
            <el-icon><Monitor /></el-icon> 电脑
          </el-radio-button>
          <el-radio-button value="mobile">
            <el-icon><Cellphone /></el-icon> 手机
          </el-radio-button>
        </el-radio-group>
        <div v-else class="device-label">
          <el-icon v-if="props.platform === 'pc'"><Monitor /></el-icon>
          <el-icon v-else><Cellphone /></el-icon>
          <span>{{ props.platform === "pc" ? "电脑" : "手机" }}</span>
        </div>
      </div>
      <div class="toolbar-right">
        <!-- 撤销/重做 -->
        <el-tooltip content="撤销" placement="top" :show-after="500">
          <div
            class="toolbar-btn"
            :class="{ disabled: !designerStore.canUndo }"
            @click="designerStore.canUndo && designerStore.undo()"
          >
            <Icon icon="carbon:undo" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip content="重做" placement="top" :show-after="500">
          <div
            class="toolbar-btn"
            :class="{ disabled: !designerStore.canRedo }"
            @click="designerStore.canRedo && designerStore.redo()"
          >
            <Icon icon="carbon:redo" width="20" />
          </div>
        </el-tooltip>
        <el-divider direction="vertical" />
        <!-- 功能按钮 -->
        <el-tooltip content="预览" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="handlePreview">
            <Icon icon="ep:view" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip content="清除无效配置（如数据源为接口时删除多余的静态数据等）" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="handleCleanConfig">
            <Icon icon="ep:brush" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip content="导出JSON" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="handleExportJSON">
            <Icon icon="ep:download" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip content="导入JSON" placement="top" :show-after="500">
          <div class="toolbar-btn" @click="handleImportJSON">
            <Icon icon="ep:upload" width="20" />
          </div>
        </el-tooltip>
        <el-tooltip content="清空画布" placement="top" :show-after="500">
          <div class="toolbar-btn danger" @click="handleClear">
            <Icon icon="ep:delete" width="20" />
          </div>
        </el-tooltip>
        <el-divider direction="vertical" />
        <el-tooltip content="保存 (Ctrl+S)" placement="top" :show-after="500">
          <div class="toolbar-btn" :class="{ 'is-loading': props.saving }" @click="handleSave">
            <Icon v-if="!props.saving" icon="carbon:save" width="20" />
            <el-icon v-else class="is-loading"><Loading /></el-icon>
          </div>
        </el-tooltip>
      </div>
    </div>

    <!-- 主体区域 -->
    <div class="designer-main">
      <!-- 最左侧切换列（无数据模型时隐藏"模型"入口） -->
      <SidebarToggle v-model="activePanel" :show-model="hasDataModel" />

      <!-- 面板区域：根据 activePanel 显示对应面板，为 null 时不显示 -->
      <div v-if="activePanel" class="designer-left">
        <ComponentPanel v-if="activePanel === 'component'" />
        <SourcePanel v-else-if="activePanel === 'source'" />
        <OutlinePanel v-else-if="activePanel === 'outline'" />
        <ApiPanel v-else-if="activePanel === 'api'" />
        <ModelPanel v-else-if="activePanel === 'model'" />
      </div>

      <!-- 中间画布 -->
      <div class="designer-center">
        <DesignCanvas />
      </div>

      <!-- 右侧属性面板 -->
      <div class="designer-right" :class="{ collapsed: propertyPanelCollapsed }">
        <PropertyPanel />
      </div>

      <!-- 属性面板折叠/展开把手 -->
      <div
        class="property-toggle"
        :class="{ collapsed: propertyPanelCollapsed }"
        :title="propertyPanelCollapsed ? '展开属性面板' : '折叠属性面板'"
        @click="propertyPanelCollapsed = !propertyPanelCollapsed"
      >
        <el-icon><DArrowRight v-if="!propertyPanelCollapsed" /><DArrowLeft v-else /></el-icon>
      </div>
    </div>

    <!-- 预览弹窗 -->
    <PreviewDialog v-model:visible="previewVisible" />
    <!-- JSON查看弹窗 -->
    <JsonViewDialog v-model:visible="jsonViewVisible" />
    <!-- 导入弹窗 -->
    <ImportDialog v-model:visible="importVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, provide, ref, toRef, watch } from "vue";
import { onBeforeRouteLeave, RouteLocationNormalizedLoadedGeneric, useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import { useGlobalStore } from "@/stores/modules/global";
import { useTabsStore } from "@/stores/modules/tabs";
import { DESIGNER_INJECTION_KEY, useDesignerInstance } from "./hooks/useDesigner";
import { Cellphone, DArrowLeft, DArrowRight, FullScreen, Loading, Monitor } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import SidebarToggle from "./panels/SidebarToggle.vue";
import ComponentPanel from "./panels/ComponentPanel.vue";
import SourcePanel from "./panels/SourcePanel.vue";
import OutlinePanel from "./panels/OutlinePanel.vue";
import ApiPanel from "./panels/ApiPanel.vue";
import ModelPanel from "./panels/ModelPanel.vue";
import DesignCanvas from "./canvas/DesignCanvas.vue";
import PropertyPanel from "./panels/PropertyPanel.vue";
import { ImportDialog, JsonViewDialog, PreviewDialog } from "./preview";
import type { DesignerPlatform, DeviceType, PageSchema, SidebarPanelType } from "./types";
import { DESIGNER_DATA_MODEL_KEY } from "./types";
import type { DataModel } from "@/components/WorkflowEditor/types";
import {
  collectPropValidationIssues,
  formatPropValidationIssues,
  type PropValidationIssue
} from "./utils/propValidation";
import { Icon } from "@iconify/vue/offline";
import { loadOnlineComponents } from "./online/registerOnline";

defineOptions({ name: "DesignerView" });

// 定义组件 Props
const props = withDefaults(
  defineProps<{
    /** 外部传入的初始 Schema，父组件可通过此属性预设设计器内容 */
    schema?: PageSchema;
    /** 是否正在保存，由父组件控制 */
    saving?: boolean;
    /** 是否显示全屏按钮 */
    showFullScreen?: boolean;
    /** 数据模型（由父组件传入，用于字段绑定和模型面板展示） */
    dataModel?: DataModel[];
    /** 设计器支持的平台范围（由父组件决定） */
    platform?: DesignerPlatform;
    /** 字段来源模式：free=可自定义/模型切换；modelOnly=只能绑定模型字段（业务视图设计器） */
    fieldSourceMode?: "free" | "modelOnly";
  }>(),
  {
    saving: false,
    showFullScreen: true,
    dataModel: () => [],
    platform: "pc",
    fieldSourceMode: "free"
  }
);

// 定义组件事件
const emit = defineEmits<{
  /** 保存事件，父组件可通过 @save 监听并获取当前 PageSchema */
  save: [schema: PageSchema];
}>();

// 创建设计器实例级状态，通过 provide/inject 提供给所有子组件
const designerStore = useDesignerInstance();
// 设置设计器平台参数（只读，由外部 prop 决定），并在 prop 变化时同步到实例状态
// （编辑模式从后端获取平台为异步操作，需 watch 才能保证组件列表/属性面板等实时更新）
designerStore.setDesignerPlatform(props.platform ?? "all");
watch(
  () => props.platform,
  p => designerStore.setDesignerPlatform(p ?? "all")
);
// 字段来源模式（只读，由外部 prop 决定）
designerStore.setFieldSourceMode(props.fieldSourceMode ?? "free");
watch(
  () => props.fieldSourceMode,
  m => designerStore.setFieldSourceMode(m ?? "free")
);
// 数据模型就绪后按字段字典归一控件属性（存量 schema 与运行时补全口径对齐；幂等）
watch(
  () => props.dataModel,
  models => {
    if (models?.length) designerStore.normalizeDictProps(models);
  },
  { immediate: true }
);
provide(DESIGNER_INJECTION_KEY, designerStore);
// 提供数据模型给子面板（ModelPanel、AttributePanel 等）
provide(DESIGNER_DATA_MODEL_KEY, toRef(props, "dataModel"));
// 数据模型非空时才展示左侧"模型"入口
const hasDataModel = computed(() => !!props.dataModel?.length);

const globalStore = useGlobalStore();
const tabsStore = useTabsStore();
let route: RouteLocationNormalizedLoadedGeneric | null = null;
if (window.useRouter) route = useRoute();

// 当前激活的左侧面板：component / source / outline，null 表示不显示面板
const activePanel = ref<SidebarPanelType | null>("component");

// 兜底：模型面板已打开时 dataModel 变空（父组件异步置空），自动收起面板，避免入口消失但面板残留
watch(hasDataModel, val => {
  if (!val && activePanel.value === "model") {
    activePanel.value = null;
  }
});

// 弹窗可见状态
const previewVisible = ref(false);
const jsonViewVisible = ref(false);
const importVisible = ref(false);

// 全屏状态（应用内最大化，与全局 maximize 一致）
const { maximize: isFullscreen } = storeToRefs(globalStore);
// 属性面板折叠状态
const propertyPanelCollapsed = ref(false);

// 是否有未保存的更改（初始为 false，内容发生变更后为 true，保存成功后重置为 false）
const hasUnsavedChanges = ref(false);

// 标记是否已通过 schema prop 导入过内容（避免 onMounted 的 initDesigner 覆盖已导入的 schema）
let schemaImported = false;

// 标记是否已被 keep-alive deactivated 过，避免首次挂载时 onActivated 重复注册 keydown
let wasDeactivated = false;

/** 切换全屏（应用内最大化） */
function toggleFullscreen() {
  globalStore.setGlobalState("maximize", !isFullscreen.value);
}

/** 键盘事件：F11 切换全屏，Ctrl+S 保存 */
function handleKeydown(e: KeyboardEvent) {
  if (e.key === "F11") {
    e.preventDefault();
    toggleFullscreen();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "s") {
    e.preventDefault();
    handleSave();
  }
}

/** 选中并滚动到指定组件（校验问题与 AI 校验条目共用） */
function locateComponent(componentId: string) {
  designerStore.selectComponent(componentId);
  // 组件可能位于折叠容器或未激活页签内，滚动无效时仅保留选中态
  requestAnimationFrame(() => {
    document
      .querySelector(`.design-canvas [data-component-id="${componentId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

/** 选中并滚动到校验问题组件，便于用户直接修改 */
function focusValidationIssue(issue: PropValidationIssue) {
  locateComponent(issue.componentId);
}

/** 保存：先做属性校验，通过后触发 save 事件，将当前 PageSchema 传递给父组件 */
function handleSave() {
  if (props.saving) {
    return;
  }
  const schema = designerStore.exportSchema();
  // 属性校验不通过时阻断保存，未保存标记保持（避免关闭页签时不再提示）
  const issues = collectPropValidationIssues(schema, designerStore.designerPlatform);
  if (issues.length > 0) {
    ElMessageBox.alert(
      `以下组件存在未完成配置，请补齐后再保存：\n${formatPropValidationIssues(issues)}`,
      "属性校验未通过",
      { type: "warning", confirmButtonText: "知道了", customStyle: { whiteSpace: "pre-wrap" } }
    );
    focusValidationIssue(issues[0]);
    return;
  }
  emit("save", schema);
  hasUnsavedChanges.value = false;
  // 重置 isDirty，使下一次变更能重新触发 watcher
  designerStore.isDirty = false;
}

// 监听设计器的 isDirty 状态，一旦发生变更则标记为未保存
watch(
  () => designerStore.isDirty,
  (dirty: boolean) => {
    if (dirty) {
      hasUnsavedChanges.value = true;
    }
  }
);

// 监听外部传入的 schema prop，自动导入到设计器
watch(
  () => props.schema,
  newSchema => {
    if (newSchema) {
      designerStore.importSchema(newSchema);
      schemaImported = true;
      // 初始导入不算未保存的修改
      designerStore.isDirty = false;
      hasUnsavedChanges.value = false;
      // 数据模型可能已就绪（schema 晚于 dataModel 到达），导入后补一次字典归一
      if (props.dataModel?.length) designerStore.normalizeDictProps(props.dataModel);
    }
  },
  { immediate: true }
);

/** 检查是否有未保存的更改 */
function checkUnsavedChanges(): boolean {
  return hasUnsavedChanges.value || designerStore.isDirty;
}

/** 页签关闭守卫：未保存时弹出确认框，用户取消则阻止页签关闭 */
async function tabCloseGuard(): Promise<boolean> {
  if (checkUnsavedChanges()) {
    return window.confirm("当前页面有未保存的内容，确定要关闭吗？");
  }
  return true;
}

/** 页面关闭前提醒：存在未保存内容时弹出浏览器确认弹窗 */
function handleBeforeUnload(e: BeforeUnloadEvent) {
  // 同时检查本地状态和设计器 dirty 标志，确保不遗漏
  if (checkUnsavedChanges()) {
    e.preventDefault();
    // 兼容旧版浏览器（Chrome < 119 等）
    e.returnValue = "";
  }
}

/** 初始化设计器 */
onMounted(() => {
  // 若已通过 schema prop 导入内容则跳过初始化，避免覆盖已导入的 schema
  if (!schemaImported) {
    designerStore.initDesigner();
  }
  window.addEventListener("keydown", handleKeydown);
  // beforeunload 始终保留在 window 上，确保 tab 关闭时能拦截
  window.addEventListener("beforeunload", handleBeforeUnload);
  // 注册页签关闭守卫：未保存时阻止页签被关闭
  if (tabsStore && route) tabsStore.addBeforeCloseGuard(route.fullPath, tabCloseGuard);
  // 异步拉取已发布在线组件元数据（失败静默，不阻断设计器）
  void loadOnlineComponents();
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
  window.removeEventListener("beforeunload", handleBeforeUnload);
  // 移除页签关闭守卫
  if (tabsStore && route) tabsStore.removeBeforeCloseGuard(route.fullPath);
});

// keep-alive 场景：激活时重新注册 keydown（首次挂载已由 onMounted 注册，跳过）
onActivated(() => {
  if (wasDeactivated) {
    window.addEventListener("keydown", handleKeydown);
    // 在组件库编辑保存后返回设计器时刷新物料注册
    void loadOnlineComponents();
  }
});
onDeactivated(() => {
  wasDeactivated = true;
  window.removeEventListener("keydown", handleKeydown);
});

// SPA 路由跳转拦截：未保存时弹出确认框
if (window.useRouter) {
  onBeforeRouteLeave(() => {
    if (checkUnsavedChanges()) {
      const confirmed = window.confirm("当前页面有未保存的内容，确定要离开吗？");
      if (!confirmed) return false;
    }
    return true;
  });
}
/** 设备类型切换 */
function onDeviceChange(value: string | number | boolean | undefined) {
  console.log("[Designer] 设备切换:", value as DeviceType);
}

/** 预览 */
function handlePreview() {
  previewVisible.value = true;
}

/** 清除无效配置 */
function handleCleanConfig() {
  const count = designerStore.cleanInvalidConfig();
  if (count === 0) {
    ElMessage.info("当前配置无需清理");
  } else {
    ElMessage.success(`已清除 ${count} 个组件的无效配置`);
  }
}

/** 导出JSON */
function handleExportJSON() {
  jsonViewVisible.value = true;
}

/** 导入JSON */
function handleImportJSON() {
  importVisible.value = true;
}

/** 清空画布 */
async function handleClear() {
  try {
    await ElMessageBox.confirm("确定要清空画布吗？此操作不可恢复。", "确认清空", {
      confirmButtonText: "确认",
      cancelButtonText: "取消",
      type: "warning"
    });
    designerStore.clearCanvas();
    ElMessage.success("画布已清空");
  } catch {
    // 用户取消
  }
}

// 暴露给父组件使用
defineExpose({
  /** 是否有未保存的更改 */
  hasUnsavedChanges,
  /** 手动触发保存 */
  save: handleSave,
  /** 导出当前画布 Schema（供保存草稿/发布等自定义保存流程使用） */
  getSchema: () => designerStore.exportSchema(),
  /** 选中并滚动到指定组件（供 AI 校验条目定位） */
  locateComponent,
  /** 标记画布有未保存修改（外部回灌内容后调用：schema 导入会清空 dirty 状态） */
  markDirty() {
    designerStore.isDirty = true;
    hasUnsavedChanges.value = true;
  },
  /** 清除未保存标记（外部完成保存后调用） */
  clearDirty() {
    designerStore.isDirty = false;
    hasUnsavedChanges.value = false;
  }
});
</script>

<style scoped lang="scss">
.designer-container {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.designer-toolbar {
  display: flex;
  align-items: center;
  min-height: 48px;
  padding: 0 10px;
  background: #fff;
  border-bottom: 1px solid #dcdfe6;
  box-shadow: 0 1px 4px rgb(0 0 0 / 8%);

  .toolbar-left {
    width: calc((100% - 250px) / 2);
    flex-shrink: 0;

    .designer-title {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 600;
      color: #303133;
      word-break: break-all;
      white-space: normal;
      line-height: 1.3;
    }
  }

  .toolbar-center {
    width: 250px;
    flex-shrink: 0;
    display: flex;
    justify-content: center;
  }

  .device-label {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #606266;
    font-size: 14px;
  }

  .toolbar-right {
    width: calc((100% - 250px) / 2);
    flex-shrink: 0;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 4px;

    .toolbar-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 5px;
      cursor: pointer;
      color: #606266;
      transition:
        color 0.2s,
        background-color 0.2s;

      &:hover {
        color: var(--el-color-primary);
        background-color: var(--el-color-primary-light-9);
      }

      &.disabled {
        color: #c0c4cc;
        cursor: not-allowed;
        pointer-events: none;
      }

      &.danger {
        color: var(--el-color-danger);
        &:hover {
          background-color: var(--el-color-danger-light-9);
        }
      }
    }
  }
}

.designer-main {
  display: flex;
  flex: 1;
  overflow: hidden;
  position: relative;
}

.designer-left {
  width: 300px;
  overflow-y: auto;
  background: #f5f7fa;
  border-right: 1px solid #dcdfe6;
  flex-shrink: 0;
}

.designer-center {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #e8e8e8;
  padding: 10px 10px 0 10px;
  display: flex;
  flex-direction: column;
}

.designer-right {
  width: 320px;
  overflow: hidden;
  background: #fff;
  border-left: 1px solid #dcdfe6;
  flex-shrink: 0;
  transition:
    width 0.3s ease,
    border-left-width 0.3s ease;

  &.collapsed {
    width: 0;
    border-left-width: 0;
  }
}

// 属性面板折叠/展开把手
.property-toggle {
  position: absolute;
  top: 50%;
  right: 320px;
  transform: translateY(-50%);
  z-index: 20;
  width: 16px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 4px 0 0 4px;
  cursor: pointer;
  color: #606266;
  font-size: 12px;
  transition:
    right 0.3s ease,
    color 0.2s,
    background 0.2s;

  &:hover {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  &.collapsed {
    right: 0;
  }
}

// 右上角全屏按钮
.fullscreen-toggle {
  position: absolute;
  top: -27px;
  right: -27px;
  z-index: 999;
  width: 55px;
  height: var(--layout-header-height);
  cursor: pointer;
  background-color: var(--el-color-info);
  border-radius: 50%;
  opacity: 0.9;
  &:hover {
    background-color: var(--el-color-info-dark-2);
  }
  .iconfont {
    position: relative;
    top: 60%;
    left: 22%;
    font-size: 14px;
    color: #ffffff;
  }
}
</style>
