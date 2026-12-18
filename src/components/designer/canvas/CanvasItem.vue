<template>
  <div
    class="canvas-item"
    :data-component-id="schema.id"
    :class="{
      'is-selected': selected,
      'is-container': isContainer,
      'is-locked': isLocked,
      'is-hidden': schema.hidden,
      'display-item': isInlineLayout,
      'is-floating': isFloating,
      'is-floating-dragging': isFloatingDragging
    }"
    :style="floatingItemStyle"
    @click.stop="handleClick"
    @mousedown="onItemMouseDown"
  >
    <!-- 锁定标识 -->
    <div v-if="isLocked" class="lock-indicator">
      <el-icon><Lock /></el-icon>
    </div>

    <!-- 隐藏状态覆盖层 -->
    <div v-if="schema.hidden" class="hidden-overlay">
      <span class="hidden-text">隐藏状态</span>
    </div>

    <!-- 模板过期角标 -->
    <el-tooltip
      v-if="outdatedInfo"
      :content="`模板「${outdatedInfo.templateName}」已更新至 v${outdatedInfo.latestVersion}，当前为 v${outdatedInfo.currentVersion}`"
      placement="top"
    >
      <span class="outdated-badge" @click.stop="upgradeDialogVisible = true">v{{ outdatedInfo.currentVersion }}</span>
    </el-tooltip>

    <!-- 选中时显示的工具栏 -->
    <div v-if="selected" ref="toolbarRef" class="item-toolbar" :class="toolbarClasses" :style="toolbarStyle">
      <span class="item-type">{{ getComponentDisplayName(schema) }}</span>
      <div class="item-actions">
        <span v-if="outdatedInfo" class="toolbar-upgrade-btn" @click.stop="upgradeDialogVisible = true">模板已更新</span>
        <el-icon title="保存为模板" @click.stop="handleSaveTemplate"><FolderAdd /></el-icon>
        <el-icon title="复制" @click.stop="$emit('copy')"><CopyDocument /></el-icon>
        <el-icon title="删除" @click.stop="$emit('remove')"><Delete /></el-icon>
      </div>
    </div>

    <!-- 组件渲染（非容器组件） -->
    <div v-if="!isContainer" class="item-content" :class="{ 'display-item': isDisplayComponent }">
      <ComponentRenderer :schema="schema" mode="design" />
    </div>

    <!-- 容器组件（支持子组件拖入） -->
    <div
      v-else
      class="item-content container-content"
      :class="{
        'row-container': schema.type === 'row',
        'form-container': schema.type === 'form',
        'layout-container': schema.type === 'container',
        'grid-container': schema.type === 'grid',
        'floating-container': schema.type === 'floating',
        'dialog-container': schema.type === 'dialog',
        'tooltip-container': schema.type === 'tooltip',
        'remote-select-container': schema.type === 'remoteSelect'
      }"
      :style="isOnlineComponent ? undefined : normalizeComponentStyle(schema.type === 'floating' ? floatingBodyStyle : schema.style)"
    >
      <!-- 悬浮容器移动手柄（替代普通 container-label） -->
      <div
        v-if="isFloating"
        class="floating-move-handle"
        :class="{ 'is-dragging': isFloatingDragging }"
        @mousedown.stop.prevent="startFloatingDrag"
      >
        <el-icon><Rank /></el-icon>
        <span>{{ getComponentDisplayName(schema) }}</span>
      </div>
      <div v-else-if="!isRemoteSelect" class="container-label">{{ getComponentDisplayName(schema) }}</div>
      <!-- 表单容器：用 el-config-provider 传递 size，使 --el-component-size CSS 变量和 provide/inject 均生效 -->
      <!-- 移动端设备改用 van-form，与预览同构：标签冒号/标签对齐等 Vant 属性经 van-form 上下文下发到 van-field -->
      <el-config-provider v-if="isFormContainer" :size="formBindProps.size">
        <component
          :is="isMobileFormContainer ? 'van-form' : 'el-form'"
          v-bind="isMobileFormContainer ? mobileFormBindProps : formBindProps"
          class="container-wrapper"
        >
          <draggable
            v-model="childrenList"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="container-draggable"
            :data-container-type="schema.type"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @add="onChildAdd"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerStore.selectedComponentId === element.id"
                @select="designerStore.selectComponent(element.id)"
                @remove="designerStore.removeComponent(element.id)"
                @copy="designerStore.copyComponent(element.id)"
              />
            </template>
          </draggable>
          <div v-if="!childrenList.length" class="container-empty-hint">拖拽组件到此容器</div>
        </component>
      </el-config-provider>
      <!-- 非表单容器 -->
      <div v-else class="container-wrapper">
        <!-- 在线组件：容器形态同样渲染本体外观，内部落区由组件模板里的 SchemaDropZone 承担 -->
        <ComponentRenderer v-if="isOnlineComponent" :schema="schema" mode="design" class="online-container-body" />
        <!-- 对话框容器：三个可拖拽区域（header / default / footer） -->
        <template v-if="isDialog">
          <!-- 标题区 -->
          <div class="dialog-zone dialog-zone--header">
            <span class="dialog-zone-label">标题区 (header)</span>
            <draggable
              v-model="headerChildrenList"
              :group="{ name: 'designer', put: true }"
              :animation="200"
              item-key="id"
              class="container-draggable dialog-zone-draggable"
              data-container-type="dialog-header"
              ghost-class="ghost-item"
              :move="handleDragMove"
              @add="onHeaderChildAdd"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <CanvasItem
                  :schema="element"
                  :selected="designerStore.selectedComponentId === element.id"
                  @select="designerStore.selectComponent(element.id)"
                  @remove="designerStore.removeComponent(element.id)"
                  @copy="designerStore.copyComponent(element.id)"
                />
              </template>
            </draggable>
            <div v-if="!headerChildrenList.length" class="container-empty-hint">拖拽组件到标题区</div>
          </div>
          <!-- 主体区 -->
          <div class="dialog-zone dialog-zone--body">
            <span class="dialog-zone-label">主体区 (default)</span>
            <draggable
              v-model="childrenList"
              :group="{ name: 'designer', put: true }"
              :animation="200"
              item-key="id"
              class="container-draggable dialog-zone-draggable"
              data-container-type="dialog"
              ghost-class="ghost-item"
              :move="handleDragMove"
              @add="onChildAdd"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <CanvasItem
                  :schema="element"
                  :selected="designerStore.selectedComponentId === element.id"
                  @select="designerStore.selectComponent(element.id)"
                  @remove="designerStore.removeComponent(element.id)"
                  @copy="designerStore.copyComponent(element.id)"
                />
              </template>
            </draggable>
            <div v-if="!childrenList.length" class="container-empty-hint">拖拽组件到主体区</div>
          </div>
          <!-- 按钮区 -->
          <div class="dialog-zone dialog-zone--footer">
            <span class="dialog-zone-label">按钮区 (footer)</span>
            <draggable
              v-model="footerChildrenList"
              :group="{ name: 'designer', put: true }"
              :animation="200"
              item-key="id"
              class="container-draggable dialog-zone-draggable"
              data-container-type="dialog-footer"
              ghost-class="ghost-item"
              :move="handleDragMove"
              @add="onFooterChildAdd"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <CanvasItem
                  :schema="element"
                  :selected="designerStore.selectedComponentId === element.id"
                  @select="designerStore.selectComponent(element.id)"
                  @remove="designerStore.removeComponent(element.id)"
                  @copy="designerStore.copyComponent(element.id)"
                />
              </template>
            </draggable>
            <div v-if="!footerChildrenList.length" class="container-empty-hint">拖拽组件到按钮区</div>
          </div>
        </template>
        <!-- 文字提示容器：最多拖入一个组件（对应 el-tooltip 的 default 插槽 = 触发区域） -->
        <template v-else-if="isTooltip">
          <div class="tooltip-canvas-container">
            <draggable
              v-model="childrenList"
              :group="{ name: 'designer', put: true }"
              :animation="200"
              item-key="id"
              class="container-draggable tooltip-draggable"
              data-container-type="tooltip"
              ghost-class="ghost-item"
              :move="tooltipDragMove"
              @add="onTooltipChildAdd"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <CanvasItem
                  :schema="element"
                  :selected="designerStore.selectedComponentId === element.id"
                  @select="designerStore.selectComponent(element.id)"
                  @remove="designerStore.removeComponent(element.id)"
                  @copy="designerStore.copyComponent(element.id)"
                />
              </template>
            </draggable>
            <div v-if="!childrenList.length" class="container-empty-hint tooltip-empty-hint">⚠ 拖入触发组件</div>
          </div>
        </template>
        <!-- 通用选择器容器：el-form-item + el-select（与预览一致）+ 对话框内容拖拽区 -->
        <template v-else-if="isRemoteSelect">
          <el-form-item :label-width="rsLabelWidth" class="remote-select-form-item">
            <template #label>
              <FormItemLabelRenderer
                :label-children="rsLabelChildren"
                :has-label-children="rsHasLabelChildren"
                :label="rsFormLabel"
                form-size="default"
                :required="schema.props?.required ?? false"
                mode="design"
                :show-label="rsShowLabel"
                @update:label-children="onRsLabelChildrenUpdate"
              />
            </template>
            <div class="remote-select-canvas-select">
              <el-select :placeholder="schema.props?.placeholder || '请输入关键字搜索'" disabled>
                <template #prefix>
                  <el-icon class="remote-select-search-icon"><Search /></el-icon>
                </template>
              </el-select>
            </div>
          </el-form-item>
          <div v-if="!schema.props?.canvasCollapsed" class="remote-select-canvas-dialog">
            <span class="remote-select-zone-label">对话框内容区</span>
            <draggable
              v-model="childrenList"
              :group="{ name: 'designer', put: true }"
              :animation="200"
              item-key="id"
              class="container-draggable remote-select-draggable"
              data-container-type="remoteSelect"
              ghost-class="ghost-item"
              :move="handleDragMove"
              @add="onChildAdd"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <CanvasItem
                  :schema="element"
                  :selected="designerStore.selectedComponentId === element.id"
                  @select="designerStore.selectComponent(element.id)"
                  @remove="designerStore.removeComponent(element.id)"
                  @copy="designerStore.copyComponent(element.id)"
                />
              </template>
            </draggable>
            <div v-if="!childrenList.length" class="container-empty-hint">拖拽组件到对话框内容区</div>
          </div>
          <div v-else class="remote-select-collapsed-hint">
            <span>对话框内容已收起（{{ childrenList.length }} 个组件）</span>
          </div>
        </template>
        <!-- 通用具名插槽容器（在线组件等）：按元数据 slots 循环生成拖放区；声明 dropZones 的组件自管理落区 -->
        <template v-else-if="declaredSlots.length && !declaredDropZones.length">
          <div class="generic-slot-container">
            <div
              v-for="slot in declaredSlots"
              :key="slot.key"
              class="dialog-zone generic-slot-zone"
              :class="{ 'is-drag-over': dragOverSlot === slot.key }"
            >
              <span class="dialog-zone-label generic-slot-label">
                <span class="slot-name">{{ slot.label || slot.key }}</span>
                <span v-if="slot.default" class="slot-tag slot-tag--default">默认</span>
                <span class="slot-tag">#{{ slot.key }}</span>
                <span v-if="genericSlotLists[slot.key]?.length" class="slot-tag slot-tag--count">
                  {{ genericSlotLists[slot.key].length }}
                </span>
              </span>
              <draggable
                :list="genericSlotLists[slot.key]"
                :group="{ name: 'designer', put: true }"
                :animation="200"
                item-key="id"
                class="container-draggable dialog-zone-draggable"
                :data-container-type="schema.type"
                ghost-class="ghost-item"
                :move="evt => onSlotDragMove(evt, slot.key)"
                @add="onGenericSlotChildAdd(slot.key)"
                @sort="onSlotSort"
                @end="onSlotDragEnd"
              >
                <template #item="{ element }">
                  <CanvasItem
                    :schema="element"
                    :selected="designerStore.selectedComponentId === element.id"
                    @select="designerStore.selectComponent(element.id)"
                    @remove="designerStore.removeComponent(element.id)"
                    @copy="designerStore.copyComponent(element.id)"
                  />
                </template>
              </draggable>
              <div v-if="!genericSlotLists[slot.key]?.length" class="container-empty-hint slot-empty-hint">
                拖入「{{ slot.label || slot.key }}」组件
              </div>
            </div>
          </div>
        </template>
        <!-- 普通容器：单个 draggable -->
        <template v-else>
          <draggable
            v-model="childrenList"
            :group="{ name: 'designer', put: true }"
            :animation="200"
            item-key="id"
            class="container-draggable"
            :class="{
              'row-draggable': schema.type === 'row',
              'layout-container-draggable': schema.type === 'container',
              'grid-container-draggable': schema.type === 'grid',
              'grid-nav-draggable': schema.type === 'gridNav',
              'is-horizontal': schema.type === 'container' && isContainerHorizontal
            }"
            :style="
              schema.type === 'grid'
                ? {
                    display: 'grid',
                    gridTemplateColumns: schema.props?.columns || '1fr 1fr',
                    gridTemplateRows: schema.props?.rows || undefined,
                    gap: schema.props?.gap || '10px',
                    justifyItems: schema.props?.justifyItems || 'stretch',
                    alignItems: schema.props?.alignItems || 'stretch'
                  }
                : schema.type === 'gridNav'
                  ? {
                      display: 'grid',
                      gridTemplateColumns: `repeat(${Number(schema.props?.columnNum) || 4}, 1fr)`,
                      gap: `${Math.max(Number(schema.props?.gutter) || 0, 4)}px`
                    }
                  : undefined
            "
            :data-container-type="schema.type"
            ghost-class="ghost-item"
            :move="handleDragMove"
            @add="onChildAdd"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerStore.selectedComponentId === element.id"
                :class="{
                  'col-item': schema.type === 'row',
                  'layout-child-item': schema.type === 'container',
                  'floating-child-item': schema.type === 'floating'
                }"
                :style="
                  schema.type === 'row'
                    ? getColStyle(element)
                    : schema.type === 'container'
                      ? getContainerChildStyle(element)
                      : schema.type === 'floating'
                        ? getFloatingChildStyle(element)
                        : schema.type === 'grid'
                          ? getGridChildStyle(element)
                          : undefined
                "
                @select="designerStore.selectComponent(element.id)"
                @remove="designerStore.removeComponent(element.id)"
                @copy="designerStore.copyComponent(element.id)"
              />
            </template>
          </draggable>
          <div v-if="!childrenList.length" class="container-empty-hint">拖拽组件到此容器</div>
        </template>
      </div>
    </div>

    <!-- 模板升级对话框（仅当前组件选中且过期时渲染） -->
    <TemplateUpgradeDialog
      v-if="selected && outdatedInfo"
      :visible="upgradeDialogVisible"
      :component="schema"
      @close="upgradeDialogVisible = false"
      @upgraded="upgradeDialogVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, watch, onMounted, onUpdated, nextTick, onBeforeUnmount } from "vue";
