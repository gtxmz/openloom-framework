<template>
  <div class="property-panel">
    <!-- 未选中组件或选中“页面”节点时显示页面设置 -->
    <div v-if="showPageSettings" class="panel-empty">
      <h4>页面设置</h4>
      <el-form label-position="top">
        <el-form-item label="页面名称">
          <el-input v-model="designerStore.pageSchema.pageName"/>
        </el-form-item>
        <el-form-item label="宽度">
          <el-input v-model="designerStore.pageSchema.pageProps!.width" placeholder="如: 100% 或 800px"/>
        </el-form-item>
        <el-form-item label="高度">
          <el-input v-model="designerStore.pageSchema.pageProps!.height" placeholder="如: auto 或 600px"/>
        </el-form-item>
        <el-form-item>
          <template #label>
            <span class="icon-container">
              内边距
              <IconHelp>栅格行会向左右各伸出「间隔」的一半用于形成列间距；<br/>
                此值小于最大栅格行间隔 ÷ 2 时（间隔默认 20px 即需 ≥ 10px）,<br/>
                行会超出页面边界、渲染页面出现横向滚动条。<br/>
                出现时可调大此值或调小栅格行的间隔。</IconHelp>
            </span>
          </template>
          <el-input v-model="designerStore.pageSchema.pageProps!.padding" placeholder="如: 20px"/>
        </el-form-item>
        <el-form-item label="外边距">
          <el-input v-model="designerStore.pageSchema.pageProps!.margin" placeholder="如: 0 auto"/>
        </el-form-item>
        <div class="custom-form-item">
          <span class="custom-form-item__label">背景色</span>
          <el-color-picker v-model="designerStore.pageSchema.pageProps!.background"/>
        </div>
        <el-form-item label="下拉刷新（仅移动端）">
          <el-switch v-model="pullRefreshEnabled"/>
        </el-form-item>
      </el-form>

      <!-- 水印设置 -->
      <el-divider content-position="left">水印设置</el-divider>
      <el-form v-if="watermark" label-position="top">
        <el-form-item label="启用水印">
          <el-switch v-model="watermark.enabled"/>
        </el-form-item>
        <template v-if="watermark?.enabled">
          <el-form-item label="水印文字">
            <el-input v-model="watermark.text" placeholder="请输入水印文字"/>
          </el-form-item>
          <el-form-item label="字体大小">
            <el-input-number v-model="watermark.fontSize" :min="8" :max="48" :step="1" controls-position="right"/>
          </el-form-item>
          <div class="custom-form-item">
            <span class="custom-form-item__label">文字颜色</span>
            <el-color-picker v-model="watermark.color"/>
          </div>
          <el-form-item label="透明度">
            <el-slider v-model="watermark.opacity" :min="0" :max="1" :step="0.05"/>
          </el-form-item>
          <el-form-item label="旋转角度">
            <el-input-number v-model="watermark.rotate" :min="-180" :max="180" :step="1" controls-position="right"/>
          </el-form-item>
        </template>
      </el-form>

      <!-- 页面生命周期事件 -->
      <el-divider content-position="left">页面生命周期事件</el-divider>
      <div class="page-lifecycle-list">
        <div v-for="lc in visiblePageEventDefs" :key="lc.name" class="event-item lifecycle-item">
          <div class="event-header">
            <span class="event-name">{{ lc.label }}</span>
            <span class="event-name-tag">{{ lc.name }}</span>
            <span v-if="lc.name === 'mountedAll'" class="lifecycle-scope-tag">全局</span>
            <span v-else-if="lc.name === DATA_LOADED_EVENT" class="lifecycle-scope-tag">业务视图</span>
          </div>
          <div class="event-desc">{{ lc.description }}</div>
          <div class="code-editor-trigger">
            <div v-if="getPageLifecycleCode(lc.name)" class="code-preview">
              <pre class="code-preview-text">{{ getPageLifecycleCode(lc.name) }}</pre>
            </div>
            <el-button type="primary" size="small" @click="openPageLifecycleCodeDialog(lc.name)">
              <el-icon>
                <Edit/>
              </el-icon>
              {{ getPageLifecycleCode(lc.name) ? "编辑代码" : "编写代码" }}
            </el-button>
          </div>
        </div>
      </div>

      <!-- 页面生命周期代码编辑对话框 -->
      <EventCodeDialog
          v-model:visible="pageLifecycleDialogVisible"
          :initial-code="pageLifecycleInitialCode"
          :event-params="pageLifecycleDialogParams"
          :context-params="pageEventContextParams"
          @confirm="onPageLifecycleCodeConfirm"
      />
    </div>

    <!-- 选中组件时显示属性编辑 -->
    <div v-else class="panel-content">
      <div class="panel-header">
        <span class="component-type">{{ selectedComponentLabel }}</span>
        <span class="component-id">ID: {{ selectedComponent?.id }}</span>
      </div>

      <el-tabs v-model="activeTab" class="panel-tabs">
        <el-tab-pane label="属性" name="attribute">
          <AttributePanel/>
        </el-tab-pane>
        <el-tab-pane label="样式" name="style">
          <StylePanel/>
        </el-tab-pane>
        <el-tab-pane label="事件" name="event">
          <EventPanel/>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed, defineAsyncComponent, ref, watch} from "vue";
