<template>
  <div class="event-panel">
    <el-tabs v-model="activeTab" class="event-tabs">
      <el-tab-pane label="组件事件" name="component">
        <!-- 无事件配置时 -->
        <div v-if="!eventConfigs.length" class="empty-tip">
          <el-empty description="该组件暂无可配置事件" :image-size="60" />
        </div>

        <!-- 事件列表 -->
        <div v-else class="event-list">
          <el-form label-position="top" size="small">
            <div v-for="eventConfig in eventConfigs" :key="eventConfig.name" class="event-item">
              <div class="event-header">
                <span class="event-name">{{ eventConfig.label }}</span>
                <span class="event-name-tag">{{ eventConfig.name }}</span>
              </div>
              <div v-if="eventConfig.description" class="event-desc">{{ eventConfig.description }}</div>

              <!-- 事件参数提示 -->
              <div v-if="eventConfig.params && eventConfig.params.length" class="event-params">
                <div class="params-title">回调参数：</div>
                <div v-for="param in eventConfig.params" :key="param.name" class="param-item">
                  <code class="param-name">{{ param.name }}</code>
                  <span class="param-type">{{ param.type }}</span>
                  <span class="param-desc">{{ param.description }}</span>
                </div>
              </div>

              <el-form-item label="动作类型">
                <el-select
                  :model-value="getEventAction(eventConfig.name)?.type"
                  placeholder="请选择动作"
                  clearable
                  @update:model-value="onActionTypeChange(eventConfig.name, $event)"
                >
                  <el-option label="消息提示" value="message" />
                  <el-option label="页面跳转" value="navigation" />
                  <el-option label="自定义函数" value="function" />
                </el-select>
              </el-form-item>

              <!-- message 类型配置 -->
              <template v-if="getEventAction(eventConfig.name)?.type === 'message'">
                <el-form-item label="提示内容">
                  <el-input
                    :model-value="getEventAction(eventConfig.name)?.params?.content"
                    placeholder="请输入提示内容"
                    @update:model-value="onActionParamChange(eventConfig.name, 'content', $event)"
                  />
                </el-form-item>
                <el-form-item label="提示类型">
                  <el-select
                    :model-value="getEventAction(eventConfig.name)?.params?.messageType || 'info'"
                    @update:model-value="onActionParamChange(eventConfig.name, 'messageType', $event)"
                  >
                    <el-option label="信息" value="info" />
                    <el-option label="成功" value="success" />
                    <el-option label="警告" value="warning" />
                    <el-option label="错误" value="error" />
                  </el-select>
                </el-form-item>
              </template>

              <!-- navigation 类型配置 -->
              <template v-if="getEventAction(eventConfig.name)?.type === 'navigation'">
                <el-form-item label="跳转地址">
                  <el-input
                    :model-value="getEventAction(eventConfig.name)?.url"
                    placeholder="请输入跳转URL"
                    @update:model-value="onActionFieldChange(eventConfig.name, 'url', $event)"
                  />
                </el-form-item>
              </template>

              <!-- function 类型配置 -->
              <template v-if="getEventAction(eventConfig.name)?.type === 'function'">
                <div class="code-editor-trigger">
                  <div v-if="getEventAction(eventConfig.name)?.params?.code" class="code-preview">
                    <pre class="code-preview-text">{{ getEventAction(eventConfig.name)?.params?.code }}</pre>
                  </div>
                  <el-button type="primary" size="small" @click="openCodeDialog(eventConfig.name)">
                    <el-icon><Edit /></el-icon>
                    {{ getEventAction(eventConfig.name)?.params?.code ? "编辑代码" : "编写代码" }}
                  </el-button>
                </div>
              </template>
            </div>
          </el-form>
        </div>
      </el-tab-pane>

      <el-tab-pane label="生命周期" name="lifecycle">
        <div class="event-list">
          <div v-for="lc in lifecycleEventDefs" :key="lc.name" class="event-item lifecycle-item">
            <div class="event-header">
              <span class="event-name">{{ lc.label }}</span>
              <span class="event-name-tag">{{ lc.name }}</span>
              <span v-if="lc.name === 'mountedAll'" class="lifecycle-scope-tag">全局</span>
            </div>
            <div class="event-desc">{{ lc.description }}</div>
            <div class="code-editor-trigger">
              <div v-if="getLifecycleCode(lc.name)" class="code-preview">
                <pre class="code-preview-text">{{ getLifecycleCode(lc.name) }}</pre>
              </div>
              <el-button type="primary" size="small" @click="openLifecycleCodeDialog(lc.name)">
                <el-icon><Edit /></el-icon>
                {{ getLifecycleCode(lc.name) ? "编辑代码" : "编写代码" }}
              </el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 事件代码编辑对话框 -->
    <EventCodeDialog
      v-model:visible="codeDialogVisible"
      :initial-code="codeDialogInitialCode"
      :event-params="codeDialogEventParams"
      :context-params="componentContextParams"
      @confirm="onCodeDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { Edit } from "@element-plus/icons-vue";
