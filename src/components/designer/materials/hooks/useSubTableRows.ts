/**
 * 明细行公共逻辑（PC 动态行、移动卡片列表、移动动态行共用）。
 *
 * 三处消费方的模板与交互形态不同，但「行/列权限、行增删复制、单元格 schema 覆盖、
 * 行事件（add/remove/change）与 v-model 同步、必填校验」的口径必须完全一致，统一收在这里，
 * 避免同一套权限逻辑出现三份实现而彼此漂移。
 */
import { computed, nextTick, reactive, ref, toRaw, watch } from "vue";
import type { ComponentSchema } from "../../types";
import { PERM_HIDDEN, isWritable } from "@/components/ConditionGroupEditor/evaluate";

/** 列权限项（表单页写入 props.__columnPerms 的运行时结构） */
export interface ColumnPermEntry {
  perm?: string | null;
  required?: boolean;
}

/** 行权限（表单页写入 props.__rowPerm 的运行时结构；未下发表示不限制） */
export interface RowPermEntry {
  create: boolean;
  update: boolean;
  delete: boolean;
}

/** 单元格级别的脚本覆盖（setCellDisabled / setCellReadonly） */
export interface CellOverride {
  disabled?: boolean;
  readonly?: boolean;
}

/**
 * 行/列权限派生。
 *
 * 无权限数据（设计态、预览、未启用字段权限）时按原有行为全放开。
 *
 * @param schema 明细容器 schema（读取运行时 props.__rowPerm / props.__columnPerms）
 */
export function useRowColumnPerms(schema: () => ComponentSchema) {
  /** 列权限表（key=列 fieldKey；未配置的列视为可写） */
  const columnPerms = computed<Record<string, ColumnPermEntry>>(() => {
    const raw = schema().props?.__columnPerms;
    return raw && typeof raw === "object" ? raw : {};
  });

  /** 行权限：未下发返回 null，表示不限制 */
  const rowPerm = computed<RowPermEntry | null>(() => {
    const raw = schema().props?.__rowPerm;
    if (!raw || typeof raw !== "object") return null;
    return {
      create: raw.create !== false,
      update: raw.update !== false,
      delete: raw.delete !== false
    };
  });

  /** 是否可新增/复制行 */
  const canCreateRow = computed(() => rowPerm.value?.create !== false);
  /** 是否可删除行 */
  const canDeleteRow = computed(() => rowPerm.value?.delete !== false);

  /** 列是否可写（未配置或 EDITABLE/REQUIRED） */
  function isColumnWritable(field: string): boolean {
    const perm = columnPerms.value[field]?.perm;
    return perm === undefined || perm === null || isWritable(perm);
  }

  /** 列是否隐藏 */
  function isColumnHidden(field: string): boolean {
    return columnPerms.value[field]?.perm === PERM_HIDDEN;
  }

  /** 已保存行（后端按行 ID 对齐 upsert） */
  function isPersistedRow(row: any): boolean {
    return row?.id !== undefined && row?.id !== null && row?.id !== "";
  }

  /** 行级锁定：整表 update=false 时已保存行不可编辑，未保存新行仍可填写 */
  function isRowLocked(row: any): boolean {
    return rowPerm.value?.update === false && isPersistedRow(row);
  }

  return {
    columnPerms,
    rowPerm,
    canCreateRow,
    canDeleteRow,
    isColumnWritable,
    isColumnHidden,
    isPersistedRow,
    isRowLocked
  };
}

/**
 * 单元格 schema 合并：权限限制优先（脚本设置的 disabled=false 不能解锁），
 * 并区分两种不可写语义：
 * - `columnLocked`（列权限只读 / 明细容器只读）→ 只读打标（readonly=true、disabled=false），
 *   单元格填不了，必填标记同时失效；
 * - `rowLocked`（update=false 的已保存行）→ 保持禁用灰化（本次只读改造不覆盖行锁定）。
 *
 * 两者同时命中时以行锁定为准（灰化）；未锁定时脚本覆盖生效。
 *
 * @param child 列绑定的子组件 schema
 * @param options override=脚本覆盖；columnLocked=列/容器只读；rowLocked=已保存行锁定；label=覆盖显示标签
 */
