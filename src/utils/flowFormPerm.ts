/**
 * 流程表单字段权限的纯逻辑实现。
 *
 * PC 办理/详情页（bizFormPage.vue）与移动端办理/详情页共用同一套四档折算、schema 打标、
 * 提交裁剪与明细必填校验：与 UI 无关的判定全部收在这里，页面只负责取数与展示。
 *
 * 四档语义（与后端 FieldPermService 同口径）：
 * - REQUIRED：必填（隐含可写）
 * - EDITABLE：可编辑
 * - READONLY：只读（打标 readonly，不是禁用；渲染入口按控件能力折算原生只读或回退禁用）
 * - HIDDEN：隐藏（不渲染、不进提交载荷）
 */
import {
  PERM_HIDDEN,
  PERM_READONLY,
  PERM_REQUIRED,
  isWritable,
  resolveColumnPerm,
  resolveField,
  resolveRowPerm
} from "@/components/ConditionGroupEditor/evaluate";
import type { RowPermResult } from "@/components/ConditionGroupEditor/evaluate";
import type { FieldPermConfig, FieldPermValue, FieldTypes } from "@/components/ConditionGroupEditor/types";
import type { ComponentSchema } from "@/components/designer/types";
import { isFieldOwnedContainer } from "@/components/designer/constants/container";
import { collectChildArrays } from "@/components/designer/utils/componentSlots";

/** 页面模式：发起 / 任务办理 / 详情 / 流程编辑 / 模型缺失降级（实例入口的办理与详情由服务端判定） */
export type FlowPageMode = "create" | "task" | "detail" | "flowEdit" | "modelMissing";

/**
 * 字段权限求值上下文。
 *
 * perm 为 null 表示当前节点未启用字段权限（任务模式回落服务端可编辑白名单，其余模式放开）。
 */
export interface FieldPermContext {
  /** 页面模式 */
  mode: FlowPageMode;
  /** 当前生效的字段权限配置（任务取当前节点、发起/流程编辑取开始节点） */
  perm: FieldPermConfig | null;
  /** 当前登录用户命中的角色编码（角色条件的求值依据） */
  roleCodes: readonly string[];
  /** 条件求值上下文（主表字段实时值，已按提交载荷口径归一） */
  ctx: Record<string, unknown>;
  /** 字段类型表（条件值归一化按类型走数值/日期分支） */
  types: FieldTypes;
}

/** 列权限快照：perm 四档 + 是否必填（required 已按页面模式折算） */
export interface ColumnPermSnapshot {
  perm: FieldPermValue;
  required: boolean;
}

/** 子表权限快照：整表四档、行权限与列权限 */
export interface TablePermSnapshot {
  label: string;
  perm: FieldPermValue;
  rowPerm: RowPermResult;
  columns: Record<string, ColumnPermSnapshot>;
  columnLabels: Record<string, string>;
}

/** 页面字段权限快照：主表字段四档 + 子表结构（含行/列权限） */
export interface FieldPermSnapshot {
  fields: Record<string, FieldPermValue>;
  tables: Record<string, TablePermSnapshot>;
}

/** 提交判定所需的系统字段信息 */
export interface SubmitPermOptions {
  /** 单据号字段（后端仅系统生成，恒不进载荷） */
  billNoFields: ReadonlySet<string>;
  /** 流程标题虚拟内置字段（不落动态表列，仅发起/流程编辑可写） */
  flowTitleField?: string;
  /** 任务未启用权限时的服务端可编辑白名单 */
  editableFields?: ReadonlySet<string>;
  /**
   * 恒只读字段（如计算字段）：任何页面模式下都不可编辑、不进提交载荷，仅受 HIDDEN 影响隐藏。
   *
   * 计算字段由服务端在写库前重算并覆盖，页面值从不采信，放开编辑只会造成「填了也没用」。
   */
  lockedFields?: ReadonlySet<string>;
}

/** schema 打标选项 */
export interface ApplyFieldPermOptions extends SubmitPermOptions {
  /** 求值上下文：快照未覆盖的字段按实时求值回退（与 fieldDisabled 同口径） */
  permCtx: FieldPermContext;
}

