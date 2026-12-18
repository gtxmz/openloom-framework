/**
 * 流程记录（处理意见）纯逻辑单测。
 *
 * 锁定 PC 与移动端共用的记录整形口径：姓名/部门回退、接收人配对、
 * 仅任务完成类动作展示待办停留、富文本判定与空意见判定。
 */
import { describe, expect, it, vi } from "vitest";
import {
  DURATION_ACTIONS,
  formatFlowDuration,
  isRichRecordComment,
  normalizeFlowComment,
  toFlowRecordItem
} from "@/utils/flowRecord";

// sanitizeHtml 首次加载即注册 DOMPurify 钩子（浏览器环境），Node 单测下用透传替身
vi.mock("@/utils/sanitizeHtml", () => ({
  sanitizeHtml: (html?: string | null) => html ?? ""
}));

/** 构造后端记录行 */
function record(overrides: Partial<FlowRecord> = {}): FlowRecord {
  return { id: "r1", action: "approve", actionLabel: "同意", createTime: "2026-10-01 10:00:00", ...overrides };
}

describe("formatFlowDuration", () => {
  const MINUTE = 60_000;

  it("不足 1 分钟与分钟级", () => {
    expect(formatFlowDuration(30_000)).toBe("不足1分钟");
    expect(formatFlowDuration(MINUTE)).toBe("1分钟");
    expect(formatFlowDuration(MINUTE * 59)).toBe("59分钟");
  });

  it("天/小时/分钟逐级拼接", () => {
    expect(formatFlowDuration(MINUTE * 60)).toBe("1小时");
    expect(formatFlowDuration(MINUTE * (60 * 2 + 5))).toBe("2小时5分钟");
    expect(formatFlowDuration(MINUTE * (1440 * 3 + 60 + 30))).toBe("3天1小时30分钟");
  });
});

describe("isRichRecordComment", () => {
  it("含常见富文本标签判为富文本", () => {
    expect(isRichRecordComment("<p>同意</p>")).toBe(true);
    expect(isRichRecordComment("第一行<br>第二行")).toBe(true);
    expect(isRichRecordComment('<img src="/x.png">')).toBe(true);
  });

  it("纯文本与空值判为非富文本", () => {
    expect(isRichRecordComment("同意")).toBe(false);
    expect(isRichRecordComment("")).toBe(false);
    expect(isRichRecordComment(null)).toBe(false);
  });
});

describe("normalizeFlowComment", () => {
  it("空白与空富文本返回 undefined，含媒体视为已填", () => {
    expect(normalizeFlowComment("")).toBeUndefined();
    expect(normalizeFlowComment("   ")).toBeUndefined();
    expect(normalizeFlowComment("<p><br></p>")).toBeUndefined();
    expect(normalizeFlowComment("<p>&nbsp;</p>")).toBeUndefined();
    expect(normalizeFlowComment('<p><img src="/a.png"></p>')).toBe('<p><img src="/a.png"></p>');
  });

  it("有文字时原样返回", () => {
    expect(normalizeFlowComment(" 同意 ")).toBe("同意");
  });
});

describe("toFlowRecordItem", () => {
  it("姓名缺省为系统、部门与节点标签整形", () => {
    const item = toFlowRecordItem(record({ nodeName: "部门经理审批" }));
    expect(item.userName).toBe("系统");
    expect(item.operatorDept).toBe("");
    expect(item.tagText).toBe("部门经理审批 / 同意");
  });

  it("操作人姓名与部门优先取后端字段", () => {
    const item = toFlowRecordItem(record({ operatorId: "u1", operatorName: "张三", operatorDept: "综合部" }));
    expect(item).toMatchObject({ operatorId: "u1", userName: "张三", operatorDept: "综合部" });
  });

  it("无节点名时标签只保留动作", () => {
    expect(toFlowRecordItem(record()).tagText).toBe("同意");
  });

  it("接收人按 targetIds/targetNames 一一配对", () => {
    const item = toFlowRecordItem(record({ targetIds: ["u1", "u2"], targetNames: ["张三", "李四"] }));
    expect(item.targets).toEqual([
      { id: "u1", name: "张三" },
      { id: "u2", name: "李四" }
    ]);
    // 只有姓名时 id 为空串
    expect(toFlowRecordItem(record({ targetNames: ["王五"] })).targets).toEqual([{ id: "", name: "王五" }]);
  });

  it("仅任务完成类动作展示待办停留", () => {
    const approve = toFlowRecordItem(record({ action: "approve", durationMillis: 90_000 }));
    expect(approve.duration).toBe("1分钟");
    expect(DURATION_ACTIONS.has("approve")).toBe(true);

    const cc = toFlowRecordItem(record({ action: "cc", durationMillis: 90_000 }));
    expect(cc.duration).toBe("");
    // 缺时长不展示
    expect(toFlowRecordItem(record({ action: "approve" })).duration).toBe("");
  });

  it("意见整形：富文本标记与消毒后的 HTML", () => {
    const item = toFlowRecordItem(record({ comment: "<p>已核对</p>" }));
    expect(item.richComment).toBe(true);
    expect(item.commentHtml).toContain("已核对");

    const plain = toFlowRecordItem(record({ comment: "已核对" }));
    expect(plain.richComment).toBe(false);
    expect(plain.commentHtml).toBe("已核对");
    expect(toFlowRecordItem(record()).commentHtml).toBe("");
  });
});
