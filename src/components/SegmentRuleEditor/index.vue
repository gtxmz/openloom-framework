<template>
  <div class="segment-rule-editor">
    <!-- 组件面板：拖拽来源 -->
    <div class="editor-palette">
      <span class="palette-label">组件：</span>
      <draggable
        :list="palette"
        :group="{ name: group, pull: 'clone', put: false }"
        :sort="false"
        :clone="cloneSegment"
        :filter="paletteFilter"
        item-key="type"
        class="palette-list"
      >
        <template #item="{ element }">
          <div class="palette-item" :class="{ 'palette-item--disabled': isSegmentTypeUsed(element.type) }">
            <Icon :icon="element.icon" width="12" />
            <span>{{ element.label }}</span>
          </div>
        </template>
      </draggable>
    </div>

    <!-- 拼接区：拖拽目标，可排序 -->
    <div class="editor-drop-wrapper">
      <draggable
        :model-value="segments"
        :group="{ name: group, put: true }"
        :animation="200"
        :move="onCanvasMove"
        item-key="id"
        class="editor-drop-zone"
        ghost-class="ghost-segment"
        @update:model-value="onSegmentsUpdate"
      >
        <template #item="{ element }">
          <div class="segment-item">
            <span class="segment-tag" :class="`segment-tag--${element.type}`">{{ segmentTagText(element.type) }}</span>
            <slot name="control" :segment="element"></slot>
            <el-icon class="segment-remove" @click="removeSegment(element.id)">
              <Close />
            </el-icon>
          </div>
        </template>
      </draggable>
      <div v-if="!segments.length" class="drop-empty">{{ emptyText }}</div>
    </div>

    <!-- 实时预览 -->
    <div class="editor-preview">
      <span class="preview-label">预览：</span>
      <span class="preview-text" :class="{ 'preview-text--warning': previewWarning }">{{ previewText }}</span>
    </div>
  </div>
</template>

<script lang="ts" setup generic="T extends { id: string; type: string }">
import { computed } from "vue";
import { Close } from "@element-plus/icons-vue";
import draggable from "vuedraggable-es";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "SegmentRuleEditor" });

const props = defineProps<{
  modelValue: T[];
  /** 组件面板元数据（拖拽来源；tag 为画布标签短文案） */
  palette: { type: T["type"]; label: string; tag: string; icon: string }[];
  /** 画布中最多存在一个的片段类型（固定文本等可多个） */
  singletonTypes: T["type"][];
  /** 拖拽分组名：同页多个编辑器必须取不同名，避免互相拖串 */
  group: string;
  /** 空画布提示文案 */
  emptyText: string;
  /** 克隆新片段（唯一 id + 类型默认值） */
  createSegment: (type: T["type"]) => T;
  /** 片段列表转预览文本 */
  toSample: (segments: T[]) => string;
  /** 预览告警判定（如超长），告警时预览文本以警示色展示 */
  sampleWarn?: (sample: string) => boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: T[]] }>();

// vuedraggable move 回调事件（仅声明本组件用到的字段）
interface DragMoveEvent {
  draggedContext?: { element?: Partial<T> };
}

// 当前已拼接的片段（单向读取父级数据，结构变更通过 emit 回传）
const segments = computed<T[]>(() => props.modelValue ?? []);

// 拖拽克隆生成新片段（带唯一 id 与默认值）
const cloneSegment = (item: { type: T["type"] }): T => props.createSegment(item.type);

// 单例片段在画布中只能存在一个，已放入时面板对应组件禁用
const isSegmentTypeUsed = (type: T["type"]) =>
  props.singletonTypes.includes(type) && segments.value.some(segment => segment.type === type);

// 面板禁用项不允许发起拖拽（Sortable filter，返回 true 时阻止拖拽）
const paletteFilter = (evt: Event) => {
  const item = (evt.target as HTMLElement)?.closest(".palette-item");
  return !!item?.classList.contains("palette-item--disabled");
};