/** 当前字段的实时四档（未启用权限返回 null，调用方按「未启用」处理） */
export function resolveFieldPermOf(ctx: FieldPermContext, fieldKey: string): FieldPermValue | null {
  if (!ctx.perm) return null;
  return resolveField(ctx.perm, fieldKey, ctx.ctx, ctx.types, ctx.roleCodes);
}

/** 字段是否可写（REQUIRED 与 EDITABLE 可写；null 视为不可写，调用方需先判是否启用权限） */
export function isFieldWritableByPerm(perm: FieldPermValue | null | undefined): boolean {
  return perm != null && isWritable(perm);
}

/**
 * 按节点权限折算必填标记：
 * 必填标识只由「视图/模型必填」与「节点显式 REQUIRED」决定，不随页面模式变化——
 * 任务（含草稿开始节点）与详情都必须显示设计期必填，否则保存草稿后必填标识与提交拦截会一起消失。
 * 校验时机由调用方控制（保存不校验，提交类动作校验）。
 *
 * @param enabled 当前节点是否启用字段权限
 * @param perm 该字段的四档结果
 * @param designRequired 设计期是否必填
 */
export function resolveRequiredByPerm(
  enabled: boolean,
  perm: FieldPermValue | null,
  designRequired: boolean
): boolean {
  if (!enabled || perm === null) return designRequired;
  return perm === PERM_REQUIRED || designRequired;
}

/**
 * 字段禁用判定（表单控件不可写）：
 * 详情全禁；任务/发起按节点字段权限归约（任务未启用回落服务端白名单，发起未启用全可编辑）。
 *
 * 名称沿用 disabled 是因为自动表单回退路径（bizFormPage.vue）仍以 disabled 表达不可写，
 * 但自 schema 打标起「只读」与「禁用」已分离：流程表单里的 READONLY 落 readonly，
 * 只有显式禁用（api.setDisabled、表单级 disabled）才落 disabled。
 *
 * @param ctx 求值上下文
 * @param fieldKey 字段 key
 * @param editableFields 任务模式未启用权限时的服务端可编辑白名单
 */
export function isFieldDisabledByPerm(
  ctx: FieldPermContext,
  fieldKey: string,
  editableFields?: ReadonlySet<string>
): boolean {
  if (ctx.mode === "detail") return true;
  if (!ctx.perm) return ctx.mode === "task" ? !(editableFields?.has(fieldKey) ?? false) : false;
  const perm = resolveFieldPermOf(ctx, fieldKey);
  return perm === PERM_HIDDEN || perm === PERM_READONLY;
}

/** 字段是否隐藏（仅启用权限的任务/发起模式生效；详情态保持可见只读） */
export function isFieldHiddenByPerm(ctx: FieldPermContext, fieldKey: string): boolean {
  if (!ctx.perm || ctx.mode === "detail") return false;
  return resolveFieldPermOf(ctx, fieldKey) === PERM_HIDDEN;
}

/**
 * 构建权限判定快照（主表字段四档 + 子表行/列权限）。
 *
 * 快照只承载「判定结果」，页面据此序列化成稳定性屏障：用户在条件字段里连续输入时，
 * 只要判定结果没变，整棵 schema 就不必反复深拷贝。
 *
 * @param ctx 求值上下文
 * @param fields 数据模型字段（主表）
 * @param components 页面 schema 根组件（子表容器与主表字段的登记依据）
 */
