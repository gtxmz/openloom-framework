<template>
  <div class="excel-cell-style-editor">
    <div class="excel-cell-style-editor__hint">{{ scopeText }}</div>

    <!-- 线条：线型样例 + 颜色（对照 Excel「设置单元格格式 → 边框」的线条区） -->
    <div class="excel-cell-style-editor__section">线条</div>
    <div class="excel-cell-style-editor__lines">
      <button
        v-for="item in LINE_PRESETS"
        :key="item.id"
        type="button"
        class="excel-cell-style-editor__line"
        :class="{ 'is-active': penId === item.id }"
        @click="penId = item.id"
      >
        <span
          class="excel-cell-style-editor__line-sample"
          :class="{ 'is-none': item.style === 'none' }"
          :style="lineSampleStyle(item)"
        ></span>
        <span class="excel-cell-style-editor__line-text">{{ item.label }}</span>
      </button>
    </div>
    <div class="excel-cell-style-editor__color">
      <button type="button" class="excel-cell-style-editor__auto" @click="resetPenColor">
        自动
      </button>
      <span class="excel-cell-style-editor__color-bar" :style="{ background: penColor }"></span>
      <el-color-picker
        :model-value="penColor"
        size="small"
        :predefine="COLOR_PRESETS"
        @update:model-value="setPenColor"
      />
    </div>

    <!-- 预置：无 / 外边框 / 内部 / 全部框线 -->
    <div class="excel-cell-style-editor__section">预置</div>
    <div class="excel-cell-style-editor__presets">
      <el-tooltip v-for="preset in PRESETS" :key="preset.value" :content="preset.title" placement="top">
        <button
          type="button"
          class="excel-cell-style-editor__preset"
          @click="applyPreset(preset.value)"
        >
          <span class="excel-cell-style-editor__preset-icon" :class="'is-' + preset.value"></span>
          <span class="excel-cell-style-editor__preset-text">{{ preset.label }}</span>
        </button>
      </el-tooltip>
    </div>

    <!-- 边框：左侧 上/内部横线/下，中间 2x2 示意，底部 左/内部竖线/右（对照 Excel 的按钮分布） -->
    <div class="excel-cell-style-editor__section">边框</div>
    <div class="excel-cell-style-editor__border-grid">
      <div class="excel-cell-style-editor__border-col">
        <el-tooltip content="上边框" placement="left">
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{ 'is-on': edgeOn('top') }"
            @click="toggleSide('top')"
          >
            <span class="excel-cell-style-editor__border-icon is-top"></span>
          </button>
        </el-tooltip>
        <el-tooltip
          :content="innerEdgeState.horizontal.has ? '内部横线' : '所选区域不足两行，没有内部横线'"
          placement="left"
        >
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{
              'is-on': innerEdgeState.horizontal.on,
              'is-off': !innerEdgeState.horizontal.has
            }"
            @click="toggleInnerEdge('horizontal')"
          >
            <span class="excel-cell-style-editor__border-icon is-inner-horizontal"></span>
          </button>
        </el-tooltip>
        <el-tooltip content="下边框" placement="left">
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{ 'is-on': edgeOn('bottom') }"
            @click="toggleSide('bottom')"
          >
            <span class="excel-cell-style-editor__border-icon is-bottom"></span>
          </button>
        </el-tooltip>
      </div>

      <div class="excel-cell-style-editor__preview">
        <span v-for="n in 4" :key="n" class="excel-cell-style-editor__preview-cell">文本</span>
      </div>

      <div class="excel-cell-style-editor__border-row">
        <el-tooltip content="左边框" placement="bottom">
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{ 'is-on': edgeOn('left') }"
            @click="toggleSide('left')"
          >
            <span class="excel-cell-style-editor__border-icon is-left"></span>
          </button>
        </el-tooltip>
        <el-tooltip
          :content="innerEdgeState.vertical.has ? '内部竖线' : '所选区域不足两列，没有内部竖线'"
          placement="bottom"
        >
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{
              'is-on': innerEdgeState.vertical.on,
              'is-off': !innerEdgeState.vertical.has
            }"
            @click="toggleInnerEdge('vertical')"
          >
            <span class="excel-cell-style-editor__border-icon is-inner-vertical"></span>
          </button>
        </el-tooltip>
        <el-tooltip content="右边框" placement="bottom">
          <button
            type="button"
            class="excel-cell-style-editor__border-btn"
            :class="{ 'is-on': edgeOn('right') }"
            @click="toggleSide('right')"
          >
            <span class="excel-cell-style-editor__border-icon is-right"></span>
          </button>
        </el-tooltip>
      </div>
    </div>

    <!-- 字体 -->
    <div class="excel-cell-style-editor__section">字体</div>
    <div class="excel-cell-style-editor__font">
      <el-input-number
        :model-value="currentFont.size"
        :min="EXCEL_MIN_FONT_SIZE"
        :max="EXCEL_MAX_FONT_SIZE"
        :controls="false"
        size="small"
        placeholder="字号"
        class="excel-cell-style-editor__font-size"
        @update:model-value="v => setFontField('size', v ?? undefined)"
      />
      <el-button
        size="small"
        class="excel-cell-style-editor__font-btn is-bold"
        :type="currentFont.bold ? 'primary' : ''"
        title="加粗"
        @click="toggleFont('bold')"
      >
        B
      </el-button>
      <el-button
        size="small"
        class="excel-cell-style-editor__font-btn is-italic"
        :type="currentFont.italic ? 'primary' : ''"
        title="倾斜"
        @click="toggleFont('italic')"
      >
        I
      </el-button>
      <el-button
        size="small"
        class="excel-cell-style-editor__font-btn is-underline"
        :type="currentFont.underline ? 'primary' : ''"
        title="下划线"
        @click="toggleFont('underline')"
      >
        U
      </el-button>
      <el-button
        size="small"
        class="excel-cell-style-editor__font-btn is-strike"
        :type="currentFont.strike ? 'primary' : ''"
        title="删除线"
        @click="toggleFont('strike')"
      >
        S
      </el-button>
      <el-color-picker
        :model-value="currentFont.color"
        size="small"
        @update:model-value="v => setFontField('color', v || undefined)"
      />
    </div>

    <!-- 背景 -->
    <div class="excel-cell-style-editor__section">背景</div>
    <div class="excel-cell-style-editor__background">
      <el-color-picker :model-value="currentBackground" size="small" @update:model-value="setBackground" />
      <el-button link type="primary" size="small" @click="setBackground(undefined)">清除</el-button>
    </div>

    <!-- 行高 -->
    <div class="excel-cell-style-editor__section">行高</div>
    <div class="excel-cell-style-editor__fit">
      <el-switch :model-value="fitContentOn" size="small" @update:model-value="toggleFitContent" />
      <span class="excel-cell-style-editor__fit-label">行高适应内容</span>
    </div>
    <div class="excel-cell-style-editor__fit-desc">
      内容超出设定行高时自动撑高；设置任一单元格会使整行自适应
    </div>

    <div class="excel-cell-style-editor__footer">
      <el-button link type="danger" size="small" @click="clearStyles">
        清除{{ target === "table" ? "整表" : "所选" }}样式
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * excel-cell-style 属性控件：Excel 表格的边框、字体与背景设置
 * 作用范围按画布选区自动推导：有选区作用于选区，无选区作用于整表。
 * 边框写入 cellStyles 覆盖（整表即全表锚点），字体与背景在整表时写入 tableCellStyle 默认。
 */