export function buildCellSchema(
  child: ComponentSchema,
  options: { override?: CellOverride; columnLocked?: boolean; rowLocked?: boolean; label?: string }
): ComponentSchema {
  const schema: ComponentSchema =
    options.label === undefined ? { ...child } : { ...child, label: options.label };
  const { override, columnLocked, rowLocked } = options;
  if (!override && !columnLocked && !rowLocked) return schema;
  const props: Record<string, any> = { ...(schema.props || {}) };
  if (rowLocked) {
    props.disabled = true;
    props.readonly = true;
    props.required = false;
  } else if (columnLocked) {
    props.readonly = true;
    props.disabled = false;
    props.required = false;
  } else if (override) {
    if (override.disabled !== undefined) props.disabled = override.disabled;
    if (override.readonly !== undefined) props.readonly = override.readonly;
  }
  return { ...schema, props };
}

/**
 * 复制行的值裁剪：仅复制可写列，只读/隐藏列保留新行默认值；
 * 丢弃 id（复制出来的是新行，避免 update=false 时被当成已保存行锁定）。
 *
 * @param source 源行
 * @param emptyRow 新行默认值（列集合与默认值来源）
 * @param isWritable 列是否可写
 * @param declaredColumns 已声明的列（未声明的列原样复制，保持服务端回填字段）
 */
export function buildCopyRow(
  source: Record<string, any>,
  emptyRow: Record<string, any>,
  isWritable: (field: string) => boolean,
  declaredColumns: Record<string, unknown> = {}
): Record<string, any> {
  const raw = toRaw(source);
  const copy: Record<string, any> = { ...emptyRow };
  for (const key of Object.keys(copy)) {
    if (isWritable(key) && key in raw) copy[key] = raw[key];
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === "id" || key in copy || key in declaredColumns) continue;
    copy[key] = value;
  }
  return copy;
}

/**
 * 明细行必填校验：锁定行跳过；只校验列定义声明 required 的列（字段权限 REQUIRED 在列定义合并阶段
 * 已写成 required=true，无权限配置时不再推定全列必填）；空白串按空处理。
 *
 * @param params 行数据、参与校验的列、行锁定判定与自定义校验
 */
export function validateRows(params: {
  rows: any[];
  columns: ReadonlyArray<{ field: string; label: string; required?: boolean }>;
  isRowLocked: (row: any) => boolean;
  /** 行量词：行 / 张卡片 */
  rowNoun?: string;
  customValidate?: (rows: any[]) => string | void;
}): { valid: boolean; message: string } {
  const { rows, columns, isRowLocked } = params;
  const noun = params.rowNoun ?? "行";
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    // 锁定行无法填写，必填不生效（与后端同口径）
    if (isRowLocked(row)) continue;
    for (const col of columns) {
      if (col.required !== true) continue;
      if (isEmptyCellValue(row[col.field])) {
        return { valid: false, message: `第 ${i + 1} ${noun} "${col.label}" 不能为空` };
      }
    }
  }
  const customResult = params.customValidate?.(rows);
  if (customResult && customResult !== "") {
    return { valid: false, message: customResult };
  }
  return { valid: true, message: "" };
}

/** 单元格判空：空白串与空数组视为未填（0/false 合法，与整页必填口径一致） */
function isEmptyCellValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** 行列表选项 */
export interface UseRowListOptions {
  /** 外部 v-model 值 */
  modelValue: () => any;
  /** 行数据回写（update:modelValue） */
  emitUpdate: (rows: any[]) => void;
  /** 行事件处理器（add/remove/change） */
  eventHandlers?: () => Record<string, (...args: any[]) => void> | undefined;
  /** 新建空行（列集合与默认值由消费方决定） */
  createEmptyRow: () => Record<string, any>;
  /** 是否可新增/复制（行权限 create） */
  canCreate?: () => boolean;
  /** 是否可删除（行权限 delete） */
  canDelete?: () => boolean;
  /** 最大行数（0=不限） */
  maxRows?: () => number;
  /** 复制时可携带值的列（可写列） */
  copyableFields?: () => string[];
  /** 已声明的列（复制时未声明的列原样复制） */
  columnPerms?: () => Record<string, unknown>;
  /** rows 深度监听时机：PC 用 sync 保证事件联动；移动卡片用 post 配合高度测量 */
  rowsWatchFlush?: "sync" | "post";
  /** 行对象被整体重建后回调（移动卡片迁移折叠状态） */
  onRowsReplaced?: (next: any[], prev: any[]) => void;
  /** 行数据变化后的额外处理（移动卡片重新测量高度） */
  onRowsChanged?: () => void;
  /** 行事件异常提示（context=change 走全局错误处理，remove 走端内提示，由消费方决定） */
  onError?: (context: "change" | "remove", error: unknown) => void;
}

/** 事件对象中常见的内部属性，不应出现在行数据中 */
const EVENT_LIKE_KEYS = ["isTrusted", "_vts", "_vei", "_vbi"];

