/**
 * 内置属性编辑控件注册
 * 顶层 import 副作用：将 38 种内置控件按 type 注册进 propEditorRegistry（同 components/index.ts 模式，依赖包无 sideEffects 字段）
 * 由 extension/register.ts 统一引入，保证自定义组件 propConfigs 校验时内置控件已就绪
 */

import { defineAsyncComponent } from "vue";
import { propEditorRegistry } from "./registry";

/** 按 type 注册（顶层直接 set，注册只发生在启动期） */
function register(type: string, loader: () => Promise<any>): void {
  propEditorRegistry.set(type, defineAsyncComponent(loader));
}

// 基础输入类
register("input", () => import("./InputPropEditor.vue"));
register("number", () => import("./NumberPropEditor.vue"));
register("year", () => import("./YearPropEditor.vue"));
register("color", () => import("./ColorPropEditor.vue"));
register("slider", () => import("./SliderPropEditor.vue"));
register("select", () => import("./SelectPropEditor.vue"));
register("switch", () => import("./SwitchPropEditor.vue"));
register("radio", () => import("./RadioPropEditor.vue"));
register("checkbox", () => import("./CheckboxPropEditor.vue"));
register("textarea", () => import("./TextareaPropEditor.vue"));
register("icon", () => import("./IconPropEditor.vue"));
register("data-field", () => import("./DataFieldPropEditor.vue"));
register("api-select", () => import("./ApiSelectPropEditor.vue"));
register("dict-select", () => import("./DictSelectPropEditor.vue"));

// JSON 与列表结构类
register("json", () => import("./JsonPropertyEditor.vue"));
register("column-config", () => import("./ColumnConfigPropEditor.vue"));
register("field-config", () => import("./FieldConfigPropEditor.vue"));
register("list-items", () => import("./ListItemsPropEditor.vue"));
register("string-list", () => import("./StringListPropEditor.vue"));
register("object-fields", () => import("./ObjectFieldsPropEditor.vue"));
register("style-object", () => import("./StyleObjectPropEditor.vue"));
register("tabbar-items", () => import("./TabbarItemsPropEditor.vue"));
register("excel-grid", () => import("./ExcelGridEditor.vue"));
register("excel-cell-style", () => import("./ExcelCellStyleEditor.vue"));

// 对话框类
register("code", () => import("./CodePropertyEditor.vue"));
register("series-config", () => import("./SeriesConfigPropEditor.vue"));
register("y-axis-limit", () => import("./YAxisLimitPropEditor.vue"));
register("toolbar-buttons", () => import("./ToolbarButtonsPropEditor.vue"));

// 业务联动类
register("biz-select", () => import("./BizSelectPropEditor.vue"));
register("biz-model-select", () => import("./BizModelSelectPropEditor.vue"));
register("biz-workflow-select", () => import("./BizWorkflowSelectPropEditor.vue"));
register("biz-view-select", () => import("./BizViewSelectPropEditor.vue"));
register("biz-query-plan-select", () => import("./BizQueryPlanSelectPropEditor.vue"));
register("biz-columns", () => import("./BizColumnsPropEditor.vue"));
register("biz-search-fields", () => import("./BizSearchFieldsPropEditor.vue"));
register("biz-relation-field", () => import("./BizRelationFieldPropEditor.vue"));
register("biz-create-form-title", () => import("./BizCreateFormTitlePropEditor.vue"));
register("selectDept", () => import("./SelectDeptPropEditor.vue"));
register("selectPost", () => import("./SelectPostPropEditor.vue"));

// AI 联动类
register("ai-app-select", () => import("./AiAppSelectPropEditor.vue"));
