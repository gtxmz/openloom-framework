import {
  CREATE_FORM_TITLE_DATE_FORMATS,
  CREATE_FORM_TITLE_VARIABLE_KEYS,
  isCreateFormTitleDateFormat,
  isCreateFormTitleVariableKey,
  renderTitleTemplate,
  type CreateFormTitleVariableKey
} from "@/components/designer/utils/createFormTitle";

// 片段 id 仅用于编辑器内部列表标识（存储值仍是字符串模板），本模块自增生成，
// 避免从 @/utils 桶导入时连带加载 sanitizeHtml（DOMPurify 在测试环境无 addHook）
let segmentSeq = 0;
const createSegmentId = (): string => `seg-${Date.now().toString(36)}-${(++segmentSeq).toString(36)}`;

export type CreateFormTitleSegmentType = "text" | "date" | CreateFormTitleVariableKey;

export interface CreateFormTitleSegment {
  id: string;
  type: CreateFormTitleSegmentType;
  /** 固定文本内容（仅 text 片段） */
  content?: string;
  /** 日期格式（仅 date 片段，取值见 CREATE_FORM_TITLE_DATE_FORMATS） */
  format?: string;
}

/** 日期片段默认格式（与业务单据号规则一致） */
export const DEFAULT_CREATE_FORM_TITLE_DATE_FORMAT = "yyyyMMdd";

/** 画布中最多存在一个的片段类型：三个业务变量均为单值，固定文本与日期可多次 */
export const CREATE_FORM_TITLE_SINGLETON_TYPES: CreateFormTitleSegmentType[] = [
  "businessName",
  "userName",
  "userRealName"
];

interface VariableMeta {
  label: string;
  tag: string;
  icon: string;
}

/** 变量面板元数据：按 key 清单穷举，新增变量漏配会在类型层报错 */
const VARIABLE_META: Record<CreateFormTitleVariableKey, VariableMeta> = {
  businessName: { label: "业务名称", tag: "业务", icon: "ep:briefcase" },
  userName: { label: "登录账号", tag: "账号", icon: "ep:user" },
  userRealName: { label: "用户姓名", tag: "姓名", icon: "ep:user" }
};

/** 拖拽面板元数据（固定文本 + 日期 + 全部业务变量） */
export const CREATE_FORM_TITLE_PALETTE: {
  type: CreateFormTitleSegmentType;
  label: string;
  tag: string;
  icon: string;
}[] = [
  { type: "text", label: "固定文本", tag: "文本", icon: "ep:document" },
  { type: "date", label: "日期", tag: "日期", icon: "ep:calendar" },
  ...CREATE_FORM_TITLE_VARIABLE_KEYS.map(key => ({ type: key, ...VARIABLE_META[key] }))
];

/** 编辑态预览的示例变量值（日期取当前时间） */
const PREVIEW_CONTEXT = { businessName: "客户", userName: "zhangsan", userRealName: "张三" };

/** 与运行时一致的占位语法 */
const PLACEHOLDER_PATTERN = /\{([^{}]+)\}/g;

/** 新建片段（拖拽克隆时使用） */
export const createCreateFormTitleSegment = (type: CreateFormTitleSegmentType): CreateFormTitleSegment => {
  const id = createSegmentId();
  if (type === "text") return { id, type, content: "" };
  if (type === "date") return { id, type, format: DEFAULT_CREATE_FORM_TITLE_DATE_FORMAT };
  return { id, type };
};

/**
 * 解析标题模板为片段：日期格式串拆成 date 片段，业务变量拆成变量片段，
 * 未知占位（如 {foo}）保留在文本片段中；相邻文本合并，空文本不产生片段。
 */
export const parseCreateFormTitle = (template: string): CreateFormTitleSegment[] => {
  const segments: CreateFormTitleSegment[] = [];
  let text = "";
  let lastIndex = 0;

  const flushText = () => {
    if (!text) return;
    segments.push({ id: createSegmentId(), type: "text", content: text });
    text = "";
  };

  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const index = match.index ?? 0;
    text += template.slice(lastIndex, index);
    const token = match[1];
    if (isCreateFormTitleDateFormat(token)) {
      flushText();
      segments.push({ id: createSegmentId(), type: "date", format: token });
    } else if (isCreateFormTitleVariableKey(token)) {
      flushText();
      segments.push({ id: createSegmentId(), type: token });
    } else {
      text += match[0];
    }
    lastIndex = index + match[0].length;
  }
  text += template.slice(lastIndex);
  flushText();
  return segments;
};

/** 片段序列化为标题模板（即 schema.props.createFormTitle 的存储值） */
export const serializeCreateFormTitle = (segments: CreateFormTitleSegment[]): string =>
  segments
    .map(segment => {
      if (segment.type === "text") return segment.content ?? "";
      if (segment.type === "date") {
        return `{${segment.format || DEFAULT_CREATE_FORM_TITLE_DATE_FORMAT}}`;
      }
      return `{${segment.type}}`;
    })
    .join("");

/** 编辑态预览：按示例变量值渲染最终标题，空模板回落默认标题 */
export const createFormTitleSegmentsToSample = (segments: CreateFormTitleSegment[]): string => {
  const rendered = renderTitleTemplate(serializeCreateFormTitle(segments).trim(), PREVIEW_CONTEXT).trim();
  return rendered || "新增业务数据";
};
