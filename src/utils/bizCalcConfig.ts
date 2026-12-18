/**
 * 字段计算配置的展示常量与序列化工具（设计态字段对话框与表单页试算共用）。
 *
 * 后端 `calcConfig` 列是 JSON 文本：读取返回原始字符串、保存同样要求字符串，
 * 因此页面内部统一用对象编辑，进出各做一次解析/序列化（见 {@link parseCalcConfig} / {@link serializeCalcConfig}）。
 */

/** 计算方式选项（与后端 BizCalcService 的 CALC_* 常量同口径） */
export const CALC_TYPE_META: { value: BizCalcType; label: string; tip: string }[] = [
  {
    value: "FORMULA",
    label: "公式",
    tip: "按其他字段的值做四则运算与条件判断（如 金额=数量×单价）；变量写字段键，另可用 $user / $userName / $now"
  },
  { value: "LOOKUP", label: "关联取值", tip: "用本行某字段去关联另一个数据模型，取回它的某个字段值（批量按 in 查询）" },
  { value: "EXTERNAL", label: "外部取值", tip: "调用接口配置里的连接器取数，响应按取值路径解析；失败策略决定阻断还是保留旧值" },
  { value: "SCRIPT", label: "脚本", tip: "用「字段计算」类型的查询脚本计算，脚本只读、不能写库，跨模型读取需在脚本资源中声明" }
];

/** 计算存储选项：落库物化可参与查询与流程判断，读时计算仅展示 */
export const CALC_STORAGE_META: { value: BizCalcStorage; label: string; tip: string }[] = [
  {
    value: "MATERIALIZED",
    label: "落库（物化）",
    tip: "写入时算好落库，可筛选/排序/导出、可用于流程条件与聚合；审批页展示的是保存时的值"
  },
  {
    value: "READ_TIME",
    label: "读时计算（仅展示）",
    tip: "不落库、每次读取现场算，仅用于展示；不能筛选/排序/导出，也不能作为流程条件与聚合指标"
  }
];

/** 失败策略选项：两种策略都不写默认值，避免失败的字段看起来像真实结果 */
export const CALC_ON_FAIL_META: { value: BizCalcFailPolicy; label: string; tip: string }[] = [
  { value: "BLOCK", label: "阻断提交", tip: "计算失败直接报错并回滚本次保存，用户必须处理后才可提交" },
  { value: "KEEP", label: "保留旧值", tip: "保留上一次成功算出的值并留痕标记失败，不写空值或默认值" }
];

/** 舍入方式选项（与 java.math.RoundingMode 取值一致） */
export const CALC_ROUNDING_META: { value: string; label: string }[] = [
  { value: "HALF_UP", label: "四舍五入" },
  { value: "HALF_DOWN", label: "五舍六入" },
  { value: "UP", label: "远离零" },
  { value: "DOWN", label: "截断" },
  { value: "CEILING", label: "向正无穷" },
  { value: "FLOOR", label: "向负无穷" }
];

/** 空值策略选项 */
export const CALC_EMPTY_POLICY_META: { value: string; label: string; tip: string }[] = [
  { value: "NULL", label: "保持空值", tip: "参与计算的字段为空时结果也是空（默认）" },
  { value: "ZERO", label: "按零处理", tip: "参与计算的字段为空时按 0 参与运算，结果按数值写回" }
];

/** 可配置计算的字段类型（与后端 CALC_SUPPORTED_TYPES 同口径） */
export const CALC_SUPPORTED_FIELD_TYPES = ["TEXT", "LONG_TEXT", "CODE", "INTEGER", "DECIMAL", "DATE", "TIME", "DATETIME", "BOOLEAN"];

/** 精度/舍入/空值策略仅对数值型字段开放 */
export const CALC_NUMERIC_FIELD_TYPES = ["INTEGER", "DECIMAL"];

/** 默认试算防抖（毫秒）：与后端注释口径一致 */
export const CALC_DEFAULT_DEBOUNCE = 500;
/** 默认试算超时（毫秒） */
export const CALC_DEFAULT_TIMEOUT = 3000;

/** 计算配置默认值：新建/首次开启计算时使用 */
export function defaultCalcConfig(): BizCalcConfig {
  return {
    onFail: "BLOCK",
    recalcable: true,
    emptyPolicy: "NULL",
    rounding: "HALF_UP",
    trialEnabled: false,
    trialDebounce: CALC_DEFAULT_DEBOUNCE,
    trialTimeout: CALC_DEFAULT_TIMEOUT,
    deps: []
  };
}

/** 解析字段行上的 calcConfig 文本；空值/非法 JSON 返回默认配置（不阻断打开对话框） */
export function parseCalcConfig(raw?: string, base?: BizCalcConfig): BizCalcConfig {
  const fallback = { ...defaultCalcConfig(), ...(base ?? {}) };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as BizCalcConfig;
    return { ...fallback, ...(parsed ?? {}) };
  } catch {
    return fallback;
  }
}

/** 序列化计算配置：空配置返回空串（后端按「未配置」处理） */
export function serializeCalcConfig(config?: BizCalcConfig | null): string {
  if (!config) return "";
  return JSON.stringify(config);
}