export function buildFieldPermSnapshot(
  ctx: FieldPermContext,
  fields: ReadonlyArray<{ fieldKey: string }>,
  components?: ComponentSchema[]
): FieldPermSnapshot | null {
  if (!ctx.perm) return null;
  const perm = ctx.perm;
  const fieldMap: Record<string, FieldPermValue> = {};
  for (const f of fields) {
    fieldMap[f.fieldKey] = resolveField(perm, f.fieldKey, ctx.ctx, ctx.types, ctx.roleCodes);
  }
  const tables: Record<string, TablePermSnapshot> = {};
  if (components?.length) {
    const walk = (list: ComponentSchema[]) => {
      for (const c of list) {
        if (isFieldOwnedContainer(c) && c.field) {
          const code = c.field;
          const tablePerm = resolveField(perm, code, ctx.ctx, ctx.types, ctx.roleCodes);
          const rowPerm: RowPermResult = isWritable(tablePerm)
            ? resolveRowPerm(perm, code, ctx.ctx, ctx.types, ctx.roleCodes)
            : { create: false, update: false, delete: false };
          const columns: Record<string, ColumnPermSnapshot> = {};
          const columnLabels: Record<string, string> = {};
          const colDefs = Array.isArray(c.props?.columns) ? c.props.columns : [];
          for (const def of colDefs) {
            if (!def?.field) continue;
            const colPerm = resolveColumnPerm(perm, code, def.field, ctx.ctx, ctx.types, ctx.roleCodes);
            columns[def.field] = { perm: colPerm, required: colPerm === PERM_REQUIRED };
            columnLabels[def.field] = def.label || def.field;
          }
          // 列定义缺失但列组件已绑定字段时兜底登记（避免权限配置了列却不在 columns 里漏判）
          for (const child of c.children ?? []) {
            if (child.field && !(child.field in columns) && !child.hidden) {
              const colPerm = resolveColumnPerm(perm, code, child.field, ctx.ctx, ctx.types, ctx.roleCodes);
              columns[child.field] = { perm: colPerm, required: colPerm === PERM_REQUIRED };
              columnLabels[child.field] = child.label ?? child.props?.label ?? child.field;
            }
          }
          tables[code] = {
            label: c.label ?? c.props?.label ?? code,
            perm: tablePerm,
            rowPerm,
            columns,
            columnLabels
          };
          // 容器 children 是列/字段定义，不作为主表字段参与判定
          continue;
        }
        if (c.input && c.field) {
          fieldMap[c.field] = resolveField(perm, c.field, ctx.ctx, ctx.types, ctx.roleCodes);
        }
        // 通用具名插槽（在线组件等）内的字段同样是页面字段，必须参与判定
        for (const { children } of collectChildArrays(c)) walk(children);
      }
    };
    walk(components);
  }
  return { fields: fieldMap, tables };
}

/**
 * 只读打标：`readonly=true` + `disabled=false`。
 *
 * 权限层不再把「只读」写成禁用——两者的界面语义不同（只读可读可选中、禁用是灰化不可用）。
 * 渲染入口（ComponentRenderer）按控件能力折算：原生支持 readonly 的控件直接透传，
 * 不支持的折回 disabled 并用 `openloom-perm-readonly` 皮肤还原只读外观。
 *
 * @param props 组件属性对象（会被就地修改）
 */
function markReadonly(props: Record<string, any>): void {
  props.readonly = true;
  props.disabled = false;
}

/**
 * 按权限快照给 schema 打标记（必须在深拷贝后的 schema 上调用）。
 *
 * 子表容器写运行时 props.__rowPerm / __columnPerms 供明细容器消费；列组件按列四档打标
 * （只读列落 readonly，隐藏列落 hidden，行级锁定仍由容器按已保存行/新行动态处理）。
 *
 * @param components schema 根组件
 * @param snapshot 权限快照（null 表示未启用字段权限）
 * @param options 页面模式、系统字段与实时求值上下文
 */
