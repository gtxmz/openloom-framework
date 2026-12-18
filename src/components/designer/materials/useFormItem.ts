import { computed, inject, type ComputedRef, type InjectionKey } from "vue";
import type { ComponentSchema } from "../types";
import { DESIGNER_INJECTION_KEY } from "../hooks/useDesigner";
import { createRequiredRule } from "../renderer/pageValidation";
import { COMPONENT_API_KEY, runWithExecution } from "../hooks/useComponentAPI";
import { DYNAMIC_ROWS_CELL_KEY, type DynamicRowsCellContext } from "../hooks/useDynamicRowsContext";
import { buildCustomValidationRules, type CustomRuleContext } from "../utils/customRule";

// 兼容既有调用方：构建逻辑已迁至 utils/customRule，此处保留导出
export { buildCustomValidationRules } from "../utils/customRule";

/** 预览模式注入键：为 true 时强制启用表单校验（覆盖设计器上下文禁用逻辑） */
export const PREVIEW_MODE_KEY: InjectionKey<boolean> = Symbol("previewMode");

/**
 * 表单元数据属性键
 * 这些属性用于 el-form-item 配置和校验，不应透传给实际渲染组件
 */
const FORM_META_KEYS = [
  "label",
  "labelWidth",
  "required",
  "trigger",
  "validationMessage",
  "customRules",
  "defaultValue",
  "showLabel"
];

/**
 * 表单组件通用逻辑
 * 统一处理 el-form-item 的 label / labelWidth / required / rules，
 * 并剥离表单元数据属性，避免透传给实际渲染组件
 * @param schemaGetter 返回当前组件 Schema 的函数（保证响应式）
 */