import {Edit} from "@element-plus/icons-vue";
import {useDesigner, PAGE_NODE_ID} from "../hooks/useDesigner";
import {getComponentDisplayName} from "../components";
import type {EventParam} from "../types";
import {
  DATA_LOADED_DESCRIPTION,
  DATA_LOADED_EVENT,
  DATA_LOADED_LABEL,
  DATA_LOADED_PARAMS
} from "../utils/pageEvents";
import { getEventContextParams } from "../hooks/eventContext";
import AttributePanel from "./AttributePanel.vue";
import StylePanel from "./StylePanel.vue";
import EventPanel from "./EventPanel.vue";
import IconHelp from "@/components/IconHelp/index.vue";

const EventCodeDialog = defineAsyncComponent(() => import("./EventCodeDialog.vue"));

defineOptions({name: "PropertyPanel"});

const designerStore = useDesigner();

const activeTab = ref("attribute");

const selectedComponent = computed(() => designerStore.selectedComponent);

const selectedComponentLabel = computed(() => (selectedComponent.value ? getComponentDisplayName(selectedComponent.value) : ""));

// 未选中组件或选中“页面”节点时，展示页面设置
const showPageSettings = computed(() => !designerStore.selectedComponent || designerStore.selectedComponentId === PAGE_NODE_ID);

// 确保水印配置对象存在
function ensureWatermark() {
  if (!designerStore.pageSchema.pageProps) {
    designerStore.pageSchema.pageProps = {};
  }
  if (!designerStore.pageSchema.pageProps.watermark) {
    designerStore.pageSchema.pageProps.watermark = {
      enabled: false,
      text: "水印文字",
      fontSize: 16,
      color: "#000000",
      opacity: 0.15,
      rotate: -22
    };
  }
}

ensureWatermark();

// 监听 pageSchema 引用变化（初始化设计器、撤销/重做、导入Schema时会被整体替换），
// 同步重新确保 watermark 对象存在，避免模板访问 undefined 报错
watch(
    () => designerStore.pageSchema,
    () => ensureWatermark(),
    {flush: "sync"}
);

const watermark = computed(() => designerStore.pageSchema.pageProps?.watermark);

// 下拉刷新开关（仅移动端生效）：schema 中可能为 boolean 或 { enabled } 对象形式，面板统一按布尔值编辑
const pullRefreshEnabled = computed({
  get() {
    const pr = designerStore.pageSchema.pageProps?.pullRefresh;
    if (pr === false) return false;
    if (pr && typeof pr === "object") return pr.enabled !== false;
    return true;
  },
  set(val: boolean) {
    if (!designerStore.pageSchema.pageProps) {
      designerStore.pageSchema.pageProps = {};
    }
    designerStore.pageSchema.pageProps.pullRefresh = val;
    designerStore.isDirty = true;
  }
});

// ============================================================
// 页面级生命周期事件
// ============================================================

/** 页面级生命周期事件定义（双端通用，固定 4 项） */
interface PageLifecycleEventDef {
  name: string;
  label: string;
  description: string;
  /** 事件回调参数（仅业务视图专属事件有） */
  params?: EventParam[];
}

const pageLifecycleEventDefs: PageLifecycleEventDef[] = [
  {name: "mounted", label: "页面挂载完成", description: "页面挂载到 DOM 完成后触发"},
  {name: "mountedAll", label: "挂载完成（所有组件）", description: "页面中所有组件均挂载完成后触发"},
  {name: "beforeUnmount", label: "页面卸载前", description: "页面从 DOM 卸载之前触发"},
  {name: "unmounted", label: "页面卸载完成", description: "页面从 DOM 卸载完成后触发"}
];

/** 业务视图专属事件：仅视图设计器（fieldSourceMode=modelOnly）展示，动态页面不可见 */
const bizPageEventDefs: PageLifecycleEventDef[] = [
  {
    name: DATA_LOADED_EVENT,
    label: DATA_LOADED_LABEL,
    description: DATA_LOADED_DESCRIPTION,
    params: DATA_LOADED_PARAMS
  }
];

const isBizViewDesigner = computed(() => designerStore.fieldSourceMode === "modelOnly");

const visiblePageEventDefs = computed(() => [
  ...pageLifecycleEventDefs,
  ...(isBizViewDesigner.value ? bizPageEventDefs : [])
]);

/** 页面级事件的上下文参数：与运行时注入同源，页面无动态行上下文 */
const pageEventContextParams = getEventContextParams();

