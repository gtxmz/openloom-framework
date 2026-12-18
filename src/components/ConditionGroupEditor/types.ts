/**
 * 可视化条件组与字段权限的类型定义。
 *
 * 与后端 `core` 的 `FlowNodeProps.FieldPerm/FieldRule/ConditionGroup/ConditionItem/RoleConditionItem`
 * 一一对应，字段名与取值必须逐字一致——节点属性以 JSON 形式在两端之间传递。
 */

/** 条件组内逻辑：AND 全部命中（缺省）/ OR 任一命中 */
export type ConditionLogic = "AND" | "OR";

/**
 * 条件算子。沿用后端 BizDataFilterOp 的词汇，另补 notLike；
 * 前端配置期按字段类型过滤可用算子（见 operators.ts）。
 */
export type ConditionOperator =
  | "eq"
  | "ne"
  | "like"
  | "notLike"
  | "gt"
  | "ge"
  | "lt"
  | "le"
  | "in"
  | "notIn"
  | "between"
  | "isNull"
  | "isNotNull";

/** 条件值来源：CONST 常量（缺省）/ FIELD 与另一字段比较 */
export type ConditionValueType = "CONST" | "FIELD";

/** 叶子条件（字段 + 算子 + 值） */
export interface ConditionItem {
  /** 参与判断的字段（主表 fieldKey 或子模型 code） */
  fieldKey: string;
  operator: ConditionOperator;
  valueType?: ConditionValueType;
  /** CONST：单值 / 数组（in、notIn）/ 两元素数组（between）；FIELD：目标字段的 fieldKey */
  value?: unknown;
}

/** 条件组（AND/OR 嵌套）。items、roleItems 与 groups 分列承载，避免叶子与子组的多态反序列化 */
export interface ConditionGroup {
  logic?: ConditionLogic;
  items?: ConditionItem[];
  roleItems?: RoleConditionItem[];
  groups?: ConditionGroup[];
}

/** 角色条件算子：包含任一 / 不包含任一 / 包含全部 */
export type RoleConditionOperator = "in" | "notIn" | "includesAll";

/** 角色叶子条件：当前用户角色集合 + 算子 + 目标角色集合（按角色编码，与环境无关） */
export interface RoleConditionItem {
  /** in=拥有任一目标角色；notIn=不拥有任一；includesAll=拥有全部 */
  operator: RoleConditionOperator;
  /** 目标角色编码列表 */
  roleCodes?: string[];
}

/** 角色选项（下拉展示用；与 WorkflowEditor 的 WorkflowRoleOption 结构兼容） */
export interface RoleOption {
  id: string;
  /** 角色编码（条件值按编码存储，名称按编码匹配） */
  code: string;
  name: string;
}

/** 权限取值：必填（隐含可编辑）/ 可编辑 / 只读 / 隐藏 */
export type FieldPermValue = "REQUIRED" | "EDITABLE" | "READONLY" | "HIDDEN";

/** 基础模式：只允许两态（必填与隐藏只作为字段级结果） */
export type FieldPermMode = "EDITABLE" | "READONLY";

/** 明细表行权限：新增行（含复制）/ 编辑已有行 / 删除行 */
export interface RowPerm {
  create?: boolean;
  update?: boolean;
  delete?: boolean;
}

/** 字段权限规则（对基础模式的字段级覆盖） */
export interface FieldPermRule {
  /** 目标字段：主表字段用 fieldKey，子表整表用子模型 code，子表列用 `子模型code$列fieldKey` */
  fieldKey: string;
  perm: FieldPermValue;
  /** 生效条件：为空表示静态规则恒生效；可同时包含字段条件（items）与角色条件（roleItems） */
  when?: ConditionGroup | null;
  /** 行权限：仅 fieldKey=子表整表 时有效 */
  rowPerm?: RowPerm | null;
}

/** 人工节点字段权限配置 */
export interface FieldPermConfig {
  /** 基础模式，缺省 READONLY（全部只读） */
  mode?: FieldPermMode;
  /** 字段规则列表，数组顺序即优先级，后者覆盖前者；角色约束写在规则 when 的角色条件里 */
  rules?: FieldPermRule[];
}

/** 字段类型表：fieldKey → 数据模型字段类型，用于值归一化 */
export type FieldTypes = Record<string, string | undefined>;

/**
 * 条件可选字段的元信息（由调用方从数据模型映射而来，本模块不依赖 WorkflowEditor 的类型）。
 *
 * 只放主表层的字段：求值上下文是扁平的主表行（子表明细整体挂在子模型 code 下），
 * OBJECT 引用字段与子表的列都不在上下文里，配进条件永远不命中。
 */
export interface ConditionFieldOption {
  /** 字段程序标识：主表字段用 fieldKey，子表整表用子模型 code（条件里存的就是它） */
  fieldKey: string;
  /** 中文显示名 */
  label: string;
  /** 数据模型字段类型（决定可用算子与值控件） */
  type?: string;
  /** 数据字典ID（type=CODE 时用于加载下拉选项） */
  dictId?: string;
  /** 是否子表容器：只支持为空/不为空，按明细行数判定；子表列不进入条件上下文（权限规则里用 `code$列` 寻址） */
  subTable?: boolean;
}

/**
 * 求值上下文。
 *
 * 后端校验时必须是「数据库当前行 merge 本次提交数据」，否则会出现
 * 前端按新值判可编辑、后端按旧值判只读的撕裂（条件路由读的是保存后的行，与此不同）。
 */
export type EvalContext = Record<string, unknown>;

/**
 * 新建空白条件（未选字段，由配置校验拦下）。
 * 编辑器的「添加条件」与人工节点面板共用，保证形状一致。
 */
export function emptyConditionItem(): ConditionItem {
  return { fieldKey: "", operator: "eq" };
}

/**
 * 新建空白条件组（AND，自带一个空条件）。
 *
 * 空组求值恒为 false（规则永不生效），因此新建时直接塞一个空条件，
 * 让问题暴露在「条件未选择字段」这条可修复的校验上，而不是静默失效。
 */
export function emptyConditionGroup(): ConditionGroup {
  return { logic: "AND", items: [emptyConditionItem()], groups: [] };
}

/**
 * 新建空白角色条件（in，未选角色，由配置校验拦下）。
 * 角色下拉与条件组编辑器共用，保证形状一致。
 */
export function emptyRoleConditionItem(): RoleConditionItem {
  return { operator: "in", roleCodes: [] };
}