import { useDesigner } from "../hooks/useDesigner";
import { getEventContextParams } from "../hooks/eventContext";
import { componentRegistry } from "../components";
import type { EventAction, EventConfigItem, ComponentSchema } from "../types";

const EventCodeDialog = defineAsyncComponent(() => import("./EventCodeDialog.vue"));

defineOptions({ name: "EventPanel" });

const designerStore = useDesigner();

const selectedComponent = computed(() => designerStore.selectedComponent);

// ============================================================
// 检测当前选中组件是否在 DynamicRows / CardList 内
// （动态行/卡片列表的字段内组件事件处理器可访问行上下文参数）
// ============================================================
const isInsideDynamicRows = computed(() => {
  if (!selectedComponent.value) return false;
  const list = designerStore.pageSchema.components;
  function findParent(id: string, components: ComponentSchema[]): ComponentSchema | null {
    for (const comp of components) {
      if (comp.children?.some(child => child.id === id)) return comp;
      if (comp.children?.length) {
        const found = findParent(id, comp.children);
        if (found) return found;
      }
    }
    return null;
  }
  const parent = findParent(selectedComponent.value.id, list);
  return parent?.type === "dynamicRows" || parent?.type === "cardList";
});

/** 组件事件可用的上下文参数：与运行时注入同源（行内组件才展示行上下文） */
const componentContextParams = computed(() => getEventContextParams({ includeRowContext: isInsideDynamicRows.value }));

// 当前激活的 Tab
const activeTab = ref("component");

// ============================================================
// 组件事件
// ============================================================

// 获取当前组件的事件配置列表
const eventConfigs = computed<EventConfigItem[]>(() => {
  if (!selectedComponent.value) return [];
  const config = componentRegistry.get(selectedComponent.value.type, designerStore.designerPlatform);
  return config?.eventConfigs ?? [];
});

/** 获取事件的当前动作配置 */
function getEventAction(eventName: string): EventAction | undefined {
  return selectedComponent.value?.events?.[eventName];
}

// 代码编辑对话框状态
const codeDialogVisible = ref(false);
const codeDialogInitialCode = ref("");
const codeDialogEventName = ref("");
const codeDialogEventParams = ref<Array<{ name: string; type: string; description: string }>>([]);
// 标记当前代码对话框是否为生命周期事件
const isLifecycleDialog = ref(false);

/** 打开代码编辑对话框（组件事件） */
function openCodeDialog(eventName: string) {
  isLifecycleDialog.value = false;
  codeDialogEventName.value = eventName;
  codeDialogInitialCode.value = getEventAction(eventName)?.params?.code || "";
  const config = componentRegistry.get(selectedComponent.value!.type, designerStore.designerPlatform);
  const eventDef = config?.eventConfigs?.find(e => e.name === eventName);
  codeDialogEventParams.value = eventDef?.params || [];
  codeDialogVisible.value = true;
}