import { computed, inject, ref } from "vue";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import {
  EXCEL_DEFAULT_BORDER_COLOR,
  EXCEL_MAX_FONT_SIZE,
  EXCEL_MIN_FONT_SIZE,
  applyExcelBorderPreset,
  cellKey,
  collectRectCellKeys,
  mergeExcelCellStyle,
  normalizeExcelGrid,
  resolveCellStyle,
  resolveExcelCells,
  type ExcelBorderLineStyle,
  type ExcelBorderPreset,
  type ExcelBorderSide,
  type ExcelBorderSideName,
  type ExcelCellAnchor,
  type ExcelCellFont,
  type ExcelCellStyle,
  type ExcelCellStyleMap,
  type ExcelRect
} from "../../utils/excelGrid";
import { useExcelSheetSelection } from "../../utils/excelSheetSelection";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ExcelCellStyleEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const designer = inject(DESIGNER_INJECTION_KEY, null);

/** 线型预设：样式与粗细组合，对照 Excel 的线条列表 */
interface LinePreset {
  id: string;
  label: string;
  style: ExcelBorderLineStyle;
  width: number;
}

const LINE_PRESETS: LinePreset[] = [
  { id: "none", label: "无", style: "none", width: 1 },
  { id: "thin", label: "细实线", style: "solid", width: 1 },
  { id: "medium", label: "中实线", style: "solid", width: 2 },
  { id: "thick", label: "粗实线", style: "solid", width: 3 },
  { id: "dashed", label: "虚线", style: "dashed", width: 1 },
  { id: "dotted", label: "点线", style: "dotted", width: 1 },
  { id: "double", label: "双线", style: "double", width: 3 }
];

