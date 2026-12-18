/**
 * 设计器组件类型 与 数据模型字段的绑定规则
 *
 * 用途：字段从数据模型选择时，根据当前组件类型过滤不兼容的模型字段/子表节点
 *
 * 规则对象 ModelBindingRule：
 *  - types：             允许绑定的普通字段类型（DataModel.type）
 *  - subTableRelations： 子表整表节点放行条件，仅列出的关系可选；
 *                        未配置的组件其子表节点回落到 types 判定（历史行为），
 *                        配置后该组件选择树中子表子树内的字段一并禁选
 *  - tip：               属性面板展示的绑定范围提示文案
 *
 * 判定入口：
 *  - getModelBindingRule：      取组件规则，null 表示不做过滤
 *  - isModelNodeSelectable：    节点级判定（含子表整表节点与子表子树内字段）
 *  - supportsModelBinding：     该组件是否支持从模型绑定（属性面板是否展示"模型"选项）
 */
import type { DataModel } from "@/components/WorkflowEditor/types";
import type { DesignerComponentType } from "../materials/rendererMap";
import { getCustomModelBinding } from "../extension/customModelBindings";

/** 数据模型字段类型 */
export type ModelFieldType = DataModel["type"];

/** 子表与主表的关系类型 */
export type ModelSubTableRelation = NonNullable<DataModel["relation"]>;

/** 组件与数据模型的绑定规则 */
export interface ModelBindingRule {
  /** 允许绑定的字段类型（普通字段节点按此判定） */
  types: ModelFieldType[];
  /** 子表整表节点放行条件：仅列出的关系可选；配置后子表子树内的字段一并禁选 */
  subTableRelations?: ModelSubTableRelation[];
  /** 绑定范围提示（属性面板展示） */
  tip?: string;
}

/**
 * 组件类型 → 绑定规则 映射表
 * key 为 DesignerComponentType 联合类型，拼写错误会被 TS 编译器拦截
 */
export const COMPONENT_MODEL_TYPE_MAP: Partial<Record<DesignerComponentType, ModelBindingRule>> = {
  // ====== 表单组件 ======
  /** 单行输入 */
  input: { types: ["TEXT", "CODE", "ID", "BILL_NO"] },
  /** 多行文本 */
  textarea: { types: ["LONG_TEXT", "TEXT"] },
  /** 代码块（多行源码文本） */
  codeBlock: { types: ["LONG_TEXT", "TEXT"] },
  /** 数字输入 */
  inputNumber: { types: ["INTEGER", "DECIMAL"] },
  /** 下拉选择（数据字典） */
  select: { types: ["CODE"] },
  /** 单选框（数据字典） */
  radio: { types: ["CODE"] },
  /** 多选框（数据字典） */
  checkbox: { types: ["CODE"] },
  /** 级联选择 */
  cascader: { types: ["CODE"] },
  /** 日期选择 */
  datePicker: { types: ["DATE", "DATETIME"] },
  /** 时间选择 */
  timePicker: { types: ["TIME"] },
  /** 开关 */
  switch: { types: ["BOOLEAN"] },
  /** 滑块 */
  slider: { types: ["INTEGER", "DECIMAL"] },
  /** 评分 */
  rate: { types: ["INTEGER"] },
  /** 颜色选择器 */
  colorPicker: { types: ["TEXT"] },
  /** 树形选择 */
  treeSelect: { types: ["ID", "OBJECT"] },
  /** 分类选择（移动端） */
  categorySelect: { types: ["ID", "OBJECT"] },
  /** 穿梭框 */
  transfer: { types: ["ARRAY_MAX", "ARRAY_1000"] },
  /** 富文本编辑 */
  richText: { types: ["LONG_TEXT"] },
  /** 人员选择（单选） */
  selectUser: { types: ["ID", "OBJECT"] },
  /** 部门选择 */
  selectDept: { types: ["ID", "OBJECT"] },
  /** 岗位选择 */
  selectPost: { types: ["ID", "OBJECT"] },
  /** 远程搜索选择 */
  remoteSelect: { types: ["ID", "ARRAY_MAX", "ARRAY_1000", "OBJECT"] },
  /** 动态行（子表）：仅一对多明细表整表或数组类型字段 */
  dynamicRows: {
    types: ["ARRAY_MAX", "ARRAY_1000"],
    subTableRelations: ["ONE_TO_MANY"],
    tip: "仅支持绑定一对多明细表或数组类型字段"
  },
  /** 卡片列表（子表，移动端子表数据卡片化展示）：仅一对多明细表整表或数组类型字段 */
  cardList: {
    types: ["ARRAY_MAX", "ARRAY_1000"],
    subTableRelations: ["ONE_TO_MANY"],
    tip: "仅支持绑定一对多明细表或数组类型字段"
  },
  /** 签名 */
  signature: { types: ["TEXT"] },
  /** OTP 输入 */
  inputOtp: { types: ["TEXT"] },
  /** 上传（文件URL） */
  upload: { types: ["ID", "ARRAY_MAX", "ARRAY_1000"] },
  /** 图片上传 */
  imageUpload: { types: ["ID", "ARRAY_MAX", "ARRAY_1000"] }
  // 未列出的组件类型（如 button、布局组件、展示组件、图表等）不做过滤
};

/**
 * 获取指定组件类型的绑定规则
 *
 * @param componentType 组件类型
 * @returns 规则对象；null 表示不做过滤（所有模型字段/子表节点均可选）
 */
export function getModelBindingRule(componentType: string): ModelBindingRule | null {
  return COMPONENT_MODEL_TYPE_MAP[componentType] ?? getCustomModelBinding(componentType) ?? null;
}

/**
 * 判断指定组件类型是否支持从数据模型选择
 * 返回 false 时，属性面板应隐藏"模型"选项
 *
 * @param componentType 组件类型
 * @returns true 表示支持绑定
 */
export function supportsModelBinding(componentType: string): boolean {
  // 不在映射表中（内置与自定义均无）→ 不限制（均可选）
  // 在映射表中但类型与子表关系都为空 → 不支持
  const rule = getModelBindingRule(componentType);
  if (!rule) return true;
  return rule.types.length > 0 || (rule.subTableRelations?.length ?? 0) > 0;
}

/**
 * 判断数据模型节点在指定规则下是否可选
 *
 * 判定口径：
 *  - 子表整表节点：配置了 subTableRelations 时按关系白名单放行；未配置时按 types 判定
 *  - 子表子树内的字段：配置了 subTableRelations 的组件一律禁选（只能绑整表）
 *  - 普通字段节点：按 types 判定
 *
 * @param rule 组件绑定规则，null 表示不做过滤
 * @param node 数据模型节点
 * @param insideSubTable 该节点是否位于子表整表节点子树内
 * @returns true 表示可选
 */
export function isModelNodeSelectable(rule: ModelBindingRule | null, node: DataModel, insideSubTable: boolean): boolean {
  if (!rule) return true;
  if (node.subTable) {
    if (rule.subTableRelations) {
      return node.relation != null && rule.subTableRelations.includes(node.relation);
    }
    return rule.types.includes(node.type);
  }
  if (insideSubTable && rule.subTableRelations) return false;
  return rule.types.includes(node.type);
}