/** 获取页面生命周期事件的代码内容 */
function getPageLifecycleCode(lcName: string): string {
  return designerStore.pageSchema.pageLifecycleEvents?.[lcName]?.params?.code || "";
}

// 页面生命周期代码编辑对话框状态
const pageLifecycleDialogVisible = ref(false);
const pageLifecycleInitialCode = ref("");
const pageLifecycleEventName = ref("");
/** 当前编辑事件的回调参数（用于对话框展示与参数名校验） */
const pageLifecycleDialogParams = ref<EventParam[]>([]);

/** 打开页面生命周期事件的代码编辑对话框 */
function openPageLifecycleCodeDialog(lcName: string) {
  pageLifecycleEventName.value = lcName;
  pageLifecycleInitialCode.value = getPageLifecycleCode(lcName);
  pageLifecycleDialogParams.value =
      visiblePageEventDefs.value.find(def => def.name === lcName)?.params ?? [];
  pageLifecycleDialogVisible.value = true;
}

/** 页面生命周期事件代码确认回调 */
function onPageLifecycleCodeConfirm(code: string) {
  const lcName = pageLifecycleEventName.value;
  const paramNames = (visiblePageEventDefs.value.find(def => def.name === lcName)?.params ?? [])
      .map(param => param.name);
  if (!designerStore.pageSchema.pageLifecycleEvents) {
    designerStore.pageSchema.pageLifecycleEvents = {};
  }
  if (!designerStore.pageSchema.pageLifecycleEvents[lcName]) {
    designerStore.pageSchema.pageLifecycleEvents[lcName] = {type: "function", params: {paramNames, code: ""}};
  }
  if (!designerStore.pageSchema.pageLifecycleEvents[lcName].params) {
    designerStore.pageSchema.pageLifecycleEvents[lcName].params = {paramNames, code: ""};
  }
  designerStore.pageSchema.pageLifecycleEvents[lcName].params!.code = code;
  // 清除空代码
  if (!code.trim()) {
    delete designerStore.pageSchema.pageLifecycleEvents[lcName];
    if (Object.keys(designerStore.pageSchema.pageLifecycleEvents).length === 0) {
      delete designerStore.pageSchema.pageLifecycleEvents;
    }
  }
  designerStore.isDirty = true;
  designerStore.pushHistory("更新页面生命周期事件");
}
</script>

<style scoped lang="scss">
:deep(.el-form-item--default) {
  margin-bottom: 8px;
}

.property-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .panel-empty {
    padding: 16px;
    overflow-y: auto;

    h4 {
      margin: 0 0 16px;
      font-size: 14px;
      color: #303133;
    }

    :deep(.el-input-number) {
      width: 100%;
    }

    :deep(.el-slider) {
      padding: 0 8px;
    }

    .custom-form-item {
      margin-bottom: 18px;

      .custom-form-item__label {
        display: block;
        font-size: 12px;
        color: #606266;
        margin-bottom: 8px;
        line-height: 1;
      }
    }

    .page-lifecycle-list {
      .event-item {
        margin-bottom: 16px;
        padding: 12px;
        border: 1px solid #ebeef5;
        border-radius: 4px;

        &:hover {
          border-color: #409eff;
        }
      }

      .event-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 4px;

        .event-name {
          font-size: 13px;
          font-weight: 500;
          color: #303133;
        }

        .event-name-tag {
          font-size: 11px;
          color: #909399;
          background: #f4f4f5;
          padding: 1px 6px;
          border-radius: 3px;
          font-family: monospace;
        }

        .lifecycle-scope-tag {
          font-size: 11px;
          color: #e6a23c;
          background: #fdf6ec;
          padding: 1px 6px;
          border-radius: 3px;
        }
      }

      .event-desc {
        font-size: 12px;
        color: #909399;
        margin-bottom: 8px;
      }

      .code-editor-trigger {
        .code-preview {
          background: #f5f7fa;
          border: 1px solid #ebeef5;
          border-radius: 4px;
          padding: 8px;
          margin-bottom: 8px;
          max-height: 80px;
          overflow: hidden;

          .code-preview-text {
            margin: 0;
            font-size: 12px;
            color: #606266;
            font-family: monospace;
            white-space: pre-wrap;
            word-break: break-all;
          }
        }
      }
    }
  }

  .panel-content {
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;

    // 右侧多预留内边距，避免被右上角全屏按钮遮挡
    .panel-header {
      padding: 12px 56px 12px 16px;
      border-bottom: 1px solid #ebeef5;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;

      .component-type {
        font-size: 14px;
        font-weight: 500;
        color: #303133;
      }

      .component-id {
        font-size: 12px;
        color: #909399;
      }
    }

    .panel-tabs {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;

      :deep(.el-tabs__content) {
        flex: 1;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        padding: 0 16px;

        > .el-tab-pane {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overflow-x: auto;
        }
      }

      :deep(.el-tabs__header) {
        margin: 0;
        padding: 0 16px;
      }
    }
  }
}
</style>