import { CopyDocument, Delete, FolderAdd, Lock, Rank, Search } from "@element-plus/icons-vue";
import { ElMessageBox, ElMessage } from "element-plus";
import draggable from "vuedraggable-es";
import { ComponentRenderer } from "../materials";
import {
  FORM_DISABLED_KEY,
  MOBILE_FORM_COLON_KEY,
  buildVanFormBindProps
} from "../materials/mobile/formContext";
import FormItemLabelRenderer from "../materials/FormItemLabelRenderer.vue";
import TemplateUpgradeDialog from "../panels/TemplateUpgradeDialog.vue";
import { componentRegistry, getComponentDisplayName } from "../components";
import { handleDragMove, handleDragEnd } from "../components/dragRules";
import { useDesigner } from "../hooks/useDesigner";
import { useComponentTemplates } from "../hooks/useComponentTemplates";
import { normalizeComponentStyle } from "../utils/componentStyle";
import { collectChildArrays, ensureSlotChildren, getSlotChildren, toSlotArrayKey } from "../utils/componentSlots";
import { isOnlineComponentType } from "../online/constants";
import type { ComponentSchema } from "../types";

defineOptions({ name: "CanvasItem" });

const props = defineProps<{
  schema: ComponentSchema;
  selected: boolean;
}>();

