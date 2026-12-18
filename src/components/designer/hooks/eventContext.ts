/**
 * 事件脚本上下文：参数定义、运行时注入、编辑器说明与补全的唯一来源。
 *
 * 新增上下文参数只改本文件：清单（编辑器展示/补全）与 getter 表（运行时注入）
 * 由 EventContextParamName 联合类型绑定，漏写 getter 会直接编译失败，
 * 从结构上杜绝「编辑器说能用、运行时是 undefined」。
 */
import type { ComponentAPI } from "./useComponentAPI";

/** 事件执行上下文：用户自定义函数中可通过以下变量访问运行时信息 */
export interface EventContext {
  /** 表单数据（整个表单的响应式数据） */
  formData?: Record<string, any>;
  /** 当前组件 ID */
  componentId?: string;
  /** 所属容器组件 ID（插槽宿主或动态行/循环容器），用于 api.callMethod(containerComponentId, ...) 调用容器方法 */
  containerComponentId?: string;
  /** 组件操作 API（用于在自定义函数中读取/操作其他组件） */
  componentAPI?: ComponentAPI;
  /** 调用已定义的接口（通过接口 ID 查找并执行，支持 params 直传） */
  callApi?: (apiId: string, params?: any) => Promise<any>;
  /** 动态行：全部行数据（仅当组件位于 DynamicRows 内时可用） */
  rows?: any[];
  /** 动态行：当前行响应式数据（仅当组件位于 DynamicRows 内时可用） */
  row?: Record<string, any>;
  /** 动态行：当前行索引（从 0 开始，仅当组件位于 DynamicRows 内时可用） */
  rowIndex?: number;
  /** 动态行：当前列字段名（仅当组件位于 DynamicRows 内时可用） */
  field?: string;
  /**
   * 是否提供动态行上下文参数（rows/row/rowIndex/field）。
   * 页面级事件没有行概念，固定为 false，使注入集合与编辑器展示集合严格相等；
   * 组件级上下文不设置该字段（视为 true）。
   */
  rowContextAvailable?: boolean;
}

/** 上下文参数名：清单与 getter 表共用，保证两边不缺项 */
export type EventContextParamName =
  | "formData"
  | "componentId"
  | "containerComponentId"
  | "api"
  | "callApi"
  | "rows"
  | "row"
  | "rowIndex"
  | "field";

/** 上下文参数定义 */
export interface EventContextParamDef {
  /** 参数名（即脚本内变量名） */
  name: EventContextParamName;
  /** 类型展示文案 */
  type: string;
  /** 编辑器左侧说明 */
  description: string;
  /** 代码补全/悬浮提示的详细说明 */
  documentation: string;
  /** 分组：通用参数 / 动态行上下文 */
  group: "common" | "row";
}

/** 通用上下文参数（组件事件与页面级事件均注入） */
export const COMMON_EVENT_CONTEXT_PARAMS: EventContextParamDef[] = [
  {
    name: "formData",
    type: "object",
    description: "表单数据对象（仅包含视图内已绑定字段）",
    documentation:
      "**formData** — 当前页面的表单数据对象（仅包含视图里已绑定字段的值）\n\n可通过 `formData.fieldName` 读取或设置表单字段的值\n\n业务视图「表单数据加载完成」事件读取业务数据请优先用回调参数 `data`（完整业务数据）",
    group: "common"
  },
  {
    name: "componentId",
    type: "string",
    description: "当前组件ID（页面级事件为 __page__）",
    documentation: "**componentId** — 当前触发事件的组件的 ID；页面级事件固定为 `__page__`",
    group: "common"
  },
  {
    name: "containerComponentId",
    type: "string",
    description: "所属容器组件ID（插槽宿主/动态行）",
    documentation:
      "**containerComponentId** — 当前组件所属容器的 ID\n\n- 位于容器插槽内（如业务列表工具栏、表格头部、表单标签区）时为插槽宿主组件的 ID\n- 位于动态行/卡片列表/循环容器内时为该容器的 ID（行上下文优先）\n\n配合 `api.callMethod(containerComponentId, '方法名', ...args)` 调用容器暴露的方法，无需写死容器 ID\n\n**示例**：\n```js\n// 打开所属业务列表的新增表单\napi.callMethod(containerComponentId, 'openCreateForm');\n// 对选中行发起编辑流程（需业务列表配置「编辑工作流」且当前用户有流程编辑权限）\napi.callMethod(containerComponentId, 'openEditForm');\n```",
    group: "common"
  },
  {
    name: "api",
    type: "ComponentAPI",
    description: "组件操作 API（读写值/显隐/只读/禁用/调用方法）",
    documentation:
      "**api** — 组件操作接口\n\n**组件操作：**\n- `api.getValue(id)` 获取组件值\n- `api.setValue(id, value)` 设置组件值\n- `api.setReadonly(id, true)` 设置只读\n- `api.setDisabled(id, true)` 设置禁用\n- `api.setVisible(id, true)` 设置显示/隐藏（目标组件需在 schema 中配置默认隐藏）\n- `api.setLoading(id, true)` 设置加载状态\n- `api.setProp(id, prop, value)` 通用属性设置\n- `api.getSchema(id)` 获取组件schema\n- `api.callMethod(id, method, ...args)` 调用组件暴露的方法\n\n**消息提示：**\n- `api.message(msg)` / `api.message.success(msg)` / `warning` / `info` / `error`\n- `api.message.closeAll()` 关闭所有消息\n\n**对话框：**\n- `api.dialog.confirm(msg, title?)` 确认框，返回 true/false\n- `api.dialog.prompt(msg, title?)` 输入框，返回输入内容\n- `api.dialog.alert(msg, title?)` 提示框\n\n**通知：**\n- `api.notify(options)` / `api.notify.success(msg, title?)` / `warning` / `info` / `error`\n- `api.notify.closeAll()` 关闭所有通知\n\n⚠️ 如果目标组件已锁定（locked: true），set 类操作将被拦截并提示警告",
    group: "common"
  },
  {
    name: "callApi",
    type: "function",
    description: "调用已定义的接口（支持传参）",
    documentation:
      '**callApi(apiId: string, params?: any)** — 调用接口管理中已定义的接口\n\n- `apiId`: 接口 ID（可在接口管理面板中复制）\n- `params`: 可选，传递给接口的额外参数\n  - 配置类型接口（开启 paramsAsBody）：params 作为请求体\n  - 代码类型接口：params 可在代码中通过 `params` 变量访问\n\n**返回值**: Promise<any>，接口执行结果\n\n**示例**：\n```js\nconst res = await callApi("api_xxxx");\nconst res2 = await callApi("api_xxxx", {\n  pageNum: 1, pageSize: 25\n});\n```\n\n可配合 async/await 使用，配置类型接口会自动解析模板变量',
    group: "common"
  }
];

