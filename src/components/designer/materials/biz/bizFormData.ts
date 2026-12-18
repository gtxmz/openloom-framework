/**
 * 业务表单数据工具
 * BizDataFormDialog（弹窗表单）与 bizFormPage（无 layout 流程表单页）共用的
 * 字段筛选、默认值与数据归一化逻辑
 */
import { isDateType, isNumericType, normalizeForCompare, normalizedKey } from "@/components/ConditionGroupEditor/normalize";
import { isFieldOwnedContainer } from "@/components/designer/constants/container";
import { collectChildArrays } from "@/components/designer/utils/componentSlots";
import type { ComponentSchema, PageSchema } from "@/components/designer/types";

/** 自动表单字段：排除内置字段与对象/子表字段 */
export function autoFormFields(fields: BizDataModelField[]): BizDataModelField[] {
  return fields.filter(f => !f.builtIn && f.type !== "OBJECT");
}

/**
 * 详情视图复用为新增表单的判定：列表未配工作流且后端未返回节点视图。
 *
 * @param p workflowId=列表组件配置的工作流；source=getStartForm 返回的来源；detailViewCode=列表组件配置的详情视图编码
 * @returns true 表示新增表单应使用详情视图渲染
 */
export function shouldUseCreateDetailView(p: { workflowId: string; source?: string; detailViewCode: string }): boolean {
  return !!p.detailViewCode && !p.workflowId && p.source !== "view";
}

/**
 * 新增态可编辑归一：详情视图按查看场景设计时可能带 disabled/readonly，新增复用需放开可编辑字段。
 * 仅放开非内置模型字段与明细容器；隐藏、必填与内置字段（创建人/时间等）保持视图设计。
 *
 * @param schema       详情视图 schema（原地修改）
 * @param fields       主表模型字段（getStartForm 返回）
 * @param subModelKeys 子表模型 key 列表（getStartForm 返回）
 */
export function enableDetailViewForCreate(schema: PageSchema, fields: BizDataModelField[], subModelKeys: string[]): void {
  const editableFields = new Set(fields.filter(f => !f.builtIn).map(f => f.fieldKey));
  const subKeys = new Set(subModelKeys);
  const walk = (components: ComponentSchema[]) => {
    for (const c of components) {
      const field = c.field;
      if (field && isFieldOwnedContainer(c)) {
        //明细容器 isDisabled 同时取 disabled/readonly，新增态整体放开
        if (subKeys.has(field)) c.props = { ...(c.props ?? {}), disabled: false, readonly: false };
      } else if (field && c.input && editableFields.has(field)) {
        c.props = { ...(c.props ?? {}), disabled: false, readonly: false };
      }
      // 通用具名插槽（在线组件等）内的字段同为新增表单字段
      for (const { children } of collectChildArrays(c)) walk(children);
    }
  };
  walk(schema.components ?? []);
}

/** 按字段类型取自动表单默认值 */
export function defaultForField(f: BizDataModelField): any {
  switch (f.type) {
    case "INTEGER":
    case "DECIMAL":
    //日期型空值必须是 null：空串交给 JDBC 会被数据库判为非法日期
    case "DATE":
    case "DATETIME":
    case "TIME":
      return null;
    case "BOOLEAN":
      return false;
    //数组类型为多值组件绑定，空串会触发组件值类型告警，默认给空数组（与空串同为「未填」语义）
    case "ARRAY_MAX":
    case "ARRAY_1000":
      return [];
    default:
      return "";
  }
}

/**
 * 布尔值归一：PC 开关默认发射字符串 "true"/"false"，也兼容 1/0、yes/no、y/n 与数字串。
 * 空值与未识别形态一律 false（开关只有两态，未勾选即关闭）。
 */
export function toBooleanValue(value: any): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (["true", "1", "yes", "y"].includes(text)) return true;
    if (["", "false", "0", "no", "n"].includes(text)) return false;
    const numeric = Number(text);
    return !Number.isNaN(numeric) && numeric !== 0;
  }
  return false;
}

/** 数值类型空串剔除、布尔值归一化，避免落库类型不匹配 */
export function normalizeBizData(data: Record<string, any>, fields: BizDataModelField[]): Record<string, any> {
  const typeByKey = new Map(fields.map(f => [f.fieldKey, f.type]));
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    const type = typeByKey.get(key);
    if (type === "BOOLEAN") {
      result[key] = toBooleanValue(value);
      continue;
    }
    if ((isNumericType(type) || isDateType(type)) && (value === "" || value === undefined)) {
      continue;
    }
    result[key] = value;
  }
  return result;
}

/** 仅提交主模型白名单字段与子表明细（视图 schema 可能含辅助绑定字段，后端 save 拒绝未知字段） */
export function pickMainModelData(
  data: Record<string, any>,
  fields: BizDataModelField[],
  subKeys: string[] = []
): Record<string, any> {
  const allowed = new Set([...fields.map(f => f.fieldKey), ...subKeys]);
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (allowed.has(key)) {
      result[key] = value;
    } else if (value !== "" && value !== null && value !== undefined) {
      console.warn(`[BizForm]忽略非主模型字段: ${key}`);
    }
  }
  return result;
}

/* ==================== 脏值判定（乐观锁载荷策略） ==================== */

/**
 * 服务端管理的内置列：子表明细指纹比较时剔除。
 * 行 id 已随 upsert 稳定下来，但显示顺序列与审计列仍由服务端改写，留着会让子表永远判脏。
 */