/** 代码编辑对话框确认回调 */
function onCodeDialogConfirm(code: string) {
  if (isLifecycleDialog.value) {
    onLifecycleCodeChange(codeDialogEventName.value, code);
  } else {
    onActionCodeChange(codeDialogEventName.value, code);
  }
}

/** 修改事件动作类型 */
function onActionTypeChange(eventName: string, actionType: string | undefined) {
  if (!selectedComponent.value) return;
  const comp = selectedComponent.value;

  if (!actionType) {
    if (comp.events) {
      delete comp.events[eventName];
      if (Object.keys(comp.events).length === 0) {
        delete comp.events;
      }
    }
  } else {
    if (!comp.events) comp.events = {};
    comp.events[eventName] = { type: actionType as EventAction["type"] };

    if (actionType === "function") {
      const config = componentRegistry.get(comp.type, designerStore.designerPlatform);
      const eventDef = config?.eventConfigs?.find(e => e.name === eventName);
      const paramNames = eventDef?.params?.map(p => p.name) || [];
      comp.events[eventName].params = { paramNames, code: "" };
    }
  }

  designerStore.isDirty = true;
  designerStore.pushHistory("更新事件配置");
}

/** 修改事件动作的字段 */
function onActionFieldChange(eventName: string, field: string, value: string) {
  if (!selectedComponent.value) return;
  const comp = selectedComponent.value;
  if (comp.events?.[eventName]) {
    (comp.events[eventName] as any)[field] = value;
    designerStore.isDirty = true;
    designerStore.pushHistory("更新事件配置");
  }
}

/** 修改事件动作的 params */
function onActionParamChange(eventName: string, paramKey: string, value: any) {
  if (!selectedComponent.value) return;
  const comp = selectedComponent.value;
  if (comp.events?.[eventName]) {
    if (!comp.events[eventName].params) {
      comp.events[eventName].params = {};
    }
    comp.events[eventName].params![paramKey] = value;
    designerStore.isDirty = true;
    designerStore.pushHistory("更新事件配置");
  }
}

/** 修改事件动作的代码 */
function onActionCodeChange(eventName: string, code: string) {
  if (!selectedComponent.value) return;
  const comp = selectedComponent.value;
  if (comp.events?.[eventName]) {
    if (!comp.events[eventName].params) {
      comp.events[eventName].params = {};
    }
    comp.events[eventName].params!.code = code;
    designerStore.isDirty = true;
    designerStore.pushHistory("更新事件配置");
  }
}

// ============================================================
// 生命周期事件
// ============================================================

/** 生命周期事件定义（固定 9 个） */
const lifecycleEventDefs = [
  { name: "beforeCreate", label: "创建前", description: "组件实例创建之前触发" },
  { name: "created", label: "创建完成", description: "组件实例创建完成后触发" },
  { name: "beforeMount", label: "挂载前", description: "组件挂载到 DOM 之前触发" },
  { name: "mounted", label: "挂载完成（本组件）", description: "本组件挂载到 DOM 完成后触发" },
  { name: "mountedAll", label: "挂载完成（所有组件）", description: "页面中所有组件均挂载完成后触发" },
  { name: "beforeUpdate", label: "更新前", description: "组件数据更新、重新渲染之前触发" },
  { name: "updated", label: "更新完成", description: "组件数据更新、重新渲染完成后触发" },
  { name: "beforeUnmount", label: "卸载前", description: "组件从 DOM 卸载之前触发" },
  { name: "unmounted", label: "卸载完成", description: "组件从 DOM 卸载完成后触发" }
];

/** 获取生命周期事件的代码内容 */
function getLifecycleCode(lcName: string): string {
  return selectedComponent.value?.lifecycleEvents?.[lcName]?.params?.code || "";
}

