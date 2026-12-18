/**
 * 数据处理流前端类型：与后端 /dataflow/nodeTypes 下发结构及 definition JSON（DfDefinition）同构。
 */

import type { DataFlowNodeGroup } from "./extension";

export type { DataFlowNodeGroup };

/** 属性下拉候选项（对应后端 PropertyOption） */
export interface DfPropertyOption {
  /** 取值 */
  value: string;
  /** 显示文本 */
  label: string;
}

/** 属性字段规则类型（对应后端 FieldRule.Kind） */
export type DfFieldRuleKind =
  | "PATTERN"
  | "EQUALS"
  | "MIN"
  | "MAX"
  | "ITEMS_REQUIRED"
  | "ITEM_ONE_OF"
  | "SAME_LENGTH"
  | "TYPED_VALUE";

/** 属性字段校验规则（对应后端 FieldRule，前后端同源执行） */
export interface DfFieldRule {
  /** 规则类型 */
  kind: DfFieldRuleKind;
  /** 正则（PATTERN 使用，全匹配） */
  pattern?: string;
  /** 必须相等的字面量（EQUALS 使用，忽略大小写） */
  equalsValue?: string;
  /** 数值下限（MIN 使用） */
  min?: number;
  /** 数值上限（MAX 使用） */
  max?: number;
  /** 数组元素内的子字段名（ITEMS_REQUIRED / ITEM_ONE_OF 使用） */
  itemField?: string;
  /** 子字段候选值（ITEM_ONE_OF 使用；元素缺省视为合法） */
  values?: string[];
  /** 与本字段比较长度的另一字段名（SAME_LENGTH 使用） */
  otherField?: string;
  /** 决定解析方式的类型字段名（TYPED_VALUE 使用） */
  typeField?: string;
  /** 失败提示（缺省按规则类型生成） */
  message?: string;
}

/** 属性表单项（对应后端 PropertyField） */
export interface DfPropertyField {
  /** 配置键（写入节点 properties） */
  name: string;
  /** 显示标签 */
  label: string;
  /** 控件类型：string/number/boolean/select/textarea/sql/json/expr/condition/mapping/column-list/var-list/ds-ref/table/
   * record-list（行编辑）/db-column-mapping（双栏列映射）或业务 x- 前缀 */
  type: string;
  /** 是否必填 */
  required?: boolean;
  /** 候选值（select 使用） */
  options?: DfPropertyOption[];
  /** 默认值 */
  defaultValue?: any;
  /** 占位提示 */
  placeholder?: string;
  /** 帮助说明（tooltip，图标悬停展示） */
  help?: string;
  /** 常驻说明（控件下方直出文本，适用于需要长时间可见的提示） */
  note?: string;
  /** 条件显示表达式：`属性名 == '字面量'` / `!=`，多条件以 `&&` 连接 */
  visibleWhen?: string;
  /** 列来源：`input:N` 取第 N 个输入端口的上游输出列；`table:<顶层属性名>` 取该属性所选表的元数据列；
   * `mapping:<顶层属性名>` 取该映射类属性的目标列（target）；逗号分隔多来源时按顺序取首个非空 */
  columnSource?: string;
  /** 行内子字段（record-list / db-column-mapping 使用；子字段 name 即行对象键，声明顺序即写回顺序） */
  itemFields?: DfPropertyField[];
  /** 校验规则（与后端同一份声明，前端本地先行执行） */
  rules?: DfFieldRule[];
}

/** 节点类型元数据（对应后端 NodeTypeMeta.toView） */
export interface DfNodeTypeMeta {
  /** 节点类型（builtin:* / biz:*） */
  type: string;
  /** 显示名称 */
  displayName: string;
  /** 分组 */
  group: DataFlowNodeGroup;
  /** 来源 */
  origin: "builtin" | "biz";
  /** 节点说明 */
  description?: string;
  /** 输入边数 */
  inputArity: number;
  /** 输出边数 */
  outputArity: number;
  /** 是否汇聚节点（无输出） */
  sink?: boolean;
  /** 试运行是否可产出样例 */
  dryRunnable?: boolean;
  /** 是否支持节点预览（无上游输入、非写、可独立取数） */
  previewable?: boolean;
  /** 是否内存型节点（需整份数据读入内存，受物化预算约束） */
  memResident?: boolean;
  /** 输入锚点是否可复用（同一锚点可连多条入边） */
  reusableInputs?: boolean;
  /** 输出锚点是否可复用（同一锚点可连多条出边） */
  reusableOutputs?: boolean;
  /** 是否装饰型节点（备注说明等：不参与执行、不可连线、运行记录不标记状态） */
  decorative?: boolean;
  /** 是否写节点（与运行期互斥执行同源；供「匿名 + 写节点」风险提示） */
  write?: boolean;
  /** 适用场景（API=动态接口；TASK=定时任务；缺省=全部） */
  scenes?: DataFlowOwnerType[];
  /** 属性表单项 */
  properties: DfPropertyField[];
}

/** 物化预算上限（对应后端 /dataflow/materializeBudget；后端 longAsString，数值可能是字符串） */
export interface DfMaterializeBudget {
  /** 行数上限 */
  maxRows: number | string;
  /** 字节上限 */
  maxBytes: number | string;
}

/** 定义中的节点（对应后端 DfNodeSpec） */
export interface DfNodeSpec {
  /** 节点ID（图内唯一） */
  id: string;
  /** 节点类型（builtin:* / biz:*） */
  type: string;
  /** 节点显示名称 */
  name?: string;
  /** 画布横坐标 */
  x?: number;
  /** 画布纵坐标 */
  y?: number;
  /** 节点配置 */
  properties?: Record<string, any>;
}

/** 定义中的连线（对应后端 DfEdgeSpec） */
export interface DfEdgeSpec {
  /** 连线ID */
  id: string;
  /** 上游节点ID */
  source: string;
  /** 上游输出端口（从 0 起） */
  sourcePort?: number;
  /** 下游节点ID */
  target: string;
  /** 下游输入端口（从 0 起） */
  targetPort?: number;
  /** 边属性（条件分支的 condition/default/conditionMode/conditionRule 等，执行只认 condition 与 default） */
  properties?: Record<string, any>;
}

/** 数据流定义（对应后端 DfDefinition） */
export interface DfDefinition {
  /** 节点清单 */
  nodes: DfNodeSpec[];
  /** 连线清单 */
  edges: DfEdgeSpec[];
  /** 失败策略：ABORT/SKIP/SKIP_BRANCH */
  failurePolicy?: "ABORT" | "SKIP" | "SKIP_BRANCH";
}

/** 通知渠道实例（对应后端 SysDataflowNotifyChannelDTO；id 为雪花串，避免 JS 精度丢失） */
export interface DfNotifyChannel {
  /** 渠道ID（新增时为空） */
  id?: string;
  /** 渠道名称 */
  name: string;
  /** 渠道类型编码（对应发送器 typeCode） */
  typeCode: string;
  /** 是否启用（缺省视为启用） */
  enabled?: boolean;
  /** 渠道参数（字段由渠道类型的 params 表单定义） */
  params?: Record<string, any>;
  /** 备注 */
  remark?: string;
}

/** 通知渠道类型（对应后端 NotifyChannelTypeMeta；params 为参数表单字段，复用属性表单渲染） */
export interface DfNotifyChannelType {
  /** 类型编码 */
  typeCode: string;
  /** 类型显示名 */
  displayName: string;
  /** 参数表单字段 */
  params: DfPropertyField[];
}