const SERVER_COLUMNS = new Set([
  "id", "master_id", "compId", "version", "deleted", "sort_no",
  "create_time", "create_by", "create_ip", "update_time", "update_by", "update_ip",
]);

/**
 * 子表明细整表指纹：剔除服务端内置列、按列名排序后拼接，行序变化也算变化。
 *
 * @param rows 明细数组
 * @returns 指纹串；非数组返回 null（与空数组的 "" 区分开，拿不准就判脏）
 */
function subRowsFingerprint(rows: unknown): string | null {
  if (!Array.isArray(rows)) return null;
  return rows
    .map(row => {
      if (row === null || typeof row !== "object") return String(row);
      return Object.entries(row as Record<string, any>)
        .filter(([k]) => !SERVER_COLUMNS.has(k))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => `${k}=${normalizedKey(undefined, v) ?? ""}`)
        .join("&");
    })
    .join("|");
}

/** 是否参与不了字符串比较的嵌套结构（数组已由 joinKey 处理，Date 已由 valueKey 格式化） */
function isNested(value: unknown): boolean {
  return typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);
}

/** 结构比较用的文本：非嵌套值原样字符串化，嵌套值 JSON 序列化（键顺序按插入序，顺序变化会判脏，属保守方向） */
function structureText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return isNested(value) ? JSON.stringify(value) : String(value);
}

/**
 * 字段值相对基线是否变化。
 *
 * 主路径是 normalizeForCompare（与后端 FieldPermService 的「值未变」兜底同一口径）。
 * 两侧都归一为空时再分两种情况：空白串/null/空数组本就等价，判未变；嵌套结构归一为空是因为
 * 它压根不参与字符串比较（OBJECT 字段的表单值是 {id,label} 对象），必须退回结构比较，
 * 否则用户改了关联对象也永远提交不上去。
 *
 * @param type   字段类型
 * @param before 基线值
 * @param after  当前值
 * @returns true 表示已变化
 */
function isChanged(type: string | undefined, before: unknown, after: unknown): boolean {
  const a = normalizeForCompare(type, before);
  const b = normalizeForCompare(type, after);
  if (a !== null || b !== null) return a !== b;
  if (!isNested(before) && !isNested(after)) return false;
  return structureText(before) !== structureText(after);
}

/**
 * 只挑出相对基线真正变化的字段（乐观锁的载荷策略：脏字段提交 + 版本 CAS）。
 *
 * 全量提交的问题是「基于旧快照覆盖写」：实例级锁只消灭了同时写，消灭不了 A 改完、
 * B 拿旧表单整单提交把 A 的改动冲掉。只提交脏字段后，载荷的 key 集合就是用户的修改意图，
 * 后端字段权限越权校验也退化成 key 集合判断。
 *
 * 变化判定复用 `normalize.ts` —— 它是后端 BizValueKeys 的 TS 孪生实现，
 * 后端 FieldPermService 的「只读字段值未变则不算越权」兜底走的正是同一套归一化；
 * 两端语义一漂移，就会出现前端判脏、后端判越权，把合法提交拒掉。
 *
 * @param current  当前表单值（视图 getData() 或自动表单的原始值，未经 normalizeBizData）
 * @param baseline 加载表单时的数据行基线
 * @param fields   主表模型字段
 * @param options  subKeys=子表模型 code 列表；editable=可编辑判定（只读字段不进载荷）；
 *                 subRowFilter=子表整表载荷裁剪（字段权限：剔除隐藏/只读列）
 * @returns 仅含变化字段的提交载荷
 */
export function pickDirtyData(
  current: Record<string, any>,
  baseline: Record<string, any>,
  fields: BizDataModelField[],
  options: {
    subKeys?: string[];
    editable?: (key: string) => boolean;
    subRowFilter?: (key: string, rows: any[]) => any[];
  } = {}
): Record<string, any> {
  const typeByKey = new Map(fields.map(f => [f.fieldKey, f.type]));
  const subKeys = new Set(options.subKeys ?? []);
  const allowed = new Set([...typeByKey.keys(), ...subKeys]);
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(current)) {
    //只读字段不进载荷：既省流量，也避免后端把它算成越权（后端另有「值未变」兜底，但不能依赖）
    if (!allowed.has(key) || (options.editable && !options.editable(key))) continue;
    if (subKeys.has(key)) {
      //整表粒度：未变就不提交，否则后端整表删插一遍，明细ID 全变还会污染变更审计。
      //权限裁剪同时作用于当前值与基线值：只读/隐藏列在两端都被剔除，避免「列被裁掉」被误判成明细变化
      const filteredCurrent = Array.isArray(value) && options.subRowFilter ? options.subRowFilter(key, value) : value;
      const baselineRows = baseline[key];
      const filteredBaseline =
        Array.isArray(baselineRows) && options.subRowFilter ? options.subRowFilter(key, baselineRows) : baselineRows;
      if (subRowsFingerprint(filteredCurrent) !== subRowsFingerprint(filteredBaseline)) result[key] = filteredCurrent;
      continue;
    }
    const type = typeByKey.get(key);
    if (!isChanged(type, baseline[key], value)) continue;
    if (type === "BOOLEAN") {
      result[key] = toBooleanValue(value);
    } else if ((isNumericType(type) || isDateType(type)) && (value === "" || value === undefined)) {
      //数值/日期型清空必须显式传 null：丢键=该列不进 SET=旧值残留（normalizeBizData 是直接丢键的）
      result[key] = null;
    } else {
      result[key] = value;
    }
  }
  return result;
}