/** 去掉空字符串/空数组等未填写项，避免配置里堆满空键 */
export function compactCalcConfig(config: BizCalcConfig): BizCalcConfig {
  const out: Record<string, unknown> = {};
  Object.entries(config).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value) && value.length === 0) return;
    if (typeof value === "object" && !Array.isArray(value) && !Object.keys(value as object).length) return;
    out[key] = value;
  });
  return out as BizCalcConfig;
}

/** 公式保留字与内置变量：识别依赖字段时跳过（与后端 BUILTIN_VARS 同口径，$ 前缀自行剔除） */
const FORMULA_RESERVED = new Set([
  "true",
  "false",
  "null",
  "and",
  "or",
  "not",
  "eq",
  "ne",
  "gt",
  "ge",
  "lt",
  "le",
  "in",
  "like",
  "user",
  "userName",
  "now",
  "data"
]);

/**
 * 从公式表达式里提取可能是字段键的标识符（仅用于试算时列出需要填写的依赖字段）。
 *
 * 只是启发式：真正的变量校验与依赖识别在后端完成，这里漏判只会让试算少一个输入框，
 * 不影响保存与运行期计算。
 */
export function formulaVariableNames(expression?: string): string[] {
  if (!expression) return [];
  const names = new Set<string>();
  const pattern = /([A-Za-z_][A-Za-z0-9_]*)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(expression)) !== null) {
    const name = match[1];
    // 紧跟在 $ 后的是内置变量（$now/$user），跳过
    const prev = expression[match.index - 1];
    if (prev === "$") continue;
    if (FORMULA_RESERVED.has(name)) continue;
    names.add(name);
  }
  return Array.from(names);
}

/**
 * 是否读时计算（C3）字段：不落库、每次读取现场算，仅用于展示。
 *
 * 这类字段不能用于列表过滤、排序、导出、流程条件、聚合指标与表单默认值，
 * 所有字段候选清单统一经本函数排除，避免各页面各写一套判断。
 */
export function isReadTimeCalcField(
  field?: { calcEnabled?: boolean; calcStorage?: BizCalcStorage } | null
): boolean {
  return field?.calcEnabled === true && field.calcStorage === "READ_TIME";
}

/** 从字段清单中剔除读时计算字段（默认列/查询字段等候选生成用，返回新数组） */
export function excludeReadTimeCalcFields<T extends { calcEnabled?: boolean; calcStorage?: BizCalcStorage }>(
  fields: readonly T[]
): T[] {
  return fields.filter(field => !isReadTimeCalcField(field));
}

/** 读时计算字段被禁用的候选位置（视图设计器旧配置提示用） */
export interface ReadTimeCalcFieldUsage {
  /** 配置位置：列配置 / 查询字段 / 导出列 */
  label: string;
  /** 命中的字段键（去重） */
  fields: string[];
}

/** 设计器组件结构（仅取遍历所需字段，避免工具层依赖设计器类型） */
interface ReadTimeCalcComponentLike {
  props?: Record<string, any>;
  children?: ReadTimeCalcComponentLike[];
}

/**
 * 扫描视图 schema 中仍引用读时计算字段的旧配置（列配置/查询字段/导出列）。
 *
 * 候选清单已排除 C3 字段，但旧视图里已配置的引用不会被静默删除：
 * 打开设计器时用本函数汇总并提示，让配置者自行决定是否换字段。
 *
 * @param components 视图根组件列表
 * @param isReadTime 字段键 → 是否读时计算字段
 */
export function collectReadTimeCalcFieldUsages(
  components: ReadTimeCalcComponentLike[] | undefined,
  isReadTime: (fieldKey: string) => boolean
): ReadTimeCalcFieldUsage[] {
  const groups: { label: string; prop: string }[] = [
    { label: "列配置", prop: "columns" },
    { label: "查询字段", prop: "searchFields" },
    { label: "导出列", prop: "exportColumns" }
  ];
  const hits = new Map<string, Set<string>>();
  const walk = (list: ReadTimeCalcComponentLike[] | undefined) => {
    for (const comp of list ?? []) {
      for (const group of groups) {
        const items = comp.props?.[group.prop];
        if (!Array.isArray(items)) continue;
        for (const item of items) {
          const field = item?.field;
          if (typeof field !== "string" || !field || !isReadTime(field)) continue;
          if (!hits.has(group.label)) hits.set(group.label, new Set());
          hits.get(group.label)!.add(field);
        }
      }
      walk(comp.children);
    }
  };
  walk(components);
  return groups
    .filter(group => hits.has(group.label))
    .map(group => ({ label: group.label, fields: Array.from(hits.get(group.label)!) }));
}

/**
 * 计算字段的依赖字段键（试算/重算的入参来源）：
 * 公式取表达式变量，其余方式取显式声明 deps，再补关联取值的匹配字段。
 */
export function calcDependencyKeys(config: BizCalcConfig | null | undefined, calcType?: BizCalcType): string[] {
  if (!config) return [];
  const keys = new Set<string>();
  if (calcType === "FORMULA") {
    formulaVariableNames(config.expression).forEach(key => keys.add(key));
  }
  (config.deps ?? []).forEach(key => key && keys.add(key));
  if (calcType === "LOOKUP" && config.matchField) keys.add(config.matchField);
  if (calcType === "EXTERNAL" && config.requestFields) {
    Object.values(config.requestFields).forEach(key => key && keys.add(key));
  }
  return Array.from(keys);
}
