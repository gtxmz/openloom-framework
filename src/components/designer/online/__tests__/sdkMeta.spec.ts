/**
 * 在线组件 SDK 元数据能力单测
 * <p>覆盖字典项取数与下拉选项归一（enable 过滤、name→label、parentId 透传）。</p>
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getItemListById = vi.fn();
const getItemListByCode = vi.fn();
vi.mock("@/api/index", () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock("@/api/modules/system/bizData", () => ({ bizDataApi: () => ({}) }));
vi.mock("@/api/modules/system/flow", () => ({ flowApi: () => ({}) }));
vi.mock("@/api/modules/system/dict", () => ({
  dyDictApi: () => ({ getItemListById, getItemListByCode })
}));
vi.mock("@/utils/message", () => ({ Message: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/fileContext", () => ({ buildFileContextHeaders: () => ({}), buildFileUrl: (url: string) => url }));
vi.mock("@/components/designer/materials/ai/useAiChatStream", () => ({ useAiChatStream: vi.fn() }));
vi.mock("@vant/area-data", () => ({
  areaList: { province_list: { "110000": "北京市" }, city_list: {}, county_list: {} }
}));

import { onlineComponentSdk } from "../sdk";

beforeEach(() => {
  getItemListById.mockReset();
  getItemListByCode.mockReset();
});

describe("sdk.meta 数据字典", () => {
  it("按 ID 取项：过滤停用项并归一为 label/value", async () => {
    getItemListById.mockResolvedValue({
      data: [
        { value: "1", name: "启用项", enable: true, parentId: null },
        { value: "2", name: "停用项", enable: false },
        { value: "3", name: "子项", enable: true, parentId: "1" }
      ]
    });
    const items = await onlineComponentSdk.meta.dict("dict-1");
    expect(getItemListById).toHaveBeenCalledWith("dict-1");
    expect(items).toEqual([
      { value: "1", label: "启用项", disable: false, parentId: null },
      { value: "3", label: "子项", disable: false, parentId: "1" }
    ]);
  });

  it("按编码取项，空返回归一为空数组", async () => {
    getItemListByCode.mockResolvedValue({ data: null });
    expect(await onlineComponentSdk.meta.dictByCode("flow_state")).toEqual([]);
    expect(getItemListByCode).toHaveBeenCalledWith("flow_state");
  });

  it("缺 name 时以 value 兜底为 label", async () => {
    getItemListById.mockResolvedValue({ data: [{ value: "A" }] });
    expect(await onlineComponentSdk.meta.dict("d")).toEqual([{ value: "A", label: "A", disable: false, parentId: null }]);
  });

  it("地区数据按需返回三级字典", async () => {
    const list = await onlineComponentSdk.meta.areaList();
    expect(list.province_list["110000"]).toBe("北京市");
  });
});