/** 边框预设（对照 Excel 的预置：无 / 外边框 / 内部 / 全部） */
const PRESETS: Array<{ label: string; value: ExcelBorderPreset; title: string }> = [
  { label: "无", value: "none", title: "清除目标区域的全部边框" },
  { label: "外边框", value: "outline", title: "仅设置目标区域四周的外边框" },
  { label: "内部", value: "inner", title: "仅设置目标区域内部的横线与竖线" },
  { label: "全部框线", value: "all", title: "同时设置外边框与内部框线" }
];

const COLOR_PRESETS = [
  "#303133",
  "#606266",
  "#909399",
  "#c0c4cc",
  "#f56c6c",
  "#e6a23c",
  "#67c23a",
  "#409eff",
  "#ffffff"
];

/** 当前线型 */
const penId = ref<string>("thin");
/** 当前线色 */
const penColor = ref<string>(EXCEL_DEFAULT_BORDER_COLOR);

/** 整表默认样式与单元格覆盖表 */
const tableStyle = computed<ExcelCellStyle>(() => (props.allProps.tableCellStyle || {}) as ExcelCellStyle);
const cellStyles = computed<ExcelCellStyleMap>(() => (props.modelValue || {}) as ExcelCellStyleMap);

/** 当前表格的选区（须属于当前选中的组件，避免串表） */
const selectionState = useExcelSheetSelection();
const selectionRect = computed(() => {
  const state = selectionState.value;
  if (!state) return null;
  return state.componentId === designer?.selectedComponentId ? state.rect : null;
});
const hasSelection = computed(() => !!selectionRect.value);

/** 作用目标：有选区即为选区，无选区为整表 */
const target = computed<"table" | "cells">(() => (hasSelection.value ? "cells" : "table"));

/** 作用矩形：选区或整表 */
const effectiveRect = computed<ExcelRect>(() => {
  const rect = selectionRect.value;
  if (rect) return { ...rect };
  const grid = normalizeExcelGrid(props.allProps.grid);
  return { r0: 0, c0: 0, r1: grid.rows.length - 1, c1: grid.cols.length - 1 };
});

/** 行列号到锚点格的映射（合并块内每格都指向锚点） */
function buildAnchorMap(): Map<string, ExcelCellAnchor> {
  const layout = resolveExcelCells(props.allProps.grid);
  const map = new Map<string, ExcelCellAnchor>();
  for (const anchor of layout.anchors) {
    for (let r = anchor.r; r < anchor.r + anchor.rowSpan; r++) {
      for (let c = anchor.c; c < anchor.c + anchor.colSpan; c++) map.set(cellKey(r, c), anchor);
    }
  }
  return map;
}

/** 目标范围内的锚点格键 */
const targetAnchorKeys = computed<string[]>(() => {
  const layout = resolveExcelCells(props.allProps.grid);
  if (target.value === "table") return layout.anchors.map(anchor => anchor.key);
  const rect = selectionRect.value;
  if (!rect) return [];
  return collectRectCellKeys(rect).filter(key => !layout.coveredKeys.has(key));
});

