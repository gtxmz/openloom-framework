/**
 * 属性表单项条件可见性求值（与后端 PropertyField.visibleWhen 语法一致）：
 * `属性名 == '字面量'` / `属性名 != '字面量'`，多个条件以 `&&` 连接；空表达式恒可见。
 */

/** 单个条件：属性名 + 运算符 + 字面量 */
interface VisibleCondition {
  name: string;
  negate: boolean;
  literal: string;
}

const CONDITION_PATTERN = /^([A-Za-z_$][\w$]*)\s*(==|!=)\s*(?:'([^']*)'|"([^"]*)"|([^\s]+))$/;

/**
 * 解析单个条件表达式。
 *
 * @param text 条件文本（如 `mode == 'TABLE'`）
 * @returns 解析结果；语法不合法返回 null
 */
const parseCondition = (text: string): VisibleCondition | null => {
  const matched = CONDITION_PATTERN.exec(text.trim());
  if (!matched) {
    return null;
  }
  return {
    name: matched[1],
    negate: matched[2] === "!=",
    literal: matched[3] ?? matched[4] ?? matched[5]
  };
};

/** 值统一转字符串比较（布尔/数字按字面量比较） */
const stringify = (value: unknown): string => {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
};

/**
 * 求值单个条件（配置缺失时回退 schema 默认值，与后端可见性求值一致）。
 *
 * @param condition 条件
 * @param model 节点配置对象
 * @param defaults 字段默认值表（可空）
 * @returns 条件是否成立
 */
const evaluateCondition = (
  condition: VisibleCondition,
  model: Record<string, any>,
  defaults?: Record<string, any>
): boolean => {
  const raw = model?.[condition.name];
  const actual = stringify(raw === undefined || raw === null ? defaults?.[condition.name] : raw);
  const hit = actual === condition.literal;
  return condition.negate ? !hit : hit;
};

/**
 * 判断属性表单项在当前配置下是否可见。
 *
 * @param visibleWhen 条件表达式（空=恒可见）
 * @param model 节点配置对象
 * @param defaults 字段默认值表（可空；配置缺失时参与条件求值）
 * @returns 是否可见；表达式语法不合法时按可见处理（避免配置项被隐藏而无法修改）
 */
export const isPropertyVisible = (
  visibleWhen: string | undefined | null,
  model: Record<string, any>,
  defaults?: Record<string, any>
): boolean => {
  if (!visibleWhen || !visibleWhen.trim()) {
    return true;
  }
  const conditions = visibleWhen.split("&&").map(parseCondition);
  if (conditions.some(condition => condition === null)) {
    return true;
  }
  return (conditions as VisibleCondition[]).every(condition => evaluateCondition(condition, model, defaults));
};

/**
 * 过滤出当前可见的属性表单项。
 *
 * @param fields 属性字段 schema
 * @param model 节点配置对象
 * @param defaults 字段默认值表（可空；配置缺失时参与条件求值）
 * @returns 可见字段（保持原顺序）
 */
export const visiblePropertyFields = <T extends { visibleWhen?: string }>(
  fields: T[],
  model: Record<string, any>,
  defaults?: Record<string, any>
): T[] => fields.filter(field => isPropertyVisible(field.visibleWhen, model, defaults));