export function useFormItem(schemaGetter: () => ComponentSchema) {
  // 注入表单容器上下文：当组件位于表单容器（type: "form"）内时，
  // el-form-item 不应设置自身 label-width，而应继承父级 el-form 的 label-width
  const inFormContainer = inject("inFormContainer", false);

  // 设计器上下文：用于判断当前是否为设计模式，设计模式下不触发校验
  const designerContext = inject(DESIGNER_INJECTION_KEY, null);
  // 预览模式标志：优先于 designerContext，为 true 时强制启用校验
  const isPreviewMode = inject(PREVIEW_MODE_KEY, false);

  /** 整个表单数据：自定义校验函数做跨字段校验时读取 */
  const designerFormData = inject<Record<string, any> | undefined>("designerFormData", undefined);
  /** 组件操作 api 与接口调用能力：自定义校验函数内使用 */
  const componentApiContext = inject<{ componentAPI?: any; callApi?: any }>(COMPONENT_API_KEY, {});
  /** 动态行单元格上下文：自定义校验函数读取当前行数据 */
  const dynamicRowsCell = inject<DynamicRowsCellContext | undefined>(DYNAMIC_ROWS_CELL_KEY, undefined);

  /** 注入表单容器的尺寸配置（由 FormRenderer / CanvasItem provide），用于标签区域高度跟随 */
  const _formSizeRef = inject<ComputedRef<"" | "large" | "default" | "small"> | string>("formContainerSize", "default");
  /**
   * 表单尺寸计算：
   * - 在表单容器内：使用表单容器的尺寸（通过 provide/inject 注入）
   * - 不在表单容器内：使用组件自身的 size 配置（schema.props.size）
   */
  const formSize = computed<"" | "large" | "default" | "small">(() => {
    if (inFormContainer) {
      return typeof _formSizeRef === "string" ? (_formSizeRef as any) : _formSizeRef.value;
    }
    return schemaGetter().props?.size ?? "default";
  });

  /** el-form-item 标签：优先 schema.label（基础信息配置），回退 props.label（兼容旧数据） */
  const formLabel = computed(() => {
    const schema = schemaGetter();
    return schema.label ?? schema.props?.label ?? "";
  });

  /** 是否显示标签（showLabel 为 false 时隐藏标签内容及标签区域） */
  const showLabel = computed(() => schemaGetter().props?.showLabel !== false);

  /**
   * 标签宽度（数字自动追加 px 单位）
   * - showLabel 为 false 时返回 "0px"，折叠标签区域
   * - 在表单容器内时返回 undefined，让 el-form-item 继承父级 el-form 的 label-width
   * - 不在表单容器内时使用组件自身配置的 labelWidth
   */
  const formLabelWidth = computed(() => {
    if (!showLabel.value) return "0px";
    if (inFormContainer) return undefined;
    const w = schemaGetter().props?.labelWidth;
    return typeof w === "number" ? `${w}px` : w || undefined;
  });

  /** 是否必填 */
  const required = computed(() => schemaGetter().props?.required ?? false);

  /**
   * 传给 el-form-item 的 required 属性值
   * Element Plus 的 el-form-item 在 required=true 时会自动生成必填规则，
   * 即使 :rules="[]" 也会被合并触发校验。
   * 因此在设计模式下不能传 required=true，避免画布中触发校验提示。
   */
  const formRequired = computed(() => {
    if (isPreviewMode) return required.value;
    if (designerContext) return false;
    return required.value;
  });

  /**
   * 校验规则：根据 required 生成必填规则，合并 schema.rules 和 customRules
   * 设计模式下不返回任何规则，避免在画布中触发校验
   */
  const formRules = computed(() => {
    // 设计模式下不触发校验（预览模式除外）
    if (designerContext && !isPreviewMode) return [];
    const schema = schemaGetter();
    const rules: any[] = [...(schema.rules ?? [])];

    // 必填规则：
    // 1. 无触发器的规则 —— 确保 form.validate() 能校验（el-form 的 validate 传入空触发器，
    //    会过滤掉所有带 trigger 属性的规则）
    // 2. 带触发器的规则 —— 确保 blur/change 事件触发校验
    if (schema.props?.required) {
      const userTrigger = schema.props.trigger || "blur";
      const triggers = [...new Set([userTrigger, "change"])];
      const message = schema.props.validationMessage || `请填写${formLabel.value}`;
      // 无触发器规则：form.validate() 可匹配
      // 判空走 validator（不使用 whitespace）：后者会改走 string 校验器，
      // 把已上传的图片/文件、多选、明细（数组）与开关/数字（false/0）误判为空
      rules.unshift(createRequiredRule(message));
      // 带触发器规则：blur/change 事件匹配
      rules.unshift(createRequiredRule(message, triggers));
    }

    // 解析自定义校验规则（支持 JSON 字符串或已解析的数组）
    const customRuleContext: CustomRuleContext = {
      formData: designerFormData,
      api: componentApiContext.componentAPI,
      callApi: componentApiContext.callApi,
      field: schema.field,
      row: dynamicRowsCell?.row,
      run: runWithExecution
    };
    rules.push(...buildCustomValidationRules(schema.props?.customRules, customRuleContext));

    return rules;
  });

  /** 剥离表单元数据后的组件 props（透传给实际渲染组件） */
  const componentProps = computed(() => {
    const source = schemaGetter().props ?? {};
    const result: Record<string, any> = {};
    for (const key of Object.keys(source)) {
      if (!FORM_META_KEYS.includes(key)) {
        // 表单容器内：剥离 size，让子组件继承 el-form 的 size（通过 provide/inject）
        if (inFormContainer && key === "size") continue;
        result[key] = source[key];
      }
    }
    return result;
  });

  /** 标签子组件列表（用于 el-form-item 的 #label 插槽） */
  const labelChildren = computed(() => schemaGetter().labelChildren ?? []);

  /** 是否有标签子组件 */
  const hasLabelChildren = computed(() => labelChildren.value.length > 0);

  /** 更新标签子组件（由 FormItemLabelRenderer 拖拽操作调用） */
  function onLabelChildrenUpdate(children: ComponentSchema[]) {
    const schema = schemaGetter();
    schema.labelChildren = children;
  }

  return {
    formLabel,
    formLabelWidth,
    showLabel,
    formSize,
    required,
    formRequired,
    formRules,
    componentProps,
    labelChildren,
    hasLabelChildren,
    onLabelChildrenUpdate
  };
}

/**
 * 从 style 对象中提取文本相关样式属性。
 *
 * Element Plus 组件（如 el-button、el-input 等）内部会对内容元素设置 CSS 规则
 * （如 .el-button__content { color: var(...) }），这些类选择器会覆盖从组件根元素
 * 继承下来的值（CSS 继承值 < 类选择器优先级）。
 *
 * 因此需要将 color / fontSize / fontWeight 等属性直接应用到组件内部的内容元素上，
 * 而非仅设置在组件根元素的 :style 上。
 *
 * @param styleGetter 返回当前组件 style 对象的函数（保证响应式）
 */
const TEXT_STYLE_KEYS = ["color", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textAlign"];

export function useContentStyle(styleGetter: () => Record<string, any> | undefined) {
  const contentStyle = computed(() => {
    const s = styleGetter() || {};
    const result: Record<string, any> = {};
    for (const key of TEXT_STYLE_KEYS) {
      if (s[key] !== undefined) result[key] = s[key];
    }
    return result;
  });

  return { contentStyle };
}