/** 当前作用目标下用于回显的样式（单元格目标取首个锚点） */
const currentStyle = computed<ExcelCellStyle>(() => {
  if (target.value === "table") return tableStyle.value;
  const first = targetAnchorKeys.value[0];
  return first ? resolveCellStyle(tableStyle.value, cellStyles.value, first) : {};
});
const currentFont = computed<ExcelCellFont>(() => currentStyle.value.font || {});
const currentBackground = computed(() => currentStyle.value.background);

const scopeText = computed(() => {
  const rect = selectionRect.value;
  if (!rect) return "未选择单元格，作用于整表";
  const count = (rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1);
  return `作用于 R${rect.r0 + 1}C${rect.c0 + 1}:R${rect.r1 + 1}C${rect.c1 + 1}，共 ${count} 格`;
});

/** 当前画笔（线型内置粗细，颜色缺失时取默认色） */
function currentPen(): ExcelBorderSide {
  const preset = LINE_PRESETS.find(item => item.id === penId.value) || LINE_PRESETS[1];
  return { style: preset.style, width: preset.width, color: penColor.value || EXCEL_DEFAULT_BORDER_COLOR };
}

/** 线型样例的内联样式：按当前颜色绘制一条样例线 */
function lineSampleStyle(item: LinePreset): Record<string, string> {
  if (item.style === "none") return {};
  return {
    borderTopWidth: `${item.width}px`,
    borderTopStyle: item.style,
    borderTopColor: penColor.value || EXCEL_DEFAULT_BORDER_COLOR
  };
}

function setPenColor(value: string | null): void {
  penColor.value = value || EXCEL_DEFAULT_BORDER_COLOR;
}

function resetPenColor(): void {
  penColor.value = EXCEL_DEFAULT_BORDER_COLOR;
}

function styleHasContent(style: ExcelCellStyle | undefined): boolean {
  if (!style) return false;
  return (
    !!style.background ||
    !!style.border ||
    !!style.fitContent ||
    (!!style.font && Object.keys(style.font).length > 0)
  );
}

/** 设置某条外边框：已则取消（显式无线），未则应用当前画笔 */
function toggleSide(side: ExcelBorderSideName): void {
  const rect = effectiveRect.value;
  const anchorMap = buildAnchorMap();
  const keys = new Set<string>();
  for (let r = rect.r0; r <= rect.r1; r++) {
    for (let c = rect.c0; c <= rect.c1; c++) {
      const anchor = anchorMap.get(cellKey(r, c));
      if (anchor) keys.add(anchor.key);
    }
  }
  if (!keys.size) return;
  const pen = currentPen();
  const off: ExcelBorderSide = { style: "none", width: 1, color: pen.color };
  const remove = edgeOn(side);
  const next: ExcelCellStyleMap = { ...cellStyles.value };
  for (const key of keys) {
    const style = mergeExcelCellStyle(next[key], null);
    const border = { ...(style.border || {}) };
    border[side] = remove ? off : pen;
    style.border = border;
    if (styleHasContent(style)) next[key] = style;
    else delete next[key];
  }
  emit("update:modelValue", next);
}

/** 目标区域内的内部接缝：每条缝由上方/左方格自身的一条边承载 */
function innerEdges(axis: "horizontal" | "vertical"): Array<{ key: string; side: ExcelBorderSideName }> {
  const rect = effectiveRect.value;
  const anchorMap = buildAnchorMap();
  const edges: Array<{ key: string; side: ExcelBorderSideName }> = [];
  if (axis === "horizontal") {
    for (let r = rect.r0; r < rect.r1; r++) {
      for (let c = rect.c0; c <= rect.c1; c++) {
        const self = anchorMap.get(cellKey(r, c));
        const below = anchorMap.get(cellKey(r + 1, c));
        if (!self || !below || self.key === below.key) continue;
        edges.push({ key: self.key, side: "bottom" });
      }
    }
  } else {
    for (let c = rect.c0; c < rect.c1; c++) {
      for (let r = rect.r0; r <= rect.r1; r++) {
        const self = anchorMap.get(cellKey(r, c));
        const right = anchorMap.get(cellKey(r, c + 1));
        if (!self || !right || self.key === right.key) continue;
        edges.push({ key: self.key, side: "right" });
      }
    }
  }
  return edges;
}

