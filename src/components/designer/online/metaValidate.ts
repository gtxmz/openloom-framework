/**
 * 在线组件元数据完整性校验
 * <p>AI 生成验收（L3）与编辑页保存共用同一份规则，避免「面板能存、运行时缺字段」的两套口径。</p>
 * <p>只校验结构与必填字段，不校验业务语义；未知顶层键由 AI 侧另行判断。</p>
 */

import { PLATFORM_VALUES, PROP_ITEM_TYPES, PROP_ITEM_TYPES_INTERNAL, RESPONDS_TO_VALUES } from "./metaSchema";

/** 问题级别：error 阻断保存，warning 只提示 */
export type MetaIssueLevel = "error" | "warning";

/** 单条元数据问题 */
export interface MetaIssue {
  /** 字段定位（如 propConfigs[2].name） */
  path: string;
  /** 可指导修复的描述 */
  message: string;
  /** 严重级别 */
  level: MetaIssueLevel;
}

/** 控件类型提示（报错里给出可照抄的候选） */
const TYPE_HINT = `${PROP_ITEM_TYPES.slice(0, 8).join("、")} 等 ${PROP_ITEM_TYPES.length} 种内置类型`;

/** 属性配置项的示例（缺字段时直接给出可照抄的结构） */
const PROP_EXAMPLE = '{ "name": "value", "label": "值", "type": "input" }';

/** 校验元数据：返回全部问题，调用方按 level 决定阻断或提示 */
export function validateMaterialMeta(meta: unknown): MetaIssue[] {
  const issues: MetaIssue[] = [];
  if (!isPlainObject(meta)) {
    return [issue("meta", "元数据必须是 JSON 对象", "error")];
  }

  checkNamedList(issues, meta, "propConfigs", "属性配置", "name", {
    requireLabel: true,
    requireType: true,
    keyHint: `每个属性必须写明 name（与 defineProps 中的属性名一致），例如 ${PROP_EXAMPLE}`
  });
  checkNamedList(issues, meta, "styleConfigs", "样式配置", "name", {
    requireLabel: true,
    requireType: true,
    keyHint: `每个样式项必须写明 name（CSS 属性名 camelCase），例如 { "name": "backgroundColor", "label": "背景色", "type": "color" }`
  });
  checkNamedList(issues, meta, "eventConfigs", "事件配置", "name", {
    requireLabel: true,
    requireType: false,
    keyHint: '每个事件必须写明 name（与 defineEmits 声明一致，如 "change"）'
  });
  checkNamedList(issues, meta, "methods", "方法配置", "name", {
    requireLabel: true,
    requireType: false,
    keyHint: '每个方法必须写明 name（与 defineExpose 暴露的名字一致，如 "focus"）'
  });
  checkNamedList(issues, meta, "slots", "插槽配置", "key", {
    requireLabel: true,
    requireType: false,
    keyHint: '每个插槽必须写明 key（与模板 <slot name="xxx"> 一致，默认插槽写 "default"）'
  });
  checkDropZones(issues, meta);
  checkDefaultSchema(issues, meta);
  checkPlatform(issues, meta);
  checkBoolean(issues, meta, "isContainer");
  checkBoolean(issues, meta, "ownedTable");

  return issues;
}

/** 汇总阻断级问题为一行提示（AI 校验步骤与编辑页共用） */
export function formatMetaIssues(issues: MetaIssue[], limit = 3): string {
  const errors = issues.filter(item => item.level === "error");
  if (!errors.length) return "";
  const text = errors.slice(0, limit).map(item => item.message).join("；");
  return errors.length > limit ? `${text}；等 ${errors.length} 项` : text;
}

/** 命名列表通用校验：必填名去重 + 标签/控件类型约束 */
function checkNamedList(
  issues: MetaIssue[],
  meta: Record<string, unknown>,
  listKey: string,
  label: string,
  keyField: "name" | "key",
  options: { requireLabel: boolean; requireType: boolean; keyHint: string }
): void {
  const value = meta[listKey];
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.push(issue(listKey, `${label}必须是数组`, "error"));
    return;
  }
  const seen = new Map<string, number>();
  value.forEach((item, index) => {
    const path = `${listKey}[${index}]`;
    if (!isPlainObject(item)) {
      issues.push(issue(path, `${label}第 ${index + 1} 项必须是对象`, "error"));
      return;
    }
    const key = item[keyField];
    if (!isNonEmptyString(key)) {
      issues.push(issue(`${path}.${keyField}`, `${label}第 ${index + 1} 项缺少 ${keyField}：${options.keyHint}`, "error"));
    } else {
      const previous = seen.get(key);
      if (previous !== undefined) {
        issues.push(issue(path, `${label}第 ${index + 1} 项与第 ${previous + 1} 项重名「${key}」`, "error"));
      } else {
        seen.set(key, index);
      }
    }
    if (options.requireLabel && !isNonEmptyString(item.label)) {
      issues.push(issue(`${path}.label`, `${label}第 ${index + 1} 项缺少 label（设计器面板显示的名称）`, "error"));
    }
    if (options.requireType) {
      const type = item.type;
      if (!isNonEmptyString(type)) {
        issues.push(issue(`${path}.type`, `${label}第 ${index + 1} 项缺少 type（控件类型，可用：${TYPE_HINT}）`, "error"));
      } else if (!isSupportedPropType(type)) {
        issues.push(
          issue(`${path}.type`, `${label}第 ${index + 1} 项 type「${type}」不是内置控件类型（可用：${TYPE_HINT}）`, "error")
        );
      }
    }
  });
}

