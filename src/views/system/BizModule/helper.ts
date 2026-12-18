import { generateUUID } from "@/utils";
import dayjs from "dayjs";

/** 日期片段可选格式 */
export const DATE_FORMATS = ["yyyy", "yyyy-MM", "yyyy-MM-dd", "yyyyMM", "yyyyMMdd"];

/** 流水号片段最小长度 */
export const SERIAL_MIN_LENGTH = 3;

/** 新建片段（拖拽克隆时使用），按类型赋予默认值 */
export const createSegment = (type: BillNoSegmentType): BillNoSegment => {
  const id = generateUUID();
  if (type === "text") return { id, type, content: "" };
  if (type === "date") return { id, type, format: "yyyyMMdd" };
  return { id, type, length: 4 };
};

/**
 * 将单据号规则片段序列化为展示文本
 * 示例：CG-{yyyyMMdd}-{4位流水}
 */
export const billNoRuleToString = (segments?: BillNoSegment[]): string => {
  if (!segments?.length) return "--";
  return segments
    .map(segment => {
      if (segment.type === "text") return segment.content ?? "";
      if (segment.type === "date") return `{${segment.format ?? ""}}`;
      return `{${segment.length ?? 4}位流水}`;
    })
    .join("");
};

/**
 * 将单据号规则片段渲染为最终单据号示例
 * 日期片段取当前日期，流水号以 1 补齐位数
 * 示例：XS-20260727-0001
 */
export const billNoRuleToSample = (segments?: BillNoSegment[]): string => {
  if (!segments?.length) return "--";
  return segments
    .map(segment => {
      if (segment.type === "text") return segment.content ?? "";
      if (segment.type === "date") {
        // yyyy-MM-dd 风格转为 dayjs 的 YYYY-MM-DD 风格
        const format = (segment.format ?? "").replace(/yyyy/g, "YYYY").replace(/dd/g, "DD");
        return dayjs().format(format);
      }
      return String(1).padStart(segment.length ?? 4, "0");
    })
    .join("");
};

/** 新建流程标题规则片段（拖拽克隆时使用），按类型赋予默认值 */
export const createFlowTitleSegment = (type: FlowTitleSegmentType): FlowTitleSegment => {
  const id = generateUUID();
  if (type === "text") return { id, type, content: "" };
  if (type === "date") return { id, type, format: "yyyyMMdd" };
  return { id, type };
};

/** 动态占位段展示文案：运行发起时才有值，展示/预览统一用占位形式 */
const FLOW_TITLE_SEGMENT_PLACEHOLDER: Record<"moduleName" | "businessName" | "submitter", string> = {
  moduleName: "[模块名]",
  businessName: "[业务名]",
  submitter: "[提交人]"
};

/**
 * 将流程标题规则片段序列化为展示文本
 * 示例：[模块名]-[业务名]-[提交人]-{yyyyMMdd}；未配置时表示沿用默认拼接
 */
export const flowTitleRuleToString = (segments?: FlowTitleSegment[]): string => {
  if (!segments?.length) return "默认规则";
  return segments
    .map(segment => {
      if (segment.type === "text") return segment.content ?? "";
      if (segment.type === "date") return `{${segment.format ?? ""}}`;
      return FLOW_TITLE_SEGMENT_PLACEHOLDER[segment.type];
    })
    .join("");
};

/**
 * 将流程标题规则片段渲染为最终标题示例
 * 日期片段取当前日期；模块名 / 业务名 / 提交人发起时才有值，以占位形式展示
 * 示例：[模块名]-[业务名]-20260727
 */
export const flowTitleRuleToSample = (segments?: FlowTitleSegment[]): string => {
  if (!segments?.length) return "默认规则";
  return segments
    .map(segment => {
      if (segment.type === "text") return segment.content ?? "";
      if (segment.type === "date") {
        // yyyy-MM-dd 风格转为 dayjs 的 YYYY-MM-DD 风格
        const format = (segment.format ?? "").replace(/yyyy/g, "YYYY").replace(/dd/g, "DD");
        return dayjs().format(format);
      }
      return FLOW_TITLE_SEGMENT_PLACEHOLDER[segment.type];
    })
    .join("");
};