const emit = defineEmits<{
  select: [];
  remove: [];
  copy: [];
}>();

const { saveTemplate, updateTemplate, findTemplate, getOutdatedInfo } = useComponentTemplates();

const designerStore = useDesigner();

// 模板过期检测
const outdatedInfo = computed(() => getOutdatedInfo(props.schema));
const upgradeDialogVisible = ref(false);

// 判断组件或其祖先是否被锁定
const isLocked = computed(() => designerStore.isComponentLocked(props.schema.id));

// 点击处理：锁定组件不可选中，标签子组件刚选中时跳过
function handleClick(e: MouseEvent) {
  // 额外安全网：检查 click 来源是否在标签子组件内（DOM 级别检查，不依赖标志位）
  if ((e.target as HTMLElement)?.closest?.(".label-child-item")) return;
  // 如果标签子组件刚被选中，跳过选择本组件（避免父组件覆盖子组件的选中状态）
  if (designerStore._labelChildJustSelected) {
    designerStore._labelChildJustSelected = false;
    return;
  }
  if (isLocked.value) return;
  emit("select");
}

// 保存为模板
async function handleSaveTemplate() {
  const defaultName = props.schema.label || getComponentDisplayName(props.schema);
  const anySchema = props.schema as any;
  const sourceId = anySchema._templateSource?.templateId || anySchema._sourceTemplateId;
  const sourceTpl = sourceId ? findTemplate(sourceId) : undefined;

  // 如果组件来源于已有模板，提供“更新原模板”选项
  if (sourceTpl) {
    try {
      await ElMessageBox.confirm(`该组件来源于模板「${sourceTpl.name}」，是否更新原模板？`, "保存为模板", {
        confirmButtonText: "更新原模板",
        cancelButtonText: "另存为新模板",
        distinguishCancelAndClose: true,
        type: "info"
      });
      // 确认：更新原模板（version 自动 +1）
      updateTemplate(sourceId, props.schema);
      // 同步更新组件的来源引用，消除过期标记
      syncTemplateSource(props.schema, sourceTpl.id);
      ElMessage.success(`模板「${sourceTpl.name}」已更新至 v${findTemplate(sourceTpl.id)?.version}`);
      return;
    } catch (action) {
      if (action === "close") return; // 关闭对话框，取消操作
      // action === "cancel" → 另存为新模板，继续往下执行
    }
  }

  // 新建模板
  try {
    const { value } = await ElMessageBox.prompt("请输入模板名称", "保存为新模板", {
      confirmButtonText: "保存",
      cancelButtonText: "取消",
      inputValue: defaultName,
      inputValidator: (val: string) => (val && val.trim() ? true : "名称不能为空")
    });
    const newId = saveTemplate(props.schema, value.trim());
    // 将组件的来源引用指向新模板，使其具备版本追踪能力
    syncTemplateSource(props.schema, newId);
    ElMessage.success(`模板「${value.trim()}」保存成功`);
  } catch {
    // 用户取消
  }
}

/** 将组件的 _templateSource 同步为指定模板的最新版本 */
function syncTemplateSource(schema: ComponentSchema, templateId: string) {
  const tpl = findTemplate(templateId);
  if (!tpl) return;
  (schema as any)._templateSource = {
    templateId,
    version: tpl.version || 1
  };
  delete (schema as any)._sourceTemplateId;
}

// 判断是否为容器组件
const isContainer = computed(() => {
  // 宫格项：仅在开启自定义内容时以容器形式展示（可拖入组件）；
  // 否则按非容器渲染，画布中展示与预览一致的图标+文字外观
  if (props.schema.type === "gridItem") {
    return !!props.schema.props?.custom;
  }
  const config = componentRegistry.get(props.schema.type);
  return config?.isContainer ?? false;
});