/** 动态落区：key 必填且唯一，kind 取值受限 */
function checkDropZones(issues: MetaIssue[], meta: Record<string, unknown>): void {
  const value = meta.dropZones;
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.push(issue("dropZones", "dropZones 必须是数组", "error"));
    return;
  }
  const seen = new Map<string, number>();
  value.forEach((item, index) => {
    const path = `dropZones[${index}]`;
    if (!isPlainObject(item)) {
      issues.push(issue(path, `落区配置第 ${index + 1} 项必须是对象`, "error"));
      return;
    }
    const key = item.key;
    if (!isNonEmptyString(key)) {
      issues.push(
        issue(`${path}.key`, `落区配置第 ${index + 1} 项缺少 key（与模板 <SchemaDropZone zone="xxx"> 一致）`, "error")
      );
    } else {
      const previous = seen.get(key);
      if (previous !== undefined) {
        issues.push(issue(path, `落区配置第 ${index + 1} 项与第 ${previous + 1} 项重名「${key}」`, "error"));
      } else {
        seen.set(key, index);
      }
    }
    if (item.kind !== undefined && !["generic", "toolbar", "column"].includes(String(item.kind))) {
      issues.push(issue(`${path}.kind`, `落区配置第 ${index + 1} 项 kind 取值非法（可用：generic、toolbar、column）`, "error"));
    }
  });
}

/** 默认 Schema：必须是对象，props/slots 结构正确；明细容器需声明列 */
function checkDefaultSchema(issues: MetaIssue[], meta: Record<string, unknown>): void {
  const schema = meta.defaultSchema;
  if (schema === undefined) return;
  if (!isPlainObject(schema)) {
    issues.push(issue("defaultSchema", "defaultSchema 必须是对象", "error"));
    return;
  }
  const props = schema.props;
  if (props !== undefined && !isPlainObject(props)) {
    issues.push(issue("defaultSchema.props", "defaultSchema.props 必须是对象", "error"));
  }
  const slots = schema.slots;
  if (slots !== undefined && !isPlainObject(slots)) {
    issues.push(issue("defaultSchema.slots", "defaultSchema.slots 必须是对象", "error"));
  }
  if (meta.ownedTable === true) {
    const columns = isPlainObject(props) ? props.columns : undefined;
    if (!Array.isArray(columns) || columns.length === 0) {
      issues.push(
        issue(
          "defaultSchema.props.columns",
          'ownedTable=true 时应在 defaultSchema.props.columns 声明列（[{ "field": "字段", "label": "标签" }]），否则明细行列信息为空',
          "warning"
        )
      );
    }
  }
}

/** 平台取值校验 */
function checkPlatform(issues: MetaIssue[], meta: Record<string, unknown>): void {
  const platform = meta.platform;
  if (platform !== undefined) {
    const values = Array.isArray(platform) ? platform : [platform];
    const illegal = values.filter(item => !PLATFORM_VALUES.includes(String(item)));
    if (illegal.length) {
      issues.push(issue("platform", `platform 取值非法：${illegal.join("、")}（可用：${PLATFORM_VALUES.join("、")}）`, "error"));
    }
  }
  const respondsTo = meta.respondsTo;
  if (respondsTo !== undefined) {
    const values = Array.isArray(respondsTo) ? respondsTo : [respondsTo];
    const illegal = values.filter(item => !RESPONDS_TO_VALUES.includes(String(item)));
    if (illegal.length) {
      issues.push(
        issue("respondsTo", `respondsTo 取值非法：${illegal.join("、")}（可用：${RESPONDS_TO_VALUES.join("、")}）`, "error")
      );
    }
  }
}

/** 布尔字段校验 */
function checkBoolean(issues: MetaIssue[], meta: Record<string, unknown>, key: "isContainer" | "ownedTable"): void {
  const value = meta[key];
  if (value !== undefined && typeof value !== "boolean") {
    issues.push(issue(key, `${key} 必须是布尔值`, "error"));
  }
}

/** 可用的属性控件类型（文档集 + 内部注册，业务扩展物料可用 x- 前缀） */
const SUPPORTED_PROP_TYPES = new Set<string>([...PROP_ITEM_TYPES, ...PROP_ITEM_TYPES_INTERNAL]);

/** 是否内置控件类型（业务扩展物料可用 x- 前缀） */
function isSupportedPropType(type: string): boolean {
  return SUPPORTED_PROP_TYPES.has(type) || type.startsWith("x-");
}

function issue(path: string, message: string, level: MetaIssueLevel): MetaIssue {
  return { path, message, level };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