export function applyFieldPermToSchema(
  components: ComponentSchema[],
  snapshot: FieldPermSnapshot | null,
  options: ApplyFieldPermOptions
): void {
  const { permCtx, billNoFields, flowTitleField, lockedFields } = options;
  const enabled = !!permCtx.perm;
  const designRequiredOf = (perm: FieldPermValue, child: ComponentSchema) =>
    resolveRequiredByPerm(enabled, perm, child.props?.required === true);

  const applyColumnStates = (children: ComponentSchema[], table: TablePermSnapshot, inheritedColumn: string | null) => {
    for (const child of children) {
      const columnKey = child.field && table.columns[child.field] ? child.field : inheritedColumn;
      const column = columnKey ? table.columns[columnKey] : null;
      const perm = column ? column.perm : table.perm;
      child.props = child.props || {};
      child.hidden = perm === PERM_HIDDEN || child.hidden === true;
      if (isWritable(perm)) child.props.disabled = false;
      else markReadonly(child.props);
      child.props.required = designRequiredOf(perm, child);
      // 明细容器的子数组均继承当前列口径：children 是列定义，通用槽是行内内容
      for (const { children } of collectChildArrays(child)) applyColumnStates(children, table, columnKey);
    }
  };

  const applyTablePerm = (c: ComponentSchema, table: TablePermSnapshot) => {
    c.props = c.props || {};
    if (permCtx.mode === "detail") {
      markReadonly(c.props);
      return;
    }
    c.hidden = table.perm === PERM_HIDDEN || c.hidden === true;
    if (isWritable(table.perm)) c.props.disabled = false;
    else markReadonly(c.props);
    c.props.required = designRequiredOf(table.perm, c);
    c.props.__rowPerm = table.rowPerm;
    c.props.__columnPerms = table.columns;
    for (const { children } of collectChildArrays(c)) applyColumnStates(children, table, null);
  };

  const applySingleFieldPerm = (c: ComponentSchema, perm: FieldPermValue | null) => {
    c.props = c.props || {};
    const designRequired = c.props.required === true;
    // 系统字段既有覆盖：单据号恒禁；流程标题仅发起/流程编辑可写
    const systemDisabled =
      billNoFields.has(c.field!) ||
      (!!flowTitleField && c.field === flowTitleField && permCtx.mode !== "create" && permCtx.mode !== "flowEdit");
    // 恒只读字段（计算字段）：任何模式都不可写，但隐藏仍由字段权限决定
    const locked = lockedFields?.has(c.field!) === true;
    if (permCtx.mode === "detail") {
      markReadonly(c.props);
      c.props.required = designRequired;
      return;
    }
    if (perm === null) {
      const notWritable =
        locked || systemDisabled || isFieldDisabledByPerm(permCtx, c.field!, options.editableFields);
      if (notWritable) markReadonly(c.props);
      else c.props.disabled = false;
      c.props.required = resolveRequiredByPerm(enabled, null, designRequired);
      return;
    }
    c.hidden = perm === PERM_HIDDEN || c.hidden === true;
    if (locked || systemDisabled || perm === PERM_HIDDEN || perm === PERM_READONLY) markReadonly(c.props);
    else c.props.disabled = false;
    c.props.required = resolveRequiredByPerm(enabled, perm, designRequired);
  };

  const apply = (list: ComponentSchema[]) => {
    for (const c of list) {
      if (isFieldOwnedContainer(c) && c.field) {
        if (snapshot?.tables[c.field]) {
          applyTablePerm(c, snapshot.tables[c.field]);
          continue;
        }
        // 详情视图无字段权限快照（无工作流）时：明细容器整体只读，查看态不可增删行
        if (permCtx.mode === "detail") {
          c.props = c.props || {};
          markReadonly(c.props);
        }
      }
      if (c.input && c.field) {
        applySingleFieldPerm(c, snapshot?.fields[c.field] ?? null);
      }
      // 通用具名插槽（在线组件等）内的字段与 children 同等打标
      for (const { children } of collectChildArrays(c)) apply(children);
    }
  };

  apply(components);
}

/**
 * 提交载荷的字段可写判定（与 applyFieldPermToSchema 同口径）。
 *
 * 单据号仅系统生成；流程标题是虚拟字段不落动态表，任务模式下发它还会让「版本是否 +1」的
 * 前端推断失真（后端过滤后载荷为空就不推进版本）；其余字段走节点字段权限四档。
 *
 * @param ctx 求值上下文
 * @param fieldKey 列名或子表模型 code
 * @param options 系统字段信息
 * @returns true 表示本次提交允许携带该字段
 */
export function editableForSubmitByPerm(
  ctx: FieldPermContext,
  fieldKey: string,
  options: SubmitPermOptions
): boolean {
  if (options.billNoFields.has(fieldKey)) return false;
  // 恒只读字段（计算字段）不进载荷：后端写库前重算覆盖，页面值不作数
  if (options.lockedFields?.has(fieldKey)) return false;
  if (options.flowTitleField && fieldKey === options.flowTitleField) {
    return ctx.mode === "create" || ctx.mode === "flowEdit";
  }
  if (ctx.mode === "detail") return false;
  if (!ctx.perm) return ctx.mode === "task" ? (options.editableFields?.has(fieldKey) ?? false) : true;
  return isWritable(resolveField(ctx.perm, fieldKey, ctx.ctx, ctx.types, ctx.roleCodes));
}