// 内联组件类型集合：在画布中以 inline-block 显示，不独占一行
// 注意：button 也在此集合中，表单按钮以 inline-block 布局
const INLINE_TYPES = new Set(["elText", "image", "link", "tag", "icon", "avatar", "button", "tooltip", "badge"]);
const isDisplayComponent = computed(() => INLINE_TYPES.has(props.schema.type));
const isInlineLayout = computed(() => {
  // blockDisplay 显式配置优先生效：true 独占一行（如徽标），false 行内显示
  if (props.schema.props?.blockDisplay === true) return false;
  if (props.schema.props?.blockDisplay === false) return true;
  return INLINE_TYPES.has(props.schema.type);
});

// 判断是否为表单容器
const isFormContainer = computed(() => props.schema.type === "form");

// 移动端设计态：表单容器改用 van-form 渲染，与预览同构（标签冒号/标签对齐等 Vant 属性才能下发）
const isMobileFormContainer = computed(() => isFormContainer.value && designerStore.device === "mobile");

// 表单容器标记上下文：设计模式下子组件的 el-form-item 将继承本 el-form 的 label-width
if (isFormContainer.value) {
  provide("inFormContainer", true);
  // 提供表单尺寸配置（响应式），供 FormItemLabelRenderer 计算标签区域高度
  provide(
    "formContainerSize",
    computed(() => props.schema.props?.size ?? "default")
  );
  // 移动端字段渲染器的表单级上下文（与 FormRenderer 同口径）
  provide(
    FORM_DISABLED_KEY,
    computed(() => !!props.schema.props?.disabled)
  );
  provide(
    MOBILE_FORM_COLON_KEY,
    computed(() => !!props.schema.props?.colon)
  );
}

// 表单容器属性：PC 走 el-form，移动端走 van-form（与预览共用同一映射）
const formBindProps = computed(() => {
  if (!isFormContainer.value) return {};
  const p = props.schema.props || {};
  const toLabelWidth = (v: any) => (typeof v === "number" ? `${v}px` : (v ?? "80px"));
  return {
    labelPosition: p.labelPosition ?? "right",
    labelWidth: toLabelWidth(p.labelWidth),
    labelSuffix: p.labelSuffix ?? "",
    size: p.size ?? "default",
    inlineMessage: p.inlineMessage ?? false,
    scrollToError: p.scrollToError ?? false,
    inline: p.inline ?? false,
    disabled: p.disabled ?? false,
    "asterisk-position": p.asteriskPosition ?? "left"
  };
});

const mobileFormBindProps = computed(() => (isMobileFormContainer.value ? buildVanFormBindProps(props.schema) : {}));

// 容器子组件列表（确保为数组）
const childrenList = computed({
  get() {
    if (!props.schema.children) {
      props.schema.children = [];
    }
    return props.schema.children;
  },
  set(val: ComponentSchema[]) {
    props.schema.children = val;
  }
});

// 判断是否为对话框容器
const isDialog = computed(() => props.schema.type === "dialog");

// 判断是否为文字提示容器
const isTooltip = computed(() => props.schema.type === "tooltip");

// 判断是否为通用选择器容器
const isRemoteSelect = computed(() => props.schema.type === "remoteSelect");

// 是否在线组件：容器形态也需要渲染组件本体，落区由模板里的 SchemaDropZone 渲染
const isOnlineComponent = computed(() => isOnlineComponentType(props.schema.type));

// 通用具名插槽：元数据声明 slots 的容器（在线组件等）在画布中按插槽生成拖放区
const declaredSlots = computed(() => componentRegistry.get(props.schema.type, designerStore.designerPlatform)?.slots ?? []);

// 动态落区：组件模板自行渲染落区时，画布不再生成外部插槽区（避免双重拖放区）
const declaredDropZones = computed(
  () => componentRegistry.get(props.schema.type, designerStore.designerPlatform)?.dropZones ?? []
);

// 通用槽子数组（直接引用 schema.slots 内数组；draggable 用 :list 原地修改，无需 setter）
const genericSlotLists = computed<Record<string, ComponentSchema[]>>(() => {
  const result: Record<string, ComponentSchema[]> = {};
  if (declaredDropZones.value.length) return result;
  for (const slot of declaredSlots.value) {
    result[slot.key] = ensureSlotChildren(props.schema, toSlotArrayKey(slot.key));
  }
  return result;
});

/** 当前拖拽悬停的通用槽：仅用于高亮提示 */
const dragOverSlot = ref("");

/** 通用槽拖拽经过：允许放入时高亮当前槽，不允许时清理本槽高亮 */
function onSlotDragMove(evt: any, slotKey: string): boolean {
  const allowed = handleDragMove(evt);
  if (allowed) {
    dragOverSlot.value = slotKey;
  } else if (dragOverSlot.value === slotKey) {
    dragOverSlot.value = "";
  }
  return allowed;
}

/** 槽内排序：与内置容器保持一致，排序动作单独记一条历史 */
function onSlotSort() {
  designerStore.pushHistory("调整插槽顺序");
}

/** 拖拽结束：清理高亮并交给共享拖拽收尾逻辑 */
function onSlotDragEnd() {
  dragOverSlot.value = "";
  handleDragEnd();
}

/** 通用槽添加子组件：记录历史并自动选中新组件 */
function onGenericSlotChildAdd(slotKey: string) {
  dragOverSlot.value = "";
  const key = toSlotArrayKey(slotKey);
  handleSlotChildAdd(getSlotChildren(props.schema, key) ?? [], key);
}

// 通用选择器标签区域相关计算属性（供 FormItemLabelRenderer 使用）
const rsLabelChildren = computed(() => props.schema.labelChildren || []);
const rsHasLabelChildren = computed(() => !!(props.schema.labelChildren && props.schema.labelChildren.length));
const rsFormLabel = computed(() => props.schema.label ?? props.schema.props?.label ?? "");
const rsShowLabel = computed(() => props.schema.props?.showLabel !== false);
const rsLabelWidth = computed(() => {
  if (!rsShowLabel.value) return "0px";
  const w = props.schema.props?.labelWidth;
  return typeof w === "number" ? `${w}px` : w || undefined;
});
function onRsLabelChildrenUpdate(children: ComponentSchema[]) {
  props.schema.labelChildren = children;
}

// 对话框标题区子组件列表
const headerChildrenList = computed({
  get() {
    if (!props.schema.headerChildren) {
      props.schema.headerChildren = [];
    }
    return props.schema.headerChildren;
  },
  set(val: ComponentSchema[]) {
    props.schema.headerChildren = val;
  }
});