/**
 * 明细行列表：v-model 同步、行增删复制、单元格更新与行事件（add/remove/change）。
 *
 * @param options 行工厂、权限判定与事件回调
 */
export function useRowList(options: UseRowListOptions) {
  const rows = ref<any[]>([]);

  // 标记是否由内部 setValue 直接调用，避免 modelValue watch 覆盖
  let skipModelWatch = false;
  // 标记是否跳过 rows 深度监听（onCellUpdate 已主动调用 emitUpdate，无需重复同步）
  let skipRowsWatch = false;
  // 标记是否正在执行 change 事件（事件代码内对数据的操作不再触发 change，避免无限循环）
  let inChangeEvent = false;
  // 标记行内变化已由 emitChange 精确处理，rows 深度监听跳过本次（避免重复触发）
  let skipNextWatchChange = false;

  // 从 modelValue 初始化行数据（每行用 reactive 包装，使字段渲染器能正确追踪依赖）
  watch(
    options.modelValue,
    val => {
      if (skipModelWatch) return;
      if (Array.isArray(val)) {
        const prev = rows.value;
        // 外部回写（含自身 emit 的 echo）重建行时不反向 emit：
        // 否则会形成「emit → 父级回写 → 重建 → 深度监听再 emit」的死循环
        const prevSkipRowsWatch = skipRowsWatch;
        skipRowsWatch = true;
        rows.value = val.map(r => reactive({ ...r }));
        skipRowsWatch = prevSkipRowsWatch;
        options.onRowsReplaced?.(rows.value, prev);
      }
    },
    { immediate: true, flush: "post" }
  );

  // 深度监听行数据变化：行组件的事件处理器修改行中其他字段时，自动同步到 formData
  watch(
    () => rows.value,
    () => {
      if (skipRowsWatch) return;
      // 行内变化已由 emitChange 精确触发（row/field/rowIndex）
      if (skipNextWatchChange) {
        skipNextWatchChange = false;
        options.onRowsChanged?.();
        return;
      }
      // change 事件代码内对数据的操作不触发 change，避免无限循环
      if (inChangeEvent) return;
      emitUpdate();
      // 新增/删除/复制/排序/setValue/外部重建等整组变化：row/field/rowIndex 为空
      triggerChange();
      options.onRowsChanged?.();
    },
    { deep: true, flush: options.rowsWatchFlush ?? "sync" }
  );

  function emitUpdate() {
    skipRowsWatch = true;
    const data = rows.value.map(r => {
      const raw = toRaw(r);
      const clean: Record<string, any> = {};
      for (const key of Object.keys(raw)) {
        if (!EVENT_LIKE_KEYS.includes(key)) {
          clean[key] = raw[key];
        }
      }
      return clean;
    });
    options.emitUpdate(data);
    nextTick(() => {
      skipRowsWatch = false;
    });
  }

  /**
   * 触发数据变更事件（行内字段变化：精确参数）。
   * await 事件完整生命周期：事件代码内（含 await 之后）对数据的操作不触发 change，避免无限循环。
   */
  async function emitChange(row?: any, field?: string) {
    if (inChangeEvent) return;
    emitUpdate();
    // 使用 rowIndex 定位当前行，避免 rows 被 modelValue watch 重建后旧引用失效
    const rowIndex = row ? rows.value.indexOf(row) : -1;
    const currentRow = rowIndex >= 0 ? rows.value[rowIndex] : row;
    inChangeEvent = true;
    try {
      await options.eventHandlers?.()?.change?.(rows.value, currentRow, field, rowIndex);
    } catch (e: any) {
      options.onError?.("change", e);
    } finally {
      inChangeEvent = false;
    }
    // 事件处理器可能修改了行中其他字段（联动），需再次同步到 formData
    emitUpdate();
  }

  /** 触发数据变更事件（整组变化：新增/删除/复制/排序/setValue 等，row/field/rowIndex 为空） */
  async function triggerChange() {
    if (inChangeEvent) return;
    inChangeEvent = true;
    try {
      await options.eventHandlers?.()?.change?.(rows.value, null, null, null);
    } catch (e: any) {
      options.onError?.("change", e);
    } finally {
      inChangeEvent = false;
    }
    emitUpdate();
  }

  /** 单元格值更新回调 */
  function onCellUpdate(row: Record<string, any>, field: string, value: any) {
    // 先标记：本次变化由 emitChange 精确处理，rows 深度监听跳过
    skipNextWatchChange = true;
    row[field] = value;
    emitUpdate();
    emitChange(row, field);
    // 兜底清除标志：赋值前后值相同时深度监听不触发，避免标志残留
    nextTick(() => {
      skipNextWatchChange = false;
    });
  }

  /**
   * 新增行：rowIndex 未传加到末尾、<=0 加到开头、否则插入指定位置。
   *
   * @returns 是否新增成功
   */
  function addRow(rowData?: Record<string, any>, rowIndex?: number): boolean {
    if (options.canCreate && !options.canCreate()) return false;
    const limit = options.maxRows?.() ?? 0;
    if (limit > 0 && rows.value.length >= limit) return false;
    const newRow = reactive(rowData ? { ...options.createEmptyRow(), ...rowData } : options.createEmptyRow());
    if (rowIndex === null || rowIndex === undefined) {
      rows.value.push(newRow);
    } else {
      rows.value.splice(Math.max(0, Math.min(rowIndex, rows.value.length)), 0, newRow);
    }
    emitUpdate();
    options.eventHandlers?.()?.add?.(newRow);
    // add 事件可能修改行的默认值，再次同步到 formData
    emitUpdate();
    return true;
  }

  /**
   * 删除单行（触发 remove 事件，异常时中止删除）。
   *
   * @returns 是否删除成功
   */
  function deleteRow(row: any): boolean {
    if (options.canDelete && !options.canDelete()) return false;
    const idx = rows.value.indexOf(row);
    if (idx < 0) return false;
    if (options.eventHandlers?.()?.remove) {
      try {
        options.eventHandlers?.()?.remove?.(toRaw(row), idx);
      } catch (e) {
        options.onError?.("remove", e);
        return false;
      }
    }
    rows.value.splice(idx, 1);
    emitUpdate();
    return true;
  }

  /**
   * 批量删除（先全部触发 remove 事件，任一异常中止）。
   *
   * @returns 是否删除成功
   */
  function deleteRows(list: any[]): boolean {
    if (options.canDelete && !options.canDelete()) return false;
    const toRemove = [...list];
    if (!toRemove.length) return false;
    if (options.eventHandlers?.()?.remove) {
      for (const row of toRemove) {
        try {
          options.eventHandlers?.()?.remove?.(toRaw(row), rows.value.indexOf(row));
        } catch (e) {
          options.onError?.("remove", e);
          return false;
        }
      }
    }
    for (const row of toRemove) {
      const idx = rows.value.indexOf(row);
      if (idx > -1) rows.value.splice(idx, 1);
    }
    emitUpdate();
    return true;
  }

  /**
   * 复制单行（插到源行之后，丢弃 id）。
   *
   * @returns 是否复制成功
   */
  function copyRow(row: any): boolean {
    return copyRows([row]);
  }

  /**
   * 批量复制（插到最后一条选中行之后，丢弃 id）。
   *
   * @returns 是否复制成功
   */
  function copyRows(list: any[]): boolean {
    if (!list.length) return false;
    if (options.canCreate && !options.canCreate()) return false;
    const last = list[list.length - 1];
    const insertIndex = rows.value.indexOf(last) + 1;
    const copies = list.map(row => reactive(buildCopyRowFor(row)));
    rows.value.splice(insertIndex, 0, ...copies);
    emitUpdate();
    for (const copy of copies) {
      options.eventHandlers?.()?.add?.(copy);
    }
    // add 事件可能修改复制行的值，再次同步到 formData
    emitUpdate();
    return true;
  }

  /** 按复制口径构造新行（可写列取值，其余列保留默认值） */
  function buildCopyRowFor(source: Record<string, any>): Record<string, any> {
    const empty = options.createEmptyRow();
    const writable = new Set(options.copyableFields?.() ?? Object.keys(empty));
    return buildCopyRow(source, empty, key => writable.has(key), options.columnPerms?.() ?? {});
  }

  function getValue(): any[] {
    return rows.value.map(r => ({ ...toRaw(r) }));
  }

  function setValue(data: any[]) {
    if (!Array.isArray(data)) return;
    skipModelWatch = true;
    const prev = rows.value;
    rows.value = data.map(r => reactive({ ...r }));
    options.onRowsReplaced?.(rows.value, prev);
    emitUpdate();
    options.onRowsChanged?.();
    // 延迟恢复标记，避免同一轮响应中 watch 覆盖
    nextTick(() => {
      skipModelWatch = false;
    });
  }

  return {
    rows,
    emitUpdate,
    emitChange,
    triggerChange,
    onCellUpdate,
    addRow,
    deleteRow,
    deleteRows,
    copyRow,
    copyRows,
    getValue,
    setValue
  };
}