/**
 * 子表整表提交裁剪（字段权限）：剔除隐藏/只读列，保留服务端列 id；
 * update=false 时已保存行只保留 id（后端按缺列=不动处理）。
 *
 * @param rows 当前明细行
 * @param table 子表权限快照
 * @param enabled 是否启用字段权限（未启用原样返回）
 */
export function filterSubRowsForSubmit(
  rows: any[],
  table: TablePermSnapshot | undefined,
  enabled: boolean
): any[] {
  if (!enabled || !table || !Array.isArray(rows)) return rows;
  if (!isWritable(table.perm)) return [];
  const writable = new Set(
    Object.entries(table.columns)
      .filter(([, col]) => isWritable(col.perm))
      .map(([key]) => key)
  );
  return rows.map(row => {
    if (!row || typeof row !== "object") return row;
    const persisted = row.id !== undefined && row.id !== null && row.id !== "";
    if (persisted && !table.rowPerm.update) return { id: row.id };
    const out: Record<string, any> = {};
    for (const [key, value] of Object.entries(row)) {
      // 已配置的列按列权限裁剪；未配置的列（服务端回填/内置列）保留
      if (key in table.columns && !writable.has(key)) continue;
      out[key] = value;
    }
    if (row.id !== undefined) out.id = row.id;
    return out;
  });
}

/** 明细字段必填判空：与后端一致，空白串/空数组/null 视为未填（false 与 0 合法） */
export function isEmptyFormValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 移动端不可编辑控件收集：移动端没有可编辑渲染器的必填输入控件会落到只读兜底展示，
 * 用户既填不了也通不过校验，提交前统一拦下并给出明确提示（PC 不调用）。
 *
 * @param components schema 根组件
 * @param isMobileEditable 组件类型在移动端是否有可编辑渲染器
 */
export function collectUnsupportedRequired(
  components: ComponentSchema[],
  isMobileEditable: (type: string) => boolean
): string[] {
  const result: string[] = [];
  const walk = (list: ComponentSchema[]) => {
    for (const c of list) {
      if (c.hidden) continue;
      if (c.input && c.field && c.props?.required && !isMobileEditable(c.type)) {
        result.push(c.label ?? c.props?.label ?? c.field);
      }
      // 明细容器的 children 是列定义，单元格必填由容器自身按行校验
      if (isFieldOwnedContainer(c)) continue;
      // 通用具名插槽（在线组件等）内的字段同样需要拦截
      for (const { children } of collectChildArrays(c)) walk(children);
    }
  };
  walk(components);
  return result;
}

/**
 * 明细表权限必填校验（el-form 无法覆盖单元格规则，统一在此拦截）：
 * 整表 REQUIRED=至少一条未删除行；列 REQUIRED 逐行判空；锁定行（update=false）跳过，避免填不了还拦提交。
 *
 * @param snapshot 权限快照（null 表示未启用）
 * @param data 表单当前值
 * @returns 错误提示；通过返回 null
 */
export function validateSubTableRequired(
  snapshot: FieldPermSnapshot | null,
  data: Record<string, any>
): string | null {
  if (!snapshot) return null;
  for (const [code, table] of Object.entries(snapshot.tables)) {
    if (table.perm === PERM_HIDDEN || table.perm === PERM_READONLY) continue;
    const rows: any[] = Array.isArray(data[code]) ? data[code] : [];
    if (table.perm === PERM_REQUIRED && rows.length === 0) {
      return `明细表[${table.label}]至少需要一行`;
    }
    const requiredColumns = Object.entries(table.columns)
      .filter(([, col]) => col.perm === PERM_REQUIRED)
      .map(([key]) => key);
    if (!requiredColumns.length) continue;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const persisted = row?.id !== undefined && row?.id !== null && row?.id !== "";
      // 锁定行无法填写，必填不生效（与后端同口径，避免死锁提交）
      if (persisted && !table.rowPerm.update) continue;
      for (const column of requiredColumns) {
        if (isEmptyFormValue(row?.[column])) {
          return `明细表[${table.label}]第${i + 1}行[${table.columnLabels[column] ?? column}]必填`;
        }
      }
    }
  }
  return null;
}