// 对话框按钮区子组件列表
const footerChildrenList = computed({
  get() {
    if (!props.schema.footerChildren) {
      props.schema.footerChildren = [];
    }
    return props.schema.footerChildren;
  },
  set(val: ComponentSchema[]) {
    props.schema.footerChildren = val;
  }
});

// 计算栅格列的宽度样式
function getColStyle(element: ComponentSchema) {
  const span = element.props?.span || 12;
  return {
    width: `${(span / 24) * 100}%`,
    flexShrink: 0
  };
}

// 外层容器是否水平排列：根据子组件类型自动判断，不再依赖手动 direction 属性
// 含 aside 子组件 → 水平（horizontal）；否则 → 垂直（vertical）
// 这与 el-container 原生自动方向检测语义一致
const isContainerHorizontal = computed(() => {
  if (props.schema.type !== "container") return false;
  return props.schema.children?.some(c => c.type === "aside") ?? false;
});

// 提取网格子组件的网格定位属性，过滤掉边框等视觉样式
// 视觉样式（border 等）由内部 ComponentRenderer 自行渲染，避免画布中出现双重边框
const GRID_STYLE_KEYS = new Set(["gridColumnStart", "gridRowStart", "gridColumn", "gridRow", "gridColumnEnd", "gridRowEnd"]);
function getGridChildStyle(element: ComponentSchema) {
  const style = element.style || {};
  const result: Record<string, any> = {};
  for (const key of GRID_STYLE_KEYS) {
    if (style[key]) result[key] = style[key];
  }
  return result;
}

// 计算外层容器子组件（header/aside/main/footer/container 等）的样式
// 水平布局时：aside 保持设定宽度，其他子组件 flex:1 占满剩余宽度
// 垂直布局时：header/footer 保持设定高度，其他子组件 flex:1 占满剩余高度
function getContainerChildStyle(element: ComponentSchema) {
  const type = element.type;
  const p = element.props || {};
  if (type === "header" || type === "footer") {
    return { height: p.height || "60px", flexShrink: 0 };
  }
  if (type === "aside") {
    return { width: p.width || "300px", flexShrink: 0 };
  }
  // main、container 及其他子组件：占满剩余空间
  return { flex: "1", minWidth: 0 };
}

// 悬浮容器子组件样式：传递 schema.style 中的宽高，使子组件正确响应尺寸设置
function getFloatingChildStyle(element: ComponentSchema) {
  const s = (element.style || {}) as Record<string, any>;
  const style: Record<string, any> = { position: "absolute" };
  if (s.width) style.width = s.width;
  if (s.height) style.height = s.height;
  return style;
}

// 工具栏动态定位：默认在组件上方，溢出时动态调整方向
const toolbarRef = ref<HTMLElement>();
const toolbarBelow = ref(false);
const toolbarLeftOffset = ref(0);

function checkToolbarPosition() {
  if (!toolbarRef.value || !props.selected) {
    toolbarBelow.value = false;
    toolbarLeftOffset.value = 0;
    return;
  }

  const toolbar = toolbarRef.value;
  const canvasEl = toolbar.closest(".design-canvas");
  if (!canvasEl) return;

  const parent = toolbar.parentElement;
  if (!parent) return;

  const canvasRect = canvasEl.getBoundingClientRect();
  const itemRect = parent.getBoundingClientRect();

  // 上方溢出检测（工具栏高度 22px + 2px 间距）
  const toolbarHeight = 24;
  toolbarBelow.value = itemRect.top - toolbarHeight < canvasRect.top;

  // 水平溢出检测：需要工具栏渲染后才能获取实际宽度
  nextTick(() => {
    if (!toolbarRef.value) return;
    const tbRect = toolbarRef.value.getBoundingClientRect();
    // 还原到未偏移的自然位置再计算调整量，保证计算幂等：
    // 若直接基于当前（已偏移）位置计算并把结果当作绝对偏移写回，会形成
    // “偏移0→溢出→偏移-N→不溢出→偏移0→……”的反馈循环，导致无限重渲染卡死浏览器
    const currentOffset = toolbarLeftOffset.value;
    const naturalLeft = tbRect.left - currentOffset;
    const naturalRight = tbRect.right - currentOffset;
    let leftAdj = 0;
    if (naturalRight > canvasRect.right) {
      leftAdj = canvasRect.right - naturalRight;
    }
    if (naturalLeft + leftAdj < canvasRect.left) {
      leftAdj = canvasRect.left - naturalLeft;
    }
    toolbarLeftOffset.value = leftAdj;
  });
}

watch(
  () => props.selected,
  () => nextTick(checkToolbarPosition)
);
onMounted(() => {
  if (props.selected) nextTick(checkToolbarPosition);
});
onUpdated(checkToolbarPosition);

const toolbarStyle = computed(() => {
  const style: Record<string, string> = {};
  if (toolbarLeftOffset.value !== 0) {
    style.left = `${toolbarLeftOffset.value}px`;
  }
  return style;
});

const toolbarClasses = computed(() => ({
  "toolbar-below": toolbarBelow.value
}));

// 子组件添加时记录历史并自动选中
const onChildAdd = () => {
  handleSlotChildAdd(childrenList.value, "children");
};

// 对话框标题区子组件添加
const onHeaderChildAdd = () => {
  handleSlotChildAdd(headerChildrenList.value, "headerChildren");
};

// 对话框按钮区子组件添加
const onFooterChildAdd = () => {
  handleSlotChildAdd(footerChildrenList.value, "footerChildren");
};

// 文字提示容器拖拽校验：最多放置一个组件
function tooltipDragMove(evt: any): boolean {
  // 已有子组件时阻止再拖入
  if ((props.schema.children?.length ?? 0) >= 1) {
    return false;
  }
  return handleDragMove(evt);
}

// 文字提示容器子组件添加
const onTooltipChildAdd = () => {
  handleSlotChildAdd(childrenList.value, "children");
};

// 通用的子组件添加处理（记录历史并自动选中新组件）
function handleSlotChildAdd(targetList: ComponentSchema[], slotKey: string) {
  designerStore.pushHistory("添加组件");
  const idx = designerStore.historyIndex;
  if (idx > 0) {
    const prevSnapshot = designerStore.history[idx - 1].snapshot;
    const findInSnapshot = (list: any[], id: string): any => {
      for (const comp of list) {
        if (comp.id === id) return comp;
        for (const { children } of collectChildArrays(comp)) {
          const found = findInSnapshot(children, id);
          if (found) return found;
        }
      }
      return null;
    };
    const prevContainer = findInSnapshot(prevSnapshot.components, props.schema.id);
    const prevChildren = prevContainer ? getSlotChildren(prevContainer, slotKey) : undefined;
    const prevIds = new Set((prevChildren || []).map((c: any) => c.id));
    const newChild = targetList.find(c => !prevIds.has(c.id));
    if (newChild) {
      designerStore.selectComponent(newChild.id);
    }
  }
}