/** 打开生命周期事件的代码编辑对话框 */
function openLifecycleCodeDialog(lcName: string) {
  isLifecycleDialog.value = true;
  codeDialogEventName.value = lcName;
  codeDialogInitialCode.value = getLifecycleCode(lcName);
  // 生命周期事件无特殊回调参数，仅提供通用上下文参数
  codeDialogEventParams.value = [];
  codeDialogVisible.value = true;
}

/** 修改生命周期事件的代码 */
function onLifecycleCodeChange(lcName: string, code: string) {
  if (!selectedComponent.value) return;
  const comp = selectedComponent.value;
  if (!comp.lifecycleEvents) comp.lifecycleEvents = {};
  if (!comp.lifecycleEvents[lcName]) {
    comp.lifecycleEvents[lcName] = { type: "function", params: { paramNames: [], code: "" } };
  }
  if (!comp.lifecycleEvents[lcName].params) {
    comp.lifecycleEvents[lcName].params = { paramNames: [], code: "" };
  }
  comp.lifecycleEvents[lcName].params!.code = code;
  // 清除空代码
  if (!code.trim()) {
    delete comp.lifecycleEvents[lcName];
    if (Object.keys(comp.lifecycleEvents).length === 0) {
      delete comp.lifecycleEvents;
    }
  }
  designerStore.isDirty = true;
  designerStore.pushHistory("更新生命周期事件");
}
</script>

<style scoped lang="scss">
.event-panel {
  height: 100%;
  display: flex;
  flex-direction: column;

  .event-tabs {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;

    :deep(.el-tabs__header) {
      margin-bottom: 0;
      flex-shrink: 0;
      padding: 0 !important;
    }

    :deep(.el-tabs__nav-wrap::after) {
      height: 1px;
    }

    :deep(.el-tabs__content) {
      flex: 1;
      overflow-y: auto;
      padding: 0 !important;
      .el-tab-pane {
        padding-right: 5px;
      }
    }
  }

  .empty-tip {
    padding: 20px 0;
  }

  .event-list {
    .event-item {
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #f0f0f0;

      &:last-child {
        border-bottom: none;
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
          font-size: 10px;
          color: #e6a23c;
          background: #fdf6ec;
          border: 1px solid #faecd8;
          padding: 0 5px;
          border-radius: 3px;
        }
      }

      .event-desc {
        font-size: 12px;
        color: #909399;
        margin-bottom: 8px;
      }

      .event-params {
        background: #f5f7fa;
        border-radius: 4px;
        padding: 8px 10px;
        margin-bottom: 12px;

        .params-title {
          font-size: 12px;
          color: #606266;
          font-weight: 500;
          margin-bottom: 4px;
        }

        .param-item {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          line-height: 1.8;

          .param-name {
            color: #409eff;
            font-family: monospace;
            background: #ecf5ff;
            padding: 0 4px;
            border-radius: 2px;
          }

          .param-type {
            color: #909399;
            font-family: monospace;
            font-size: 11px;
          }

          .param-desc {
            color: #606266;
          }
        }
      }

      .code-editor-trigger {
        .code-preview {
          background: #f5f7fa;
          border: 1px solid #ebeef5;
          border-radius: 4px;
          padding: 8px 10px;
          margin-bottom: 8px;
          max-height: 80px;
          overflow: hidden;

          .code-preview-text {
            font-family: monospace;
            font-size: 11px;
            color: #606266;
            line-height: 1.5;
            margin: 0;
            white-space: pre-wrap;
            word-break: break-all;
            overflow: hidden;
            text-overflow: ellipsis;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            line-clamp: 3;
            -webkit-box-orient: vertical;
          }
        }
      }
    }
  }

  :deep(.el-form-item) {
    margin-bottom: 12px;

    .el-form-item__label {
      font-size: 12px;
      color: #606266;
      padding-bottom: 4px;
    }
  }
}
</style>