/** 动态行/卡片列表行上下文参数（仅组件事件且组件位于行容器内时注入） */
export const ROW_EVENT_CONTEXT_PARAMS: EventContextParamDef[] = [
  {
    name: "rows",
    type: "array",
    description: "动态行：全部行数据（可跨行联动）",
    documentation:
      "**rows** — 动态行/卡片列表的全部行数据数组\n\n可用于同列上下行之间的联动计算\n\n**示例**：\n```js\n// 将上一行的 col1 值复制到当前行\nif (rowIndex > 0) {\n  row.col1 = rows[rowIndex - 1].col1;\n}\n// 计算所有行的 col1 总和\nconst total = rows.reduce((sum, r) => sum + (r.col1 || 0), 0);\n```",
    group: "row"
  },
  {
    name: "row",
    type: "object",
    description: "动态行：当前行数据（可修改其他列）",
    documentation:
      "**row** — 动态行/卡片列表的当前行数据对象\n\n可直接修改当前行其他列的值，修改会同步到表单数据",
    group: "row"
  },
  {
    name: "rowIndex",
    type: "number",
    description: "动态行：当前行索引（从 0 开始）",
    documentation: "**rowIndex** — 当前行索引（从 0 开始），可用于跨行计算与首行/末行判断",
    group: "row"
  },
  {
    name: "field",
    type: "string",
    description: "动态行：当前列字段名",
    documentation: "**field** — 当前单元格绑定的列字段名",
    group: "row"
  }
];

/**
 * 按场景返回编辑器应展示的上下文参数清单。
 *
 * @param options.includeRowContext 是否包含动态行上下文参数
 * @return 参数清单（通用参数在前，行上下文在后）
 */
export function getEventContextParams(options: { includeRowContext?: boolean } = {}): EventContextParamDef[] {
  return options.includeRowContext
    ? [...COMMON_EVENT_CONTEXT_PARAMS, ...ROW_EVENT_CONTEXT_PARAMS]
    : [...COMMON_EVENT_CONTEXT_PARAMS];
}

/**
 * 上下文取值表：与 EventContextParamName 强绑定。
 * 新增参数名而漏写取值函数时，此处编译报错。
 */
const CONTEXT_VALUE_GETTERS: Record<EventContextParamName, (context: EventContext) => any> = {
  formData: context => context.formData || {},
  componentId: context => context.componentId || "",
  containerComponentId: context => context.containerComponentId || "",
  api: context => context.componentAPI,
  callApi: context => context.callApi,
  rows: context => context.rows,
  row: context => context.row,
  rowIndex: context => context.rowIndex,
  field: context => context.field
};

/** 运行时注入结果 */
export interface EventContextArgs {
  /** 参数名（顺序与 values 一致） */
  names: string[];
  /** 参数值 */
  values: any[];
}

/**
 * 按清单顺序解析出运行时注入的参数名与值。
 *
 * @param context 事件上下文
 * @param options.includeRowContext 是否注入动态行上下文参数（缺省按 context.rowContextAvailable 判定）
 * @return 参数名与实参（同序）
 */
export function resolveContextArgs(
  context: EventContext,
  options: { includeRowContext?: boolean } = {}
): EventContextArgs {
  const includeRowContext = options.includeRowContext ?? context.rowContextAvailable !== false;
  const defs = getEventContextParams({ includeRowContext });
  return {
    names: defs.map(def => def.name),
    values: defs.map(def => CONTEXT_VALUE_GETTERS[def.name](context))
  };
}

/** 页面级事件的 componentId 固定值 */
export const PAGE_EVENT_COMPONENT_ID = "__page__";

/** 页面级事件上下文构造入参（api/callApi 为必填，编译期阻止再写成 undefined） */
export interface PageEventContextInput {
  formData: Record<string, any>;
  componentAPI: ComponentAPI;
  callApi: (apiId: string, params?: any) => Promise<any>;
}

/**
 * 构造页面级事件上下文。
 *
 * api 与 callApi 必填而非可选：页面级事件与组件事件使用同一套可用参数，
 * 编辑器展示什么就必须注入什么（见 COMMON_EVENT_CONTEXT_PARAMS）。
 *
 * @param input 表单数据与组件操作能力
 * @return 页面级事件上下文
 */
export function createPageEventContext(input: PageEventContextInput): EventContext {
  return {
    formData: input.formData,
    componentId: PAGE_EVENT_COMPONENT_ID,
    componentAPI: input.componentAPI,
    callApi: input.callApi,
    rowContextAvailable: false
  };
}