// ============================================================
// 悬浮容器：设计画布中的绝对定位与拖拽移动
// ============================================================

// 判断是否为悬浮容器
const isFloating = computed(() => props.schema.type === "floating");

// 悬浮容器在设计画布中的定位样式（绝对定位，脱离文档流）
const floatingItemStyle = computed<Record<string, any> | undefined>(() => {
  if (!isFloating.value) return undefined;
  const p = props.schema.props || {};
  const baseZ = (p.zIndex ?? 100) as number;
  const style: Record<string, any> = {
    position: "absolute",
    width: p.width || "320px",
    zIndex: isFloatingDragging.value ? 9999 : props.selected ? baseZ + 1 : baseZ
  };

  // 与预览模式相同的逻辑：所有定位属性按需设置，由 CSS 决定优先级
  if (p.top) style.top = p.top;
  if (p.left) style.left = p.left;
  if (p.right) style.right = p.right;
  if (p.bottom) style.bottom = p.bottom;

  // 如果没有任何定位属性，使用默认值
  if (!p.top && !p.bottom) style.top = "20px";
  if (!p.left && !p.right) style.left = "20px";

  return style;
});

// 悬浮容器内容区视觉样式（背景/阴影作用于外层，高度和圆角通过 CSS 变量传给 container-wrapper）
const floatingBodyStyle = computed(() => {
  const p = props.schema.props || {};
  return {
    ...(props.schema.style || {}),
    "--floating-height": p.height || "auto",
    "--floating-radius": p.borderRadius || "8px",
    backgroundColor: p.backgroundColor ?? "#ffffff",
    boxShadow: p.boxShadow ? "0 4px 12px rgba(0, 0, 0, 0.15)" : undefined
  };
});

// 悬浮容器拖拽中状态
const isFloatingDragging = ref(false);

// 悬浮容器的 mousedown：阻止事件冒泡，防止外层 vue-draggable 启动排序拖拽
// 注意：move-handle 自身已 @mousedown.stop.prevent，不会触发此处理
function onItemMouseDown(e: MouseEvent) {
  if (isFloating.value) {
    e.stopPropagation();
  }
}

// 存储活跃的拖拽监听器，便于组件卸载时清理
let floatingMoveHandler: ((ev: MouseEvent) => void) | null = null;
let floatingUpHandler: (() => void) | null = null;

/** 设计模式下拖拽移动悬浮容器，拖动过程仅修改 DOM 内联样式，松开鼠标时才更新 schema.props */
function startFloatingDrag(e: MouseEvent) {
  const handleEl = e.currentTarget as HTMLElement;
  const itemEl = handleEl.closest(".canvas-item") as HTMLElement | null;
  if (!itemEl) return;
  const canvasEl = itemEl.closest(".design-canvas") as HTMLElement | null;
  if (!canvasEl) return;

  const canvasRect = canvasEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();

  // 画布有 padding，getBoundingClientRect 返回的是 border edge 坐标
  // 但 CSS 绝对定位是相对于 padding edge（containing block），需要减去 padding 偏移
  const canvasCS = getComputedStyle(canvasEl);
  const paddingLeft = parseFloat(canvasCS.paddingLeft) || 0;
  const paddingTop = parseFloat(canvasCS.paddingTop) || 0;

  const startX = e.clientX;
  const startY = e.clientY;
  // 初始位置 = 元素相对于 containing block（padding edge）的偏移
  const startLeft = itemRect.left - canvasRect.left + canvasEl.scrollLeft - paddingLeft;
  const startTop = itemRect.top - canvasRect.top + canvasEl.scrollTop - paddingTop;

  const item: HTMLElement = itemEl;
  const canvas: HTMLElement = canvasEl;

  isFloatingDragging.value = true;

  // 记录拖动结束时的实际位置，默认为起始位置（点击未拖动时使用）
  let finalLeft = startLeft;
  let finalTop = startTop;

  function onMouseMove(ev: MouseEvent) {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    let newLeft = startLeft + dx;
    let newTop = startTop + dy;

    // 限制在 containing block 范围内（画布尺寸减去内边距）
    const paddingRight = parseFloat(canvasCS.paddingRight) || 0;
    const paddingBottom = parseFloat(canvasCS.paddingBottom) || 0;
    const maxLeft = Math.max(0, canvas.scrollWidth - paddingLeft - paddingRight - item.offsetWidth);
    const maxTop = Math.max(0, canvas.scrollHeight - paddingTop - paddingBottom - item.offsetHeight);
    newLeft = Math.max(0, Math.min(newLeft, maxLeft));
    newTop = Math.max(0, Math.min(newTop, maxTop));

    // 记录最终位置
    finalLeft = newLeft;
    finalTop = newTop;

    // 仅修改 DOM 内联样式，不触发 Vue 响应式更新
    item.style.left = `${Math.round(newLeft)}px`;
    item.style.top = `${Math.round(newTop)}px`;
    // 清除可能存在的 right/bottom 以避免定位冲突
    item.style.right = "";
    item.style.bottom = "";
  }

  function onMouseUp() {
    // 清理拖拽过程中设置的内联样式，让 computed style 重新接管
    item.style.left = "";
    item.style.top = "";
    item.style.right = "";
    item.style.bottom = "";

    // 根据 schema.props 中已有的定位属性决定更新哪些值
    const cfg = props.schema.props || {};
    const useRight = !!cfg.right && !cfg.left;
    const useBottom = !!cfg.bottom && !cfg.top;

    if (!props.schema.props) props.schema.props = {};

    if (useRight) {
      // right 定位：containing block 宽度 = 画布宽度 - 左右内边距
      const canvasWidth = canvas.scrollWidth - paddingLeft - (parseFloat(canvasCS.paddingRight) || 0);
      const rightVal = canvasWidth - item.offsetWidth - finalLeft;
      props.schema.props.right = `${Math.max(0, Math.round(rightVal))}px`;
    } else {
      props.schema.props.left = `${finalLeft}px`;
    }

    if (useBottom) {
      // bottom 定位：containing block 高度 = 画布高度 - 上下内边距
      const canvasHeight = canvas.scrollHeight - paddingTop - (parseFloat(canvasCS.paddingBottom) || 0);
      const bottomVal = canvasHeight - item.offsetHeight - finalTop;
      props.schema.props.bottom = `${Math.max(0, Math.round(bottomVal))}px`;
    } else {
      props.schema.props.top = `${finalTop}px`;
    }

    isFloatingDragging.value = false;
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    floatingMoveHandler = null;
    floatingUpHandler = null;
    designerStore.pushHistory("移动悬浮容器");
  }

  floatingMoveHandler = onMouseMove;
  floatingUpHandler = onMouseUp;
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", onMouseUp);
}