/** 内部横/竖线的可用性（区域内有该方向的缝）与是否已全部有线 */
const innerEdgeState = computed(() => {
  const build = (axis: "horizontal" | "vertical") => {
    const edges = innerEdges(axis);
    return {
      has: edges.length > 0,
      on:
        edges.length > 0 &&
        edges.every(edge => {
          const value = resolveCellStyle(tableStyle.value, cellStyles.value, edge.key).border?.[edge.side];
          return !!value && value.style !== "none";
        })
    };
  };
  return { horizontal: build("horizontal"), vertical: build("vertical") };
});

/** 设置内部横线 / 竖线：目标范围内存在计数即视为开启，再点则整体关闭 */
function toggleInnerEdge(axis: "horizontal" | "vertical"): void {
  const edges = innerEdges(axis);
  if (!edges.length) return;
  const pen = currentPen();
  const off: ExcelBorderSide = { style: "none", width: 1, color: pen.color };
  const allOn = innerEdgeState.value[axis].on;
  const next: ExcelCellStyleMap = { ...cellStyles.value };
  for (const edge of edges) {
    const style = mergeExcelCellStyle(next[edge.key], null);
    const border = { ...(style.border || {}) };
    border[edge.side] = allOn ? off : pen;
    style.border = border;
    next[edge.key] = style;
  }
  emit("update:modelValue", next);
}

/** 边是否处于有线状态（显式无线不亮） */
function edgeOn(side: ExcelBorderSideName): boolean {
  const key = targetAnchorKeys.value[0];
  if (!key) return false;
  const value = resolveCellStyle(tableStyle.value, cellStyles.value, key).border?.[side];
  return !!value && value.style !== "none";
}

/** 应用边框预设（整表或选区，统一写入覆盖表） */
function applyPreset(preset: ExcelBorderPreset): void {
  emit("update:modelValue", applyExcelBorderPreset(props.allProps.grid, cellStyles.value, effectiveRect.value, preset, currentPen()));
}

/** 字体与背景：整表写默认样式，单元格写覆盖 */
function patchTarget(patch: (base: ExcelCellStyle) => ExcelCellStyle): void {
  if (target.value === "table") {
    props.onSiblingChange?.("tableCellStyle", patch(mergeExcelCellStyle(tableStyle.value, null)));
    return;
  }
  const keys = targetAnchorKeys.value;
  if (!keys.length) return;
  const next: ExcelCellStyleMap = { ...cellStyles.value };
  for (const key of keys) {
    // 只对覆盖样式打补丁，未涉及的字段继续继承整表默认
    const result = patch(mergeExcelCellStyle(next[key], null));
    if (styleHasContent(result)) next[key] = result;
    else delete next[key];
  }
  emit("update:modelValue", next);
}

function setFontField(key: keyof ExcelCellFont, value: unknown): void {
  patchTarget(style => {
    const font: ExcelCellFont = { ...(style.font || {}) };
    if (value === undefined || value === null) delete font[key];
    else (font as Record<keyof ExcelCellFont, unknown>)[key] = value;
    return { ...style, font: Object.keys(font).length ? font : undefined };
  });
}

function toggleFont(key: "bold" | "italic" | "underline" | "strike"): void {
  setFontField(key, currentFont.value[key] ? undefined : true);
}

function setBackground(color?: string | null): void {
  patchTarget(style => ({ ...style, background: color || undefined }));
}

/** 目标是否整体启用了行高适应内容（单元格目标要求全部开启才算开） */
const fitContentOn = computed(() => {
  if (target.value === "table") return tableStyle.value.fitContent === true;
  const keys = targetAnchorKeys.value;
  return (
    keys.length > 0 &&
    keys.every(key => resolveCellStyle(tableStyle.value, cellStyles.value, key).fitContent === true)
  );
});

/** 切换行高适应内容：未全开时统一开启，全开时统一关闭 */
function toggleFitContent(value: boolean | string | number): void {
  const on = value === true;
  patchTarget(style => {
    if (on) return { ...style, fitContent: true };
    const next = { ...style };
    delete next.fitContent;
    return next;
  });
}

