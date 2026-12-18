<template>
  <div class="excel-grid-editor">
    <!-- 行列数量 -->
    <div class="excel-grid-editor__counts">
      <label class="excel-grid-editor__count-label">行数</label>
      <el-input-number
        :model-value="rowCount"
        :min="1"
        :max="EXCEL_MAX_COUNT"
        :controls="false"
        size="small"
        class="excel-grid-editor__count-input"
        @update:model-value="v => onCountsChange(v, colCount)"
      />
      <label class="excel-grid-editor__count-label">列数</label>
      <el-input-number
        :model-value="colCount"
        :min="1"
        :max="EXCEL_MAX_COUNT"
        :controls="false"
        size="small"
        class="excel-grid-editor__count-input"
        @update:model-value="v => onCountsChange(rowCount, v)"
      />
    </div>

    <!-- 行高 -->
    <div class="excel-grid-editor__title">行高（px）</div>
    <div class="excel-grid-editor__sizes">
      <div v-for="(height, index) in grid.rows" :key="`row-${index}`" class="excel-grid-editor__size-row">
        <span class="excel-grid-editor__size-label">第 {{ index + 1 }} 行</span>
        <el-input-number
          :model-value="height"
          :min="EXCEL_MIN_SIZE"
          :max="EXCEL_MAX_SIZE"
          :controls="false"
          size="small"
          class="excel-grid-editor__size-input"
          @update:model-value="v => onRowSizeChange(index, v)"
        />
      </div>
    </div>

    <!-- 列宽 -->
    <div class="excel-grid-editor__title">列宽（px）</div>
    <div class="excel-grid-editor__sizes">
      <div v-for="(width, index) in grid.cols" :key="`col-${index}`" class="excel-grid-editor__size-row">
        <span class="excel-grid-editor__size-label">第 {{ index + 1 }} 列</span>
        <el-input-number
          :model-value="width"
          :min="EXCEL_MIN_SIZE"
          :max="EXCEL_MAX_SIZE"
          :controls="false"
          size="small"
          class="excel-grid-editor__size-input"
          @update:model-value="v => onColSizeChange(index, v)"
        />
      </div>
    </div>

    <!-- 合并区域 -->
    <div class="excel-grid-editor__title">合并区域</div>
    <div v-if="!grid.merges.length" class="excel-grid-editor__empty">
      在画布中框选相邻单元格，点击浮出工具条的「合并」
    </div>
    <div v-else class="excel-grid-editor__merges">
      <div v-for="merge in grid.merges" :key="`${merge.r}-${merge.c}`" class="excel-grid-editor__merge-row">
        <span class="excel-grid-editor__merge-label">{{ mergeLabel(merge) }}</span>
        <el-button link type="primary" size="small" @click="onUnmerge(merge.r, merge.c)">取消合并</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * excel-grid 属性控件：Excel 表格组件的行列数量、行高列宽与合并区管理
 * 结构写回走单次 emit("update:modelValue")；减少行列前校验被删格是否还有组件，避免静默丢内容
 */
import { computed, inject } from "vue";
import { ElMessage } from "element-plus";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import {
  EXCEL_MAX_COUNT,
  EXCEL_MIN_SIZE,
  EXCEL_MAX_SIZE,
  cellKey,
  normalizeExcelGrid,
  resizeExcelGrid,
  resolveExcelCells,
  unmergeCells,
  type ExcelCellStyleMap,
  type ExcelGridConfig,
  type ExcelMergeRange
} from "../../utils/excelGrid";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "ExcelGridEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

const designer = inject(DESIGNER_INJECTION_KEY, null);

/** 当前表格结构（缺失/非法时回退默认，保证面板始终可编辑） */
const grid = computed<ExcelGridConfig>(() => normalizeExcelGrid(props.modelValue));
const rowCount = computed(() => grid.value.rows.length);
const colCount = computed(() => grid.value.cols.length);

/** 选中组件各单元格的内容（判空用；无设计器上下文时视为空） */
function cellSlots(): Record<string, any[]> {
  return (designer?.selectedComponent?.slots ?? {}) as Record<string, any[]>;
}

function clampCount(value: number) {
  return Math.max(1, Math.min(EXCEL_MAX_COUNT, Math.floor(value) || 1));
}

function clampSize(value: number) {
  return Math.round(Math.min(EXCEL_MAX_SIZE, Math.max(EXCEL_MIN_SIZE, value)));
}

