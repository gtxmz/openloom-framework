/**
 * 业务列表导出前端契约的单测。
 *
 * 覆盖任务化后的下载地址拼装（必须拼 API 基址、任务ID 编码、基址缺失时退化）与文件名生成；
 * 导出提交与进度轮询由调用方（列表渲染器/导出设置弹窗）组装，本文件只验证纯函数契约。
 * 纯函数，不依赖组件实例与 DOM。
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({ getEnv: vi.fn(() => "/api") }));

import { getEnv } from "@/config/env";
import { buildExportDownloadUrl, buildExportFileName } from "../bizExport";

describe("buildExportDownloadUrl", () => {
  it("拼 API 基址与任务ID（window.open 不经 axios，baseURL 不会自动补）", () => {
    expect(buildExportDownloadUrl("123")).toBe("/api/bizData/exportDownload?taskId=123");
  });

  it("任务ID 做 URL 编码", () => {
    expect(buildExportDownloadUrl("1 2")).toBe("/api/bizData/exportDownload?taskId=1%202");
  });

  it("基址缺失时退化为同源相对路径（不产生 undefined 前缀）", () => {
    vi.mocked(getEnv).mockImplementationOnce(() => undefined);
    expect(buildExportDownloadUrl("9")).toBe("/bizData/exportDownload?taskId=9");
  });
});

describe("buildExportFileName", () => {
  it("缺省名称回落为「数据」并带 14 位时间戳", () => {
    expect(buildExportFileName()).toMatch(/^数据_\d{14}\.xlsx$/);
  });

  it("非法文件名字符替换为下划线", () => {
    const name = buildExportFileName('订单/明细:*?"<>|');
    expect(name).not.toMatch(/[\\/:*?"<>|]/);
    expect(name.startsWith("订单_明细")).toBe(true);
    expect(name.endsWith(".xlsx")).toBe(true);
  });
});
