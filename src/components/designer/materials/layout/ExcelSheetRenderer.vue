<template>
  <div class="excel-sheet" :class="{ 'is-design': isDesign }" :style="style">
    <div class="excel-sheet__scroll">
      <div ref="gridRef" class="excel-sheet__grid" :style="gridStyle" @mousedown="onGridMouseDown">
        <div
          v-for="anchor in cellLayout.anchors"
          :key="anchor.key"
          class="excel-sheet__cell"
          :class="{ 'is-fit': anchorFits(anchor) }"
          :style="cellStyle(anchor)"
          :data-excel-cell="anchor.key"
          :data-r="anchor.r"
          :data-c="anchor.c"
          :data-rs="anchor.rowSpan"
          :data-cs="anchor.colSpan"
        >
          <!-- 设计态标记：该格启用了行高适应内容（左上角小三角，不参与交互） -->
          <span
            v-if="isDesign && anchorFits(anchor)"
            class="excel-sheet__fit-mark"
            aria-hidden="true"
          ></span>
          <!-- 设计态：每格可拖入组件 -->
          <template v-if="isDesign">
            <draggable
              class="excel-sheet__cell-drop"
              :model-value="getCellChildren(anchor.r, anchor.c)"
              :group="{ name: 'designer', put: true }"
              :disabled="isLocked"
              :animation="200"
              item-key="id"
              :data-container-type="'excelCell'"
              ghost-class="ghost-item"
              :move="handleDragMove"
              @update:model-value="list => setCellChildren(anchor.r, anchor.c, list)"
              @change="onCellDragChange"
              @end="handleDragEnd"
            >
              <template #item="{ element }">
                <div class="excel-cell__child">
                  <span
                    class="excel-cell__child-content"
                    :class="{ 'is-selected': selectedComponentId === element.id }"
                    @click.stop="selectCellChild(element.id)"
                  >
                    <ComponentRenderer :schema="element" mode="design" />
                  </span>
                  <span
                    v-if="selectedComponentId === element.id && !isLocked"
                    class="excel-cell__child-toolbar"
                    @mousedown.stop
                  >
                    <button
                      class="excel-cell__child-remove"
                      type="button"
                      title="删除组件"
                      @click.stop="removeCellChild(anchor.r, anchor.c, element.id)"
                    >
                      ×
                    </button>
                  </span>
                </div>
              </template>
              <template #footer>
                <span v-if="!getCellChildren(anchor.r, anchor.c).length" class="excel-sheet__cell-hint">拖入组件</span>
              </template>
            </draggable>
          </template>

          <!-- 预览/渲染态：单元格内容 -->
          <div v-else class="excel-sheet__cell-body">
            <ComponentRenderer
              v-for="child in getCellChildren(anchor.r, anchor.c)"
              :key="child.id"
              :schema="child"
              :mode="mode"
            />
          </div>
        </div>

        <!-- 设计态：行列尺寸手柄、选区、合并工具条 -->
        <template v-if="isDesign && !isLocked">
          <div
            v-for="(position, index) in colHandlePositions"
            :key="`col-handle-${index}`"
            class="excel-sheet__col-handle"
            :class="{ 'is-last': index === colHandlePositions.length - 1 }"
            :style="{ left: position }"
            @mousedown.stop.prevent="startColResize(index + 1, $event)"
          ></div>
          <div
            v-for="(position, index) in rowHandlePositions"
            :key="`row-handle-${index}`"
            class="excel-sheet__row-handle"
            :class="{ 'is-last': index === rowHandlePositions.length - 1 }"
            :style="{ top: position }"
            @mousedown.stop.prevent="startRowResize(index + 1, $event)"
          ></div>
          <div v-if="selectionBoxStyle" class="excel-sheet__selection" :style="selectionBoxStyle"></div>
          <div v-if="mergeBarState" class="excel-sheet__merge-bar" :style="mergeBarStyle" @mousedown.stop>
            <button
              class="excel-sheet__merge-btn"
              type="button"
              :disabled="mergeBarState.disabled"
              :title="mergeBarState.title"
              @click.stop="mergeBarState.action === 'merge' ? onMergeCells() : onUnmergeCells()"
            >
              {{ mergeBarState.label }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import draggable from "vuedraggable-es";
import { ComponentRenderer } from "../index";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragEnd, handleDragMove } from "../../components/dragRules";
import {
  DESIGN_CELL_PADDING_MIN,
  EXCEL_MAX_SIZE,
  EXCEL_MIN_SIZE,
  cellKey,
  collectMergeSourceKeys,
  cumulativeOffsets,
  isRectMergeValid,
  mergeCells,
  mergeExcelCellStyle,
  normalizeExcelGrid,
  normalizeRect,
  parseMeasuredRowHeights,
  raisePaddingMin,
  resolveCellDrawBorders,
  resolveCellStyle,
  resolveExcelCells,
  resolveRowFitFlags,
  unmergeCells,
  type ExcelBorderSide,
  type ExcelCellAnchor,
  type ExcelCellStyle,
  type ExcelCellStyleMap,
  type ExcelGridConfig,
  type ExcelRect
} from "../../utils/excelGrid";
import { clearExcelSheetSelection, setExcelSheetSelection } from "../../utils/excelSheetSelection";