onBeforeUnmount(() => {
  if (floatingMoveHandler) document.removeEventListener("mousemove", floatingMoveHandler);
  if (floatingUpHandler) document.removeEventListener("mouseup", floatingUpHandler);
});
</script>

<style scoped lang="scss">
.canvas-item {
  position: relative;
  margin-bottom: 0;
  // 四边等宽内边距：保证子组件的 hover/选中虚线边框与父容器边框之间留有间隙，
  // 不重叠（左侧曾为 0，移动端全宽组件的边框会直接压在父容器左侧边框上）
  padding: 4px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;

  // 锁定状态
  &.is-locked {
    cursor: not-allowed;

    // 锁定时不显示 hover 虚线边框
    &:hover::after {
      opacity: 0 !important;
    }
  }

  // 隐藏状态
  &.is-hidden {
    .item-content {
      filter: grayscale(1);
      opacity: 0.45;
    }
  }

  // 使用伪元素 + background-image 模拟虚线边框
  // 避免 Chromium dashed border 渲染 bug（top 边不绘制）
  &::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 4px;
    pointer-events: none;
    background-image: none;
    background-repeat: repeat-x, repeat-x, repeat-y, repeat-y;
    background-size:
      8px 1px,
      8px 1px,
      1px 8px,
      1px 8px;
    background-position:
      top left,
      bottom left,
      top left,
      top right;
    transition: opacity 0.2s;
    opacity: 0;
  }

  &:hover {
    background: color-mix(in srgb, var(--el-color-primary) 2%, transparent);

    &::after {
      opacity: 1;
      background-image:
        repeating-linear-gradient(
          to right,
          var(--el-color-primary) 0,
          var(--el-color-primary) 4px,
          transparent 4px,
          transparent 8px
        ),
        repeating-linear-gradient(
          to right,
          var(--el-color-primary) 0,
          var(--el-color-primary) 4px,
          transparent 4px,
          transparent 8px
        ),
        repeating-linear-gradient(
          to bottom,
          var(--el-color-primary) 0,
          var(--el-color-primary) 4px,
          transparent 4px,
          transparent 8px
        ),
        repeating-linear-gradient(
          to bottom,
          var(--el-color-primary) 0,
          var(--el-color-primary) 4px,
          transparent 4px,
          transparent 8px
        );
    }
  }

  &.is-selected {
    background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);

    &::after {
      opacity: 1;
      // 选中态用真实 border（solid 不受 Chromium dashed bug 影响）
      // background-image 直线条配合 border-radius 会在圆角处产生像素缺失，
      // 改用 border 可保证四角完整连接
      background-image: none;
      border: 1px solid var(--el-color-primary);
      box-sizing: border-box;
    }
  }
}

/* 展示组件（文本/图片/链接/标签/图标）在画布中不独占一行，与预览行为一致
   使用 inline-block 而非 display:contents，以保留 .canvas-item 作为
   工具栏/锁定标识/隐藏覆盖层/选中边框(::after)的定位上下文 */
.canvas-item.display-item {
  display: inline-block;
}

.item-content.display-item {
  width: auto;
  display: inline-block;
}

/* 网格容器中的展示组件需要撑满单元格宽度，与预览行为一致
   网格单元格内只有一个子组件，不需要 inline-block 并排布局 */
.grid-container-draggable > .canvas-item.display-item {
  display: block;
}

.grid-container-draggable > .canvas-item > .item-content.display-item {
  display: block;
  width: 100%;
}

/* 网格子组件内的包装层（.canvas-item / .item-content）撑满单元格后，
   内部组件的根元素也需撑满，与预览中网格 stretch 行为一致
   预览中无包装层，组件根元素直接作为网格子元素被 justify-self:stretch 拉伸 */
.grid-container-draggable > .canvas-item > .item-content.display-item > * {
  display: block;
  width: 100%;
}

.item-toolbar {
  position: absolute;
  top: -24px;
  left: 0;
  height: 22px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--el-color-primary);
  color: white;
  font-size: 12px;
  padding: 0 8px;
  border-radius: 4px 4px 0 0;
  z-index: 10;
  white-space: nowrap;

  &.toolbar-below {
    top: auto;
    bottom: -24px;
    border-radius: 0 0 4px 4px;
  }

  .item-actions .el-icon {
    cursor: pointer;
    margin-left: 4px;

    &:hover {
      opacity: 0.7;
    }
  }

  .toolbar-upgrade-btn {
    padding: 1px 6px;
    margin-right: 4px;
    background: var(--el-color-warning, #e6a23c);
    color: #fff;
    border-radius: 3px;
    font-size: 11px;
    line-height: 16px;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;

    &:hover {
      opacity: 0.85;
    }
  }
}