// 画布落点兜底校验：拒绝重复拖入单例片段（画布内已有元素带 id，属于排序操作正常放行）
const onCanvasMove = (evt: DragMoveEvent) => {
  const element = evt.draggedContext?.element;
  if (!element || element.id || !element.type) return true;
  return !isSegmentTypeUsed(element.type);
};

// 拼接区结构变化（排序 / 新增克隆）时回传父级
const onSegmentsUpdate = (list: T[]) => {
  emit("update:modelValue", list);
};

// 删除片段
const removeSegment = (id: string) => {
  emit(
    "update:modelValue",
    segments.value.filter(segment => segment.id !== id)
  );
};

// 画布标签短文案（取面板元数据）
const segmentTagText = (type: T["type"]) => props.palette.find(item => item.type === type)?.tag ?? type;

// 实时预览
const previewText = computed(() => props.toSample(segments.value));
const previewWarning = computed(() => props.sampleWarn?.(previewText.value) ?? false);
</script>

<style lang="scss" scoped>
.segment-rule-editor {
  width: 100%;

  .editor-palette {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;

    .palette-label {
      flex-shrink: 0;
      font-size: 13px;
      color: var(--el-text-color-regular);
    }

    .palette-list {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .palette-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border: 1px solid var(--el-border-color);
      border-radius: 4px;
      background: var(--el-fill-color-light);
      color: var(--el-text-color-regular);
      font-size: 13px;
      cursor: grab;
      user-select: none;
      transition: all 0.2s;

      &:hover {
        border-color: var(--el-color-primary);
        color: var(--el-color-primary);
        background: var(--el-color-primary-light-9);
      }

      &--disabled {
        cursor: not-allowed;
        opacity: 0.5;
        border-color: var(--el-border-color-lighter);
        color: var(--el-text-color-placeholder);
        background: var(--el-fill-color-lighter);

        &:hover {
          border-color: var(--el-border-color-lighter);
          color: var(--el-text-color-placeholder);
          background: var(--el-fill-color-lighter);
        }
      }
    }
  }

  .editor-drop-wrapper {
    position: relative;
    margin-top: 10px;
    padding: 8px;
    min-height: 52px;
    border: 1px dashed var(--el-border-color);
    border-radius: 4px;
    background: var(--el-fill-color-blank);

    .editor-drop-zone {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-height: 36px;
    }

    .drop-empty {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      color: var(--el-text-color-placeholder);
      pointer-events: none;
    }
  }

  .segment-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border: 1px solid var(--el-border-color-light);
    border-radius: 4px;
    background: var(--el-bg-color);
    cursor: move;

    .segment-tag {
      flex-shrink: 0;
      padding: 0 6px;
      height: 20px;
      line-height: 20px;
      border-radius: 3px;
      font-size: 12px;
      color: #fff;
      // 未单独配色的片段类型统一走信息色
      background: var(--el-color-info);

      &--text {
        background: var(--el-color-primary);
      }

      &--date {
        background: var(--el-color-success);
      }

      &--serial {
        background: var(--el-color-warning);
      }

      // 运行时填充的动态片段：统一灰色语义
      &--moduleName,
      &--businessName,
      &--submitter {
        background: var(--el-color-info);
      }
    }

    .segment-remove {
      flex-shrink: 0;
      cursor: pointer;
      color: var(--el-text-color-secondary);
      transition: color 0.2s;

      &:hover {
        color: var(--el-color-danger);
      }
    }
  }

  .ghost-segment {
    opacity: 0.4;
  }

  .editor-preview {
    margin-top: 10px;
    font-size: 13px;

    .preview-label {
      color: var(--el-text-color-regular);
    }

    .preview-text {
      color: var(--el-color-primary);
      font-weight: 600;
      word-break: break-all;

      &--warning {
        color: var(--el-color-danger);
      }
    }
  }
}
</style>