function emitGrid(next: ExcelGridConfig) {
  emit("update:modelValue", next);
}

/** 目标行列数下将被移除的全部格键（行尾整行 + 列尾剩余行） */
function removedCellKeys(nextRowCount: number, nextColCount: number): string[] {
  const keys: string[] = [];
  const current = grid.value;
  for (let r = nextRowCount; r < current.rows.length; r++) {
    for (let c = 0; c < current.cols.length; c++) keys.push(cellKey(r, c));
  }
  for (let c = nextColCount; c < current.cols.length; c++) {
    for (let r = 0; r < Math.min(nextRowCount, current.rows.length); r++) keys.push(cellKey(r, c));
  }
  return keys;
}

/** 把格键转成「第 N 行第 M 列」描述 */
function describeCellKeys(keys: string[]): string {
  const slots = cellSlots();
  const occupied = keys.filter(key => (slots[key]?.length ?? 0) > 0);
  const labels = occupied.slice(0, 3).map(key => {
    const match = /^cell-(\d+)-(\d+)$/.exec(key);
    return match ? `第 ${Number(match[1]) + 1} 行第 ${Number(match[2]) + 1} 列` : key;
  });
  return occupied.length > 3 ? `${labels.join("、")} 等 ${occupied.length} 个单元格` : labels.join("、");
}

function onCountsChange(nextRowCount: number | undefined, nextColCount: number | undefined) {
  if (nextRowCount == null || nextColCount == null) return;
  const rows = clampCount(nextRowCount);
  const cols = clampCount(nextColCount);
  if (rows === rowCount.value && cols === colCount.value) return;
  const busy = describeCellKeys(removedCellKeys(rows, cols));
  if (busy) {
    ElMessage.warning(`${busy}仍有组件，请先移出后再减少行列`);
    return;
  }
  const nextGrid = resizeExcelGrid(grid.value, rows, cols).grid;
  emitGrid(nextGrid);
  cleanStylesAfterResize(nextGrid);
}

/** 行列变化后删除已不再是锚点的单元格样式，避免残留按键累积 */
function cleanStylesAfterResize(nextGrid: ExcelGridConfig): void {
  const current = (props.allProps.cellStyles || {}) as ExcelCellStyleMap;
  const keys = Object.keys(current);
  if (!keys.length) return;
  const validKeys = new Set(resolveExcelCells(nextGrid).anchors.map(anchor => anchor.key));
  const next: ExcelCellStyleMap = {};
  let changed = false;
  for (const key of keys) {
    if (validKeys.has(key)) next[key] = current[key];
    else changed = true;
  }
  if (changed) props.onSiblingChange?.("cellStyles", next);
}

function onRowSizeChange(index: number, value: number | undefined) {
  if (value == null) return;
  const rows = [...grid.value.rows];
  rows[index] = clampSize(value);
  emitGrid(normalizeExcelGrid({ ...grid.value, rows }));
}

function onColSizeChange(index: number, value: number | undefined) {
  if (value == null) return;
  const cols = [...grid.value.cols];
  cols[index] = clampSize(value);
  emitGrid(normalizeExcelGrid({ ...grid.value, cols }));
}

function onUnmerge(r: number, c: number) {
  emitGrid(unmergeCells(grid.value, r, c));
}

function mergeLabel(merge: ExcelMergeRange): string {
  return `R${merge.r + 1}C${merge.c + 1} 起，跨 ${merge.rowSpan} 行 ${merge.colSpan} 列`;
}
</script>

<style scoped lang="scss">
.excel-grid-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;

  &__counts {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__count-label {
    font-size: 12px;
    color: var(--el-text-color-regular, #606266);
    flex-shrink: 0;
  }

  &__count-input {
    width: 68px;
  }

  &__title {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary, #909399);
    line-height: 18px;
  }

  &__sizes {
    max-height: 168px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-right: 2px;
  }

  &__size-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__size-label {
    font-size: 12px;
    color: var(--el-text-color-regular, #606266);
    width: 56px;
    flex-shrink: 0;
  }

  &__size-input {
    width: 84px;
  }

  &__empty {
    font-size: 12px;
    color: var(--el-text-color-secondary, #909399);
    line-height: 18px;
  }

  &__merges {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__merge-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  &__merge-label {
    font-size: 12px;
    color: var(--el-text-color-regular, #606266);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
