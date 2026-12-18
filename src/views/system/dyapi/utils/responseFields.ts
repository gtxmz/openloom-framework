/**
 * 响应字段勾选工具（表绑定类接口：候选列与勾选名集合之间的挑选与归一化）。
 *
 * 口径：勾选清单裁剪返回列（LIST/DETAIL）与可写列（ADD/UPDATE），未勾选列仍可用于过滤/排序；
 * 表存在 id 列时清单强制包含 id（勾选不可取消）；空清单=不启用裁剪（全列），
 * UI 侧以「全选」呈现，故 pickFields 的 names 传 null 表示全选；
 * 新增/修改时系统维护列（后端 managed 标记：id/deleted/审计列；租户列按配置的 tenantColumn 判定）
 * 不可勾选并从清单剔除——id 除外（走「强制包含+禁取消」的独立口径）。
 */

/** 字段是否为 id 列（表存在 id 列时勾选不可取消、清单强制包含） */
export const isIdField = (field: DyApiField): boolean => field.name.toLowerCase() === "id";

/** 字段是否为系统自动维护列（后端 managed 标记：id/deleted/审计列；写入由系统控制，与勾选无关） */
export const isManagedField = (field: DyApiField): boolean => field.managed === true;

/**
 * 新增/修改时字段是否不可勾选（写入侧固定列）
 *
 * id 除外（id 走「强制包含+禁取消」的独立口径）；命中后端 managed 标记（deleted/审计列）
 * 或命中接口配置的租户列（忽略大小写）时为固定列。
 */
export const isFixedField = (field: DyApiField, tenantColumn?: string | null): boolean => {
  if (isIdField(field)) {
    return false;
  }
  if (isManagedField(field)) {
    return true;
  }
  return !!tenantColumn && field.name.toLowerCase() === tenantColumn.toLowerCase();
};

/** 剔除写入侧固定列（deleted/审计/租户；id 保留——新增/修改清单自动清洗用） */
export const dropFixedFields = (fields: DyApiField[], tenantColumn?: string | null): DyApiField[] =>
  fields.filter(field => !isFixedField(field, tenantColumn));

/**
 * 从候选列中挑选勾选字段
 *
 * names 为 null/undefined 时返回全部候选（首次选表、空清单按全列语义呈现）；
 * 非 null 时取交集（保持候选列序、忽略大小写），表存在 id 列时强制补入 id（按候选列序）。
 */
export const pickFields = (candidates: DyApiField[], names?: string[] | null): DyApiField[] => {
  if (names === null || names === undefined) {
    return candidates.slice();
  }
  const lower = new Set(names.map(name => name.toLowerCase()));
  const hasId = candidates.some(isIdField);
  return candidates.filter(field => (hasId && isIdField(field)) || lower.has(field.name.toLowerCase()));
};

/** 勾选名中已不在候选里的列名（剔除提示用；忽略大小写匹配，返回原勾选写法） */
export const staleFieldNames = (candidates: DyApiField[], names: string[]): string[] => {
  const lower = new Set(candidates.map(field => field.name.toLowerCase()));
  return names.filter(name => !lower.has(name.toLowerCase()));
};
