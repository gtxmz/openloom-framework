/**
 * 选表列候选解析单测：选表值三形态归一、会话缓存复用、失败剔除不缓存。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { metaColumns } = vi.hoisted(() => ({ metaColumns: vi.fn() }));

vi.mock("@/api/modules/system/dataFlow", () => ({
  dataFlow: () => ({ metaColumns })
}));

import { loadTableColumns, resolveTableColumns } from "../upstreamColumns";

describe("resolveTableColumns", () => {
  beforeEach(() => {
    metaColumns.mockReset();
  });

  it("对象、JSON 文本与纯字符串三形态均可解析列名", async () => {
    metaColumns.mockResolvedValue({ data: [{ name: "id" }, { name: "name" }] });
    await expect(resolveTableColumns("ds1", { catalog: null, schema: null, table: "t_obj" })).resolves.toEqual(["id", "name"]);
    await expect(resolveTableColumns("ds1", '{"table":"t_json"}')).resolves.toEqual(["id", "name"]);
    await expect(resolveTableColumns("ds1", "t_text")).resolves.toEqual(["id", "name"]);
    expect(metaColumns).toHaveBeenCalledTimes(3);
  });

  it("未选表返回空且不发请求", async () => {
    await expect(resolveTableColumns("ds1", "")).resolves.toEqual([]);
    await expect(resolveTableColumns("ds1", null)).resolves.toEqual([]);
    expect(metaColumns).not.toHaveBeenCalled();
  });

  it("同一会话内相同数据源与表复用缓存", async () => {
    metaColumns.mockResolvedValue({ data: [{ name: "c1" }] });
    await loadTableColumns("ds2", { table: "t_cache" });
    await loadTableColumns("ds2", { table: "t_cache" });
    expect(metaColumns).toHaveBeenCalledTimes(1);
  });

  it("加载失败返回空并剔除缓存（下次重新请求）", async () => {
    metaColumns.mockRejectedValueOnce(new Error("boom"));
    await expect(loadTableColumns("ds3", { table: "t_fail" })).resolves.toEqual([]);
    metaColumns.mockResolvedValueOnce({ data: [{ name: "ok" }] });
    await expect(loadTableColumns("ds3", { table: "t_fail" })).resolves.toEqual(["ok"]);
    expect(metaColumns).toHaveBeenCalledTimes(2);
  });
});