/** 清除目标上的全部样式，恢复继承关系 */
function clearStyles(): void {
  if (target.value === "table") {
    props.onSiblingChange?.("tableCellStyle", {});
    emit("update:modelValue", {});
    return;
  }
  const next: ExcelCellStyleMap = { ...cellStyles.value };
  for (const key of targetAnchorKeys.value) delete next[key];
  emit("update:modelValue", next);
}
</script>

<style scoped lang="scss">
.excel-cell-style-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;

  &__hint {
    font-size: 12px;
    color: var(--el-text-color-secondary, #909399);
    line-height: 18px;
    word-break: break-all;
  }

  &__section {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary, #909399);
    line-height: 18px;
  }

  &__lines {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
  }

  &__line {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 26px;
    padding: 0 6px;
    border: 1px solid var(--el-border-color-lighter, #ebeef5);
    border-radius: 3px;
    background: var(--el-fill-color-blank, #fff);
    cursor: pointer;
  }

  &__line:hover {
    border-color: var(--el-color-primary-light-5, #a0cfff);
  }

  &__line.is-active {
    border-color: var(--el-color-primary, #409eff);
    box-shadow: 0 0 0 1px var(--el-color-primary, #409eff) inset;
  }

  &__line-sample {
    flex: none;
    width: 34px;
    height: 0;
    box-sizing: border-box;
  }

  &__line-sample.is-none {
    height: 10px;
    background: linear-gradient(
      to top right,
      transparent 46%,
      var(--el-text-color-placeholder, #a8abb2) 46%,
      var(--el-text-color-placeholder, #a8abb2) 54%,
      transparent 54%
    );
  }

  &__line-text {
    min-width: 0;
    font-size: 12px;
    color: var(--el-text-color-regular, #606266);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__color {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__auto {
    flex: none;
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--el-border-color, #dcdfe6);
    border-radius: 3px;
    background: var(--el-fill-color-blank, #fff);
    color: var(--el-text-color-regular, #606266);
    font-size: 12px;
    line-height: 20px;
    cursor: pointer;
  }

  &__auto:hover {
    border-color: var(--el-color-primary, #409eff);
    color: var(--el-color-primary, #409eff);
  }

  &__color-bar {
    flex: 1;
    min-width: 0;
    height: 6px;
    border: 1px solid var(--el-border-color-lighter, #ebeef5);
    border-radius: 3px;
  }

  &__presets {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
  }

  &__preset {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 6px 0 4px;
    border: 1px solid var(--el-border-color-lighter, #ebeef5);
    border-radius: 3px;
    background: var(--el-fill-color-blank, #fff);
    color: var(--el-text-color-regular, #606266);
    cursor: pointer;
  }

  &__preset:hover {
    border-color: var(--el-color-primary-light-5, #a0cfff);
    color: var(--el-color-primary, #409eff);
  }

  &__preset-icon {
    position: relative;
    display: block;
    box-sizing: border-box;
    width: 22px;
    height: 22px;
  }

  &__preset-icon.is-none {
    border: 1px dashed var(--el-border-color, #dcdfe6);
  }

  &__preset-icon.is-none::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top right,
      transparent 45%,
      currentColor 45%,
      currentColor 55%,
      transparent 55%
    );
    opacity: 0.5;
  }

  &__preset-icon.is-outline {
    border: 1px solid currentColor;
  }

  &__preset-icon.is-inner {
    border: 1px dashed var(--el-border-color, #dcdfe6);
  }

  &__preset-icon.is-inner::before,
  &__preset-icon.is-inner::after {
    content: "";
    position: absolute;
    background: currentColor;
  }

  &__preset-icon.is-inner::before {
    left: 0;
    right: 0;
    top: 50%;
    height: 1px;
    margin-top: -0.5px;
  }

  &__preset-icon.is-inner::after {
    top: 0;
    bottom: 0;
    left: 50%;
    width: 1px;
    margin-left: -0.5px;
  }

  &__preset-icon.is-all {
    border: 1px solid currentColor;
  }

  &__preset-icon.is-all::before,
  &__preset-icon.is-all::after {
    content: "";
    position: absolute;
    background: currentColor;
  }

  &__preset-icon.is-all::before {
    left: 0;
    right: 0;
    top: 50%;
    height: 1px;
    margin-top: -0.5px;
  }

  &__preset-icon.is-all::after {
    top: 0;
    bottom: 0;
    left: 50%;
    width: 1px;
    margin-left: -0.5px;
  }

  &__preset-text {
    font-size: 12px;
    line-height: 16px;
  }

  &__border-grid {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    grid-template-rows: auto auto;
    column-gap: 6px;
    row-gap: 4px;
  }

  &__border-col {
    grid-column: 1;
    grid-row: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    gap: 4px;
  }

  &__border-row {
    grid-column: 2;
    grid-row: 2;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  &__border-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 3px;
    background: transparent;
    color: var(--el-text-color-regular, #606266);
    cursor: pointer;
  }

  &__border-btn:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &__border-btn.is-on {
    color: var(--el-color-primary, #409eff);
    background: var(--el-color-primary-light-9, #ecf5ff);
  }

  &__border-btn.is-off {
    color: var(--el-text-color-placeholder, #a8abb2);
    cursor: not-allowed;
  }

  &__border-btn.is-off:hover {
    background: transparent;
  }

  /* 图标统一画 2x2 浅灰底网格，作用边以 2px 实线加粗，内部缝与四边一眼可分 */
  &__border-icon {
    position: relative;
    display: block;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border: 1px dashed var(--el-border-color, #dcdfe6);
  }

  &__border-icon::before,
  &__border-icon::after {
    content: "";
    position: absolute;
    box-sizing: border-box;
    opacity: 0.7;
  }

  &__border-icon::before {
    left: 0;
    right: 0;
    top: 50%;
    margin-top: -0.5px;
    border-top: 1px dashed var(--el-border-color-lighter, #ebeef5);
  }

  &__border-icon::after {
    top: 0;
    bottom: 0;
    left: 50%;
    margin-left: -0.5px;
    border-left: 1px dashed var(--el-border-color-lighter, #ebeef5);
  }

  &__border-icon.is-top {
    border-top: 2px solid currentColor;
  }

  &__border-icon.is-bottom {
    border-bottom: 2px solid currentColor;
  }

  &__border-icon.is-left {
    border-left: 2px solid currentColor;
  }

  &__border-icon.is-right {
    border-right: 2px solid currentColor;
  }

  &__border-icon.is-inner-horizontal::before {
    margin-top: -1px;
    border-top: 2px solid currentColor;
    opacity: 1;
  }

  &__border-icon.is-inner-vertical::after {
    margin-left: -1px;
    border-left: 2px solid currentColor;
    opacity: 1;
  }

  &__preview {
    grid-column: 2;
    grid-row: 1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
    min-height: 92px;
    border: 1px solid var(--el-border-color, #dcdfe6);
    background: var(--el-fill-color-blank, #fff);
  }

  &__preview-cell {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: var(--el-text-color-secondary, #909399);
  }

  &__preview-cell:nth-child(odd) {
    border-right: 1px solid var(--el-border-color-lighter, #ebeef5);
  }

  &__preview-cell:nth-child(-n + 2) {
    border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
  }

  &__font {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  &__font-size {
    width: 60px;
    flex: none;
  }

  &__font-btn {
    width: 24px;
    height: 24px;
    padding: 0;
    font-size: 12px;
  }

  &__font-btn.is-bold {
    font-weight: 700;
  }

  &__font-btn.is-italic {
    font-style: italic;
  }

  &__font-btn.is-underline {
    text-decoration: underline;
  }

  &__font-btn.is-strike {
    text-decoration: line-through;
  }

  &__background {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__fit {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__fit-label {
    font-size: 12px;
    color: var(--el-text-color-regular, #606266);
    line-height: 18px;
  }

  &__fit-desc {
    font-size: 12px;
    color: var(--el-text-color-secondary, #909399);
    line-height: 18px;
  }

  &__footer {
    display: flex;
    justify-content: flex-end;
  }
}
</style>