defineOptions({ name: "ExcelSheetRenderer" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

/** 设计器上下文（仅在设计器内存在） */
const designer = inject(DESIGNER_INJECTION_KEY, null);
const isDesign = computed(() => props.mode === "design");
const selectedComponentId = computed(() => designer?.selectedComponentId ?? null);
const isLocked = computed(() => (designer ? designer.isComponentLocked(props.schema.id) : false));

/** 预置的空子组件列表，避免渲染期向 schema 写入空数组 */
const EMPTY_CHILDREN: ComponentSchema[] = [];

/** 表格结构与外观属性（缺失时兜底默认值） */
const config = computed(() => {
  const p = props.schema.props || {};
  return {
    fillMode: p.fillMode === "stretch" ? "stretch" : "fixed",
    showGrid: p.showGrid !== false,
    gridColor: typeof p.gridColor === "string" && p.gridColor ? p.gridColor : "#DCDFE6",
    gridWidth: Number.isFinite(Number(p.gridWidth)) ? Math.max(0, Number(p.gridWidth)) : 1,
    cellPadding: typeof p.cellPadding === "string" && p.cellPadding ? p.cellPadding : "4px",
    tableCellStyle: (p.tableCellStyle || {}) as ExcelCellStyle,
    cellStyles: (p.cellStyles || {}) as ExcelCellStyleMap
  };
});

const gridConfig = computed<ExcelGridConfig>(() => normalizeExcelGrid(props.schema.props?.grid));

/** 设计态拖拽中的临时尺寸（松手才落盘，保证一次拖拽一条历史） */
const draftCols = ref<number[]>([]);
const draftRows = ref<number[]>([]);

/** 当前视图使用的尺寸：设计态取草稿，运行态取 schema */
const viewCols = computed(() => (isDesign.value ? draftCols.value : gridConfig.value.cols));
const viewRows = computed(() => (isDesign.value ? draftRows.value : gridConfig.value.rows));

/** 视图使用的表格结构（尺寸取草稿，合并取 schema） */
const viewGrid = computed<ExcelGridConfig>(() => ({
  cols: viewCols.value,
  rows: viewRows.value,
  merges: gridConfig.value.merges
}));

const cellLayout = computed(() => resolveExcelCells(viewGrid.value));

/** 列/行累计偏移，供手柄与选区定位 */
const colOffsets = computed(() => cumulativeOffsets(viewCols.value));
const rowOffsets = computed(() => cumulativeOffsets(viewRows.value));

/** 列宽模式：设计态与预览/渲染态一致呈现，便于所见即所得 */
const stretchColumns = computed(() => config.value.fillMode === "stretch");

/** 各行是否启用行高适应内容（行内任一锚点格启用即整行自适应） */
const rowFitFlags = computed(() =>
  resolveRowFitFlags(viewGrid.value, config.value.tableCellStyle, config.value.cellStyles)
);

/** 自适应行在设计态的真实高度（auto 撑高后与设定值不同，定位需用实测） */
const measuredRowHeights = ref<number[]>([]);

/** 网格样式：行高通常取设定值；自适应行以设定值为最小高度 */
const gridStyle = computed(() => {
  const cols = viewCols.value;
  const stretch = stretchColumns.value;
  const columnTemplate = stretch
    ? cols.map(width => `minmax(0, ${Math.max(1, width)}fr)`).join(" ")
    : cols.map(width => `${Math.round(width)}px`).join(" ");
  const width = stretch ? "100%" : `${cols.reduce((sum, item) => sum + item, 0)}px`;
  const rowTemplate = viewRows.value
    .map((height, index) =>
      rowFitFlags.value[index] ? `minmax(${Math.round(height)}px, auto)` : `${Math.round(height)}px`
    )
    .join(" ");
  return {
    gridTemplateColumns: columnTemplate,
    gridTemplateRows: rowTemplate,
    width
  };
});

/** 行边界位置：设计态有实测值时以实测为准（自适应行的实际高度可能大于设定值） */
const rowOffsetNumbers = computed<number[]>(() => {
  const measured = measuredRowHeights.value;
  if (isDesign.value && measured.length === viewRows.value.length) return cumulativeOffsets(measured);
  return rowOffsets.value;
});

/** 行分隔线位置（含末尾边界：末行底部同样可拖拽调整尺寸） */
const rowHandlePositions = computed(() => rowOffsetNumbers.value.slice(1).map(offset => `${offset}px`));

/** 列分隔线位置：撑满时用百分比（与 fr 列宽一致），否则用设定像素 */
const colPositions = computed<string[]>(() => {
  const total = viewCols.value.reduce((sum, item) => sum + item, 0);
  if (!stretchColumns.value || total <= 0) return colOffsets.value.map(offset => `${offset}px`);
  return colOffsets.value.map(offset => `${(offset / total) * 100}%`);
});

// 含末尾边界：末列右侧同样可拖拽调整尺寸
const colHandlePositions = computed(() => colPositions.value.slice(1));

/** 选区某列区间在表格内的水平定位（撑满时换算为百分比） */
function columnSpan(start: number, end: number): { left: string; width: string } {
  const total = viewCols.value.reduce((sum, item) => sum + item, 0);
  const left = colOffsets.value[start] ?? 0;
  const width = (colOffsets.value[end] ?? 0) - left;
  if (stretchColumns.value && total > 0) {
    return { left: `${(left / total) * 100}%`, width: `${(width / total) * 100}%` };
  }
  return { left: `${left}px`, width: `${width}px` };
}

/** 每种锚点格的有效样式（整表默认 ⊕ 单元格覆盖） */
const viewStyles = computed(() => {
  const map = new Map<string, ExcelCellStyle>();
  for (const anchor of cellLayout.value.anchors) {
    map.set(anchor.key, resolveCellStyle(config.value.tableCellStyle, config.value.cellStyles, anchor.key));
  }
  return map;
});

/** 每种锚点格需要绘制的四边（左侧/上侧移交给左邻/上邻，避免接缝叠粗） */
const drawBorders = computed(() => {
  const fallback: ExcelBorderSide | null = config.value.showGrid
    ? { style: "solid", width: config.value.gridWidth, color: config.value.gridColor }
    : null;
  return resolveCellDrawBorders(viewGrid.value, config.value.tableCellStyle, config.value.cellStyles, fallback);
});

function sideToCss(side?: ExcelBorderSide): string | undefined {
  if (!side) return undefined;
  return `${side.width}px ${side.style} ${side.color}`;
}

/**
 * 单元格内边距：设计态把可点选间隙抬到不小于 6px（格内有组件时只有这圈能选中单元格），
 * 运行态严格按配置值渲染，两端口径不混用。
 */
const cellPaddingForView = computed(() =>
  isDesign.value ? raisePaddingMin(config.value.cellPadding, DESIGN_CELL_PADDING_MIN) : config.value.cellPadding
);

/** 单元格样式：合并跨度、内边距、四边边框、字体与背景 */
function cellStyle(anchor: ExcelCellAnchor) {
  const borders = drawBorders.value.get(anchor.key) || {};
  const style = viewStyles.value.get(anchor.key) || {};
  const font = style.font || {};
  return {
    gridRow: `${anchor.r + 1} / span ${anchor.rowSpan}`,
    gridColumn: `${anchor.c + 1} / span ${anchor.colSpan}`,
    padding: cellPaddingForView.value,
    borderTop: sideToCss(borders.top),
    borderRight: sideToCss(borders.right),
    borderBottom: sideToCss(borders.bottom),
    borderLeft: sideToCss(borders.left),
    background: style.background,
    fontSize: font.size ? `${font.size}px` : undefined,
    fontWeight: font.bold ? 600 : undefined,
    fontStyle: font.italic ? "italic" : undefined,
    textDecoration:
      [font.underline ? "underline" : "", font.strike ? "line-through" : ""].filter(Boolean).join(" ") || undefined,
    color: font.color
  };
}

/** 锚点格是否启用了行高适应内容（决定内容不内滚与设计态标记） */
function anchorFits(anchor: ExcelCellAnchor): boolean {
  return viewStyles.value.get(anchor.key)?.fitContent === true;
}

/** 读取单元格子组件（渲染期只读，不写 schema） */
function getCellChildren(r: number, c: number): ComponentSchema[] {
  const list = props.schema.slots?.[cellKey(r, c)];
  return Array.isArray(list) ? list : EMPTY_CHILDREN;
}

/** 写回单元格子组件（拖入/拖出/排序由 vuedraggable 触发） */
function setCellChildren(r: number, c: number, list: ComponentSchema[]): void {
  if (!props.schema.slots) props.schema.slots = {};
  props.schema.slots[cellKey(r, c)] = list;
}

/** 单元格拖入/排序：记录一次历史并选中新拖入的组件（拖出由目标容器记录历史） */
function onCellDragChange(evt: any): void {
  if (!designer) return;
  if (evt?.added?.element?.id) {
    designer.pushHistory("添加组件");
    designer.selectComponent(evt.added.element.id);
  } else if (evt?.moved) {
    designer.pushHistory("移动组件");
  }
}

function selectCellChild(id: string): void {
  designer?.selectComponent(id);
}

/** 删除单元格内的组件 */
function removeCellChild(r: number, c: number, id: string): void {
  const next = getCellChildren(r, c).filter(child => child.id !== id);
  setCellChildren(r, c, next);
  if (designer?.selectedComponentId === id) designer.selectComponent(props.schema.id);
  designer?.pushHistory("删除组件");
}

/** 提交表格结构：一次拖拽/合并只记录一条历史 */
function commitGrid(next: ExcelGridConfig, description: string): void {
  if (!props.schema.props) props.schema.props = {};
  props.schema.props.grid = next;
  designer?.pushHistory(description);
}

// ============================================================
// 行高/列宽拖拽（设计态）
// ============================================================
function clampSize(value: number): number {
  return Math.round(Math.min(EXCEL_MAX_SIZE, Math.max(EXCEL_MIN_SIZE, value)));
}

/** 开始拖动第 boundary 列与第 boundary+1 列之间的分隔线（调整左列宽度） */
function startColResize(boundary: number, event: MouseEvent): void {
  const index = boundary - 1;
  const startX = event.clientX;
  const startWidth = draftCols.value[index];
  // 撑满时列宽按比例缩放：把鼠标位移按拖拽起点的显示比例换算回设定宽度，保证跟手且不漂移
  const totalWidth = draftCols.value.reduce((sum, item) => sum + item, 0);
  const renderedWidth = gridRef.value?.getBoundingClientRect().width ?? 0;
  const perPx = stretchColumns.value && renderedWidth > 0 && totalWidth > 0 ? totalWidth / renderedWidth : 1;
  const previousCursor = document.body.style.cursor;
  document.body.style.cursor = "col-resize";

  let cleanup = () => {};
  const onMove = (ev: MouseEvent) => {
    const next = [...draftCols.value];
    next[index] = clampSize(startWidth + (ev.clientX - startX) * perPx);
    draftCols.value = next;
  };
  const onUp = () => {
    cleanup();
    document.body.style.cursor = previousCursor;
    if (draftCols.value[index] !== gridConfig.value.cols[index]) {
      commitGrid({ ...gridConfig.value, cols: [...draftCols.value] }, "调整列宽");
    }
  };
  cleanup = addDocumentDragListeners(onMove, onUp);
}

/** 开始拖动第 boundary 行与第 boundary+1 行之间的分隔线（调整上行高度） */
function startRowResize(boundary: number, event: MouseEvent): void {
  const index = boundary - 1;
  const startY = event.clientY;
  const startHeight = draftRows.value[index];
  const previousCursor = document.body.style.cursor;
  document.body.style.cursor = "row-resize";

  let cleanup = () => {};
  const onMove = (ev: MouseEvent) => {
    const next = [...draftRows.value];
    next[index] = clampSize(startHeight + (ev.clientY - startY));
    draftRows.value = next;
  };
  const onUp = () => {
    cleanup();
    document.body.style.cursor = previousCursor;
    if (draftRows.value[index] !== gridConfig.value.rows[index]) {
      commitGrid({ ...gridConfig.value, rows: [...draftRows.value] }, "调整行高");
    }
  };
  cleanup = addDocumentDragListeners(onMove, onUp);
}

// ============================================================
// 单元格选区与合并（设计态）
// ============================================================
const gridRef = ref<HTMLElement>();
const selection = ref<ExcelRect | null>(null);
/** Shift 扩选的基准格（最近一次点选的单元格） */
const baseCell = ref<{ r: number; c: number } | null>(null);

/** 读取网格的真实行高：自适应行可能被内容撑高，设计态定位以实测为准 */
function measureRowHeights(): void {
  const el = gridRef.value;
  if (!el || !isDesign.value) return;
  const sizes = parseMeasuredRowHeights(window.getComputedStyle(el).gridTemplateRows, viewRows.value.length);
  if (!sizes) return;
  measuredRowHeights.value = sizes;
}

let rowMeasureObserver: ResizeObserver | null = null;
onMounted(() => {
  measureRowHeights();
  if (!gridRef.value || typeof ResizeObserver === "undefined") return;
  rowMeasureObserver = new ResizeObserver(() => measureRowHeights());
  rowMeasureObserver.observe(gridRef.value);
});

/** 拖拽/框选期间的 document 监听清理函数集合 */
const documentCleanups = new Set<() => void>();

function addDocumentDragListeners(onMove: (ev: MouseEvent) => void, onUp: () => void): () => void {
  const cleanup = () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    documentCleanups.delete(cleanup);
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
  documentCleanups.add(cleanup);
  return cleanup;
}

// 尺寸变化只同步草稿；只有行列数或合并区变化才清空选区。
// 设计器写入任意属性都会替换 schema.props 对象，不能用引用变化判断结构变化。
watch(
  () => JSON.stringify([gridConfig.value.cols, gridConfig.value.rows]),
  () => {
    draftCols.value = [...gridConfig.value.cols];
    draftRows.value = [...gridConfig.value.rows];
  },
  { immediate: true }
);

/** 结构指纹：行列数量与合并区 */
const gridStructureKey = computed(() =>
  JSON.stringify({
    rows: gridConfig.value.rows.length,
    cols: gridConfig.value.cols.length,
    merges: gridConfig.value.merges
  })
);

watch(gridStructureKey, (next, previous) => {
  if (previous !== undefined && previous !== next) {
    selection.value = null;
    baseCell.value = null;
  }
});

/** 节点是否为当前表格单元格内的子组件 */
function isCellChildOf(id: string): boolean {
  return cellLayout.value.anchors.some(anchor => getCellChildren(anchor.r, anchor.c).some(child => child.id === id));
}

// 表格失去选中链路（选中其它组件或取消选中）时，清空单元格选区与合并工具条，避免焦点残留
watch(
  () => designer?.selectedComponentId ?? null,
  id => {
    if (id && (id === props.schema.id || isCellChildOf(id))) return;
    selection.value = null;
    baseCell.value = null;
  }
);

// 选区同步到共享状态，供属性面板的单元格样式编辑器读取作用范围
watch(selection, next => {
  if (!isDesign.value) return;
  setExcelSheetSelection(props.schema.id, next);
});

/** 读取单元格元素对应的行列区间（合并区取整块范围） */
function readCellRange(el: HTMLElement) {
  const r = Number(el.dataset.r) || 0;
  const c = Number(el.dataset.c) || 0;
  const rowSpan = Number(el.dataset.rs) || 1;
  const colSpan = Number(el.dataset.cs) || 1;
  return { r, c, r1: r + rowSpan - 1, c1: c + colSpan - 1 };
}

/** 当前选区是否恰好是一整块合并区 */
const activeMerge = computed(() => {
  const rect = selection.value;
  if (!rect) return null;
  return (
    gridConfig.value.merges.find(
      merge =>
        merge.r === rect.r0 &&
        merge.c === rect.c0 &&
        merge.r + merge.rowSpan - 1 === rect.r1 &&
        merge.c + merge.colSpan - 1 === rect.c1
    ) || null
  );
});

const mergeBarState = computed(() => {
  const rect = selection.value;
  if (!rect) return null;
  if (activeMerge.value) return { action: "unmerge" as const, label: "拆分", disabled: false, title: "取消合并" };
  const multi = rect.r0 !== rect.r1 || rect.c0 !== rect.c1;
  if (!multi) return null;
  const valid = isRectMergeValid(gridConfig.value, rect).ok;
  return {
    action: "merge" as const,
    label: "合并",
    disabled: !valid,
    title: valid ? "合并选中的单元格" : "选区与已有合并区域部分重叠，无法合并"
  };
});

/** 选区矩形覆盖层 */
const selectionBoxStyle = computed(() => {
  const rect = selection.value;
  if (!rect) return null;
  const horizontal = columnSpan(rect.c0, rect.c1 + 1);
  const top = rowOffsetNumbers.value[rect.r0] ?? 0;
  return {
    ...horizontal,
    top: `${top}px`,
    height: `${(rowOffsetNumbers.value[rect.r1 + 1] ?? top) - top}px`
  };
});

/** 合并工具条定位在选区右下角内侧，避免超出表格可视区 */
const mergeBarStyle = computed(() => {
  const rect = selection.value;
  if (!rect) return null;
  return {
    left: `calc(${colPositions.value[rect.c1 + 1] ?? "0px"} - 6px)`,
    top: `${(rowOffsetNumbers.value[rect.r1 + 1] ?? 0) - 6}px`,
    transform: "translate(-100%, -100%)"
  };
});

function onGridMouseDown(event: MouseEvent): void {
  if (!isDesign.value || isLocked.value || event.button !== 0) return;
  const target = event.target as HTMLElement | null;
  if (!target) return;
  if (
    target.closest(".excel-cell__child") ||
    target.closest(".excel-sheet__merge-bar") ||
    target.closest(".excel-sheet__col-handle") ||
    target.closest(".excel-sheet__row-handle")
  ) {
    return;
  }
  const cellEl = target.closest("[data-excel-cell]") as HTMLElement | null;
  if (!cellEl) {
    selection.value = null;
    baseCell.value = null;
    return;
  }
  const range = readCellRange(cellEl);

  // Shift + 点击：从基准格扩展到当前格
  const base = baseCell.value;
  if (event.shiftKey && base) {
    selection.value = normalizeRect({
      r0: base.r,
      c0: base.c,
      r1: range.r1,
      c1: range.c1
    });
    event.preventDefault();
    return;
  }

  baseCell.value = { r: range.r, c: range.c };
  selection.value = { r0: range.r, c0: range.c, r1: range.r1, c1: range.c1 };
  event.preventDefault();

  const start = { r: range.r, c: range.c };
  const startX = event.clientX;
  const startY = event.clientY;
  let moved = false;

  let cleanup = () => {};
  const onMove = (ev: MouseEvent) => {
    if (!moved && Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 4) return;
    moved = true;
    const hover = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
    const hoverCell = hover?.closest("[data-excel-cell]") as HTMLElement | null;
    if (!hoverCell) return;
    const hoverRange = readCellRange(hoverCell);
    selection.value = normalizeRect({ r0: start.r, c0: start.c, r1: hoverRange.r1, c1: hoverRange.c1 });
  };
  const onUp = () => {
    cleanup();
  };
  cleanup = addDocumentDragListeners(onMove, onUp);
}

/** 合并选区：把区域内其他格的内容按行优先迁移到左上锚点格，再落盘结构 */
function onMergeCells(): void {
  const rect = selection.value;
  if (!rect) return;
  if (!isRectMergeValid(gridConfig.value, rect).ok) return;
  const targetKey = cellKey(rect.r0, rect.c0);
  if (!props.schema.slots) props.schema.slots = {};
  const slots = props.schema.slots;
  const moved: ComponentSchema[] = [];
  for (const key of collectMergeSourceKeys(rect)) {
    const list = slots[key];
    if (Array.isArray(list) && list.length) {
      moved.push(...list);
      delete slots[key];
    }
  }
  if (moved.length) slots[targetKey] = [...(slots[targetKey] || []), ...moved];

  // 样式随合并迁移：被吸收锚点格的样式并入新锚点格（左上格优先），其余键删除
  const prevStyles = config.value.cellStyles;
  const nextStyles: ExcelCellStyleMap = { ...prevStyles };
  let absorbedStyle: ExcelCellStyle | undefined;
  let stylesChanged = false;
  for (const key of collectMergeSourceKeys(rect)) {
    const sourceStyle = nextStyles[key];
    if (!sourceStyle) continue;
    absorbedStyle = mergeExcelCellStyle(absorbedStyle, sourceStyle);
    delete nextStyles[key];
    stylesChanged = true;
  }
  if (stylesChanged) {
    const targetStyle = mergeExcelCellStyle(absorbedStyle, prevStyles[targetKey]);
    if (
      targetStyle.background ||
      targetStyle.border ||
      targetStyle.fitContent ||
      (targetStyle.font && Object.keys(targetStyle.font).length)
    ) {
      nextStyles[targetKey] = targetStyle;
    } else {
      delete nextStyles[targetKey];
    }
    if (!props.schema.props) props.schema.props = {};
    props.schema.props.cellStyles = nextStyles;
  }
  commitGrid(mergeCells(gridConfig.value, rect), "合并单元格");
}

/** 拆分当前选中的合并区（内容保留在锚点格） */
function onUnmergeCells(): void {
  const merge = activeMerge.value;
  if (!merge) return;
  commitGrid(unmergeCells(gridConfig.value, merge.r, merge.c), "拆分单元格");
}

/** 拖拽/框选期间被卸载时清理 document 监听、光标与共享选区 */
onBeforeUnmount(() => {
  documentCleanups.forEach(cleanup => cleanup());
  rowMeasureObserver?.disconnect();
  rowMeasureObserver = null;
  document.body.style.cursor = "";
  clearExcelSheetSelection(props.schema.id);
});
</script>

<style scoped>
.excel-sheet {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.excel-sheet__scroll {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
}

.excel-sheet__grid {
  position: relative;
  display: grid;
  box-sizing: border-box;
}

.excel-sheet__cell {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* 行高适应内容：放开内部滚动容器，内容直接撑开单元格 */
.excel-sheet__cell.is-fit {
  .excel-sheet__cell-drop,
  .excel-sheet__cell-body {
    flex: none;
    min-height: 0;
    overflow: visible;
  }

  /* 空单元格的拖入提示不能随自适应压缩为 0 高 */
  .excel-sheet__cell-hint {
    min-height: 24px;
  }
}

/* 设计态标记：左上角 6px 小三角，表示该格启用了行高适应内容 */
.excel-sheet__fit-mark {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  border-top: 6px solid var(--el-color-primary);
  border-right: 6px solid transparent;
  pointer-events: none;
  z-index: 2;
}


.excel-sheet__cell-drop {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.excel-sheet__cell-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.excel-sheet__cell-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-height: 0;
  color: #c0c4cc;
  font-size: 12px;
  border: 1px dashed #dcdfe6;
  border-radius: 2px;
  user-select: none;
}

.excel-cell__child {
  position: relative;
  flex: none;
}

.excel-cell__child-content {
  display: block;
  border: 1px solid transparent;
  border-radius: 3px;
}

.excel-cell__child-content.is-selected {
  border-color: var(--el-color-primary, #409eff);
}

/* 删除按钮收在内容区右上角内侧，避免被单元格的 overflow 裁剪 */
.excel-cell__child-toolbar {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 2;
  line-height: 1;
}

.excel-cell__child-remove {
  width: 14px;
  height: 14px;
  padding: 0;
  border: 1px solid #f56c6c;
  border-radius: 50%;
  background: #fff;
  color: #f56c6c;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}

.excel-cell__child-remove:hover {
  background: #f56c6c;
  color: #fff;
}

.excel-sheet__col-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 6px;
  transform: translateX(-3px);
  cursor: col-resize;
  z-index: 3;
}

.excel-sheet__row-handle {
  position: absolute;
  left: 0;
  right: 0;
  height: 6px;
  transform: translateY(-3px);
  cursor: row-resize;
  z-index: 3;
}

/* 末尾边界手柄整体收在表格内侧，避免超出网格边界被滚动容器裁剪 */
.excel-sheet__col-handle.is-last {
  transform: translateX(-100%);
}

.excel-sheet__row-handle.is-last {
  transform: translateY(-100%);
}

.excel-sheet__col-handle::after,
.excel-sheet__row-handle::after {
  content: "";
  position: absolute;
  background: var(--el-color-primary, #409eff);
  opacity: 0;
  transition: opacity 0.15s;
}

.excel-sheet__col-handle::after {
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
}

.excel-sheet__row-handle::after {
  left: 0;
  right: 0;
  top: 2px;
  height: 2px;
}

.excel-sheet__col-handle:hover::after,
.excel-sheet__row-handle:hover::after {
  opacity: 0.7;
}

.excel-sheet__selection {
  position: absolute;
  z-index: 2;
  pointer-events: none;
  border: 1px dashed var(--el-color-primary, #409eff);
  background: rgba(64, 158, 255, 0.08);
  box-sizing: border-box;
}

.excel-sheet__merge-bar {
  position: absolute;
  z-index: 4;
  display: flex;
  gap: 2px;
  padding: 2px;
  background: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.excel-sheet__merge-btn {
  padding: 0 8px;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: var(--el-color-primary, #409eff);
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
  white-space: nowrap;
}

.excel-sheet__merge-btn:hover:not(:disabled) {
  background: rgba(64, 158, 255, 0.1);
}

.excel-sheet__merge-btn:disabled {
  color: #c0c4cc;
  cursor: not-allowed;
}
</style>