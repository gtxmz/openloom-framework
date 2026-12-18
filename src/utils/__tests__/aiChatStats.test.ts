/**
 * AI对话生成统计格式化的单测。
 *
 * 覆盖 formatChatStats 的边界契约：无效耗时（undefined/0/负数）不显示、
 * 上游未回用量时降级只显示用时、completion_tokens=0 视为有效值参与速率计算。
 */
import { describe, expect, it } from "vitest";
import { formatChatStats } from "@/utils/aiChatStats";

describe("formatChatStats", () => {
  it("耗时与用量齐全时显示用时与平均速率（各保留1位小数）", () => {
    expect(formatChatStats(3200, { completion_tokens: 136, total_tokens: 200 })).toBe("用时 3.2s · 42.5 token/s");
  });

  it("耗时为空或非正数时不显示", () => {
    expect(formatChatStats(undefined, { completion_tokens: 136 })).toBeUndefined();
    expect(formatChatStats(0, { completion_tokens: 136 })).toBeUndefined();
  });

  it("上游未返回用量时降级只显示用时", () => {
    expect(formatChatStats(3200)).toBe("用时 3.2s");
    expect(formatChatStats(3200, { prompt_tokens: 64 })).toBe("用时 3.2s");
  });

  it("completion_tokens=0 是有效值（0.0 token/s 照常展示）", () => {
    expect(formatChatStats(2000, { completion_tokens: 0 })).toBe("用时 2.0s · 0.0 token/s");
  });

  it("速率按毫秒真实值换算（1.5s 生成 100 token）", () => {
    expect(formatChatStats(1500, { completion_tokens: 100 })).toBe("用时 1.5s · 66.7 token/s");
  });
});