.container-content {
  position: relative;
  min-height: 60px;
  border: none;
  border-radius: 4px;
  padding: 0;

  // Chrome 149 dashed border top 不渲染 bug，用 background-image 代替
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 4px;
    pointer-events: none;
    background-image:
      repeating-linear-gradient(to right, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
      repeating-linear-gradient(to right, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
      repeating-linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px),
      repeating-linear-gradient(to bottom, #d9d9d9 0, #d9d9d9 4px, transparent 4px, transparent 8px);
    background-repeat: repeat-x, repeat-x, repeat-y, repeat-y;
    background-size:
      8px 1px,
      8px 1px,
      1px 8px,
      1px 8px;
    background-position:
      top left,
      bottom left,
      top left,
      top right;
  }
}

.container-label {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}

.container-draggable {
  min-height: 40px;
}

.row-draggable {
  display: flex;
  flex-wrap: wrap;
  min-height: 40px;
}

.col-item {
  min-width: 0;
  box-sizing: border-box;
}

.layout-container-draggable {
  display: flex;
  flex-direction: column;
  min-height: 40px;

  &.is-horizontal {
    flex-direction: row;
  }
}

.layout-child-item {
  min-width: 0;
  box-sizing: border-box;
}

.grid-container-draggable {
  display: grid;
  gap: var(--grid-gap, 10px);
  grid-template-columns: var(--grid-columns, 1fr 1fr);
  min-height: 40px;
}

/* 宫格（移动端）：宫格项按列数排布（列数/间距由行内样式控制），单元格保证最小可视高度 */
.grid-nav-draggable {
  min-height: 40px;

  > .canvas-item {
    min-height: 64px;

    /* 非容器宫格项（图标+文字外观）撑满单元格 */
    .item-content {
      height: 100%;
    }
  }
}

.container-wrapper {
  width: 100%;
}

/* 在线组件容器：本体铺满容器宽度，落区由组件模板内部渲染 */
.online-container-body {
  width: 100%;
  min-width: 0;
}

/* 悬浮容器：设计模式下强制 relative，避免 position:fixed 脱离画布 */
.floating-container .container-wrapper,
.floating-container .container-draggable {
  position: relative;
}

/* 悬浮容器内容区高度和圆角由 CSS 变量控制，不包含拖拽手柄 */
.floating-container > .container-wrapper {
  height: var(--floating-height, auto);
  border-radius: var(--floating-radius, 8px);
  overflow: hidden;
}

/* 悬浮容器内部子组件移除设计模式 padding，与预览保持一致 */
.floating-container .canvas-item {
  padding: 0 !important;
}

/* 悬浮容器子组件：绝对定位，宽高由 schema.style 内联样式控制 */
.floating-child-item {
  position: absolute;
  box-sizing: border-box;
}

/* 悬浮容器子组件内的 item-content 应填满父级宽度 */
.floating-child-item > .item-content {
  width: 100%;
}

/* 悬浮容器在画布中绝对定位，脱离文档流 */
.canvas-item.is-floating {
  position: absolute;
  padding: 0 !important;

  // 拖拽中时提升层级并添加阴影
  &.is-floating-dragging {
    z-index: 9999 !important;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
  }
}

/* 悬浮容器移动手柄 */
.floating-move-handle {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  font-size: 12px;
  color: #909399;
  background: var(--el-fill-color-light);
  border-radius: 4px 4px 0 0;
  cursor: move;
  user-select: none;
  border-bottom: 1px solid var(--el-border-color-lighter);

  .el-icon {
    font-size: 14px;
    flex-shrink: 0;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.is-dragging {
    cursor: grabbing;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
}

.form-container {
  background: color-mix(in srgb, var(--el-color-primary) 3%, transparent);
}

.container-empty-hint {
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
  padding: 20px 0;
}

.ghost-item {
  opacity: 0.5;
  border: 2px dashed var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
}

// 锁定标识
.lock-indicator {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  background: #e6a23c;
  color: #fff;
  border-radius: 50%;
  font-size: 10px;
  pointer-events: none;
}

// 模板过期角标
.outdated-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 8;
  padding: 1px 5px;
  background: var(--el-color-warning, #e6a23c);
  color: #fff;
  border-radius: 8px;
  font-size: 10px;
  line-height: 14px;
  cursor: pointer;
  user-select: none;

  &:hover {
    opacity: 0.85;
  }
}

// 隐藏状态覆盖层
.hidden-overlay {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.03);
  pointer-events: none;

  .hidden-text {
    padding: 2px 10px;
    background: rgba(0, 0, 0, 0.55);
    color: #fff;
    font-size: 11px;
    border-radius: 3px;
    white-space: nowrap;
  }
}

// 对话框容器区域样式
.dialog-zone {
  position: relative;
  padding: 6px 8px;
  min-height: 36px;
  border-bottom: 1px dashed var(--el-border-color-lighter);

  &:last-child {
    border-bottom: none;
  }
}

.dialog-zone--header {
  background: color-mix(in srgb, var(--el-color-info) 3%, transparent);
}

.dialog-zone--body {
  min-height: 60px;
}

.dialog-zone--footer {
  background: color-mix(in srgb, var(--el-color-warning) 3%, transparent);
}

.dialog-zone-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  user-select: none;
  pointer-events: none;
  display: block;
  margin-bottom: 4px;
}

.dialog-zone-draggable {
  min-height: 24px;
}

/* ── 通用具名插槽（在线组件等） ───────────────────────────── */
.generic-slot-container {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
  background: color-mix(in srgb, var(--el-color-info) 2%, transparent);
}

.generic-slot-zone {
  border-bottom: none;
  border: 1px dashed transparent;
  border-radius: 4px;
  transition:
    background-color 0.15s,
    border-color 0.15s;

  &.is-drag-over {
    border-color: var(--el-color-primary);
    background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);

    .dialog-zone-label {
      color: var(--el-color-primary);
    }
  }
}

.generic-slot-zone .dialog-zone-draggable {
  min-height: 32px;
}

.generic-slot-label {
  display: flex;
  align-items: center;
  gap: 6px;
}

.slot-name {
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.slot-tag {
  padding: 0 4px;
  border-radius: 3px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-weight: 400;
  line-height: 16px;

  &--default {
    background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
    color: var(--el-color-primary);
  }

  &--count {
    background: color-mix(in srgb, var(--el-color-success) 12%, transparent);
    color: var(--el-color-success);
  }
}

.slot-empty-hint {
  margin-top: 4px;
  padding: 12px 0;
  border: 1px dashed var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

/* ── 文字提示容器 ─────────────────────────────────────────── */
.tooltip-canvas-container {
  border: 1px dashed var(--el-border-color-light, #dcdfe6);
  border-radius: 4px;
  padding: 4px;
  display: inline-block;
  vertical-align: top;
}

.tooltip-draggable {
  min-height: 0;
}

.tooltip-draggable:empty {
  min-height: 28px;
}

.tooltip-empty-hint {
  color: var(--el-color-warning, #e6a23c) !important;
  font-size: 11px;
  text-align: center;
  padding: 4px 12px;
  white-space: nowrap;
}

/* ── 通用选择器容器 ───────────────────────────────────── */
.remote-select-form-item {
  margin-bottom: 6px;
  pointer-events: auto;
  position: relative;
}

.remote-select-canvas-select {
  width: 100%;
  pointer-events: none;

  :deep(.el-select) {
    width: 100%;
  }

  .remote-select-search-icon {
    color: var(--el-text-color-secondary, #909399);
    cursor: pointer;
  }
}

.remote-select-canvas-dialog {
  position: relative;
  border: 1px dashed var(--el-border-color-light, #dcdfe6);
  border-radius: 4px;
  padding: 4px;
  min-height: 60px;

  .remote-select-zone-label {
    position: absolute;
    top: 2px;
    left: 6px;
    font-size: 10px;
    color: var(--el-text-color-secondary, #909399);
    user-select: none;
    pointer-events: none;
    z-index: 1;
  }
}

.remote-select-draggable {
  min-height: 40px;
  padding-top: 14px;
}

.remote-select-collapsed-hint {
  padding: 4px 10px;
  font-size: 11px;
  color: var(--el-text-color-secondary, #909399);
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px dashed var(--el-border-color-extra-light, #f2f6fc);
  border-radius: 4px;
  text-align: center;
  user-select: none;
}
</style>
