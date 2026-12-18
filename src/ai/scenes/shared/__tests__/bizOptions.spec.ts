/**
 * 业务候选查询单测（queryOptions 工具的数据层）。
 *
 * 钉住三条契约：查询方案必须由业务主模型推导并回传 snapshot.modelId（模型要靠它写 queryPlanModelId）、
 * 视图的落库值是 {code, version} 而不是名称或 id、接口失败只返回可读 error 不向上抛
 * （网络问题不能中断生成，模型应留空而不是编造）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDataModelList: vi.fn(),
  getViewList: vi.fn(),
  getModelPlans: vi.fn(),
  getAll: vi.fn(),
  getItemListById: vi.fn(),
  loadBusinessList: vi.fn(),
  loadBizWorkflowOptions: vi.fn(),
  loadBizTableFields: vi.fn()
}));

vi.mock("@/api/modules/system/bizDesign", () => ({
  bizDesignApi: () => ({ getDataModelList: mocks.getDataModelList, getViewList: mocks.getViewList })
}));
vi.mock("@/api/modules/system/bizQueryPlan", () => ({
  bizQueryPlanApi: () => ({ getModelPlans: mocks.getModelPlans })
}));
vi.mock("@/api/modules/system/dict", () => ({
  dyDictApi: () => ({ getAll: mocks.getAll, getItemListById: mocks.getItemListById })
}));
vi.mock("@/components/designer/panels/propEditors/bizSelectShared", () => ({
  loadBusinessList: mocks.loadBusinessList,
  loadBizWorkflowOptions: mocks.loadBizWorkflowOptions
}));
vi.mock("@/components/designer/panels/propEditors/useBizTableFields", () => ({
  BIZ_BUILTIN_FIELDS: [{ label: "记录ID", value: "id" }],
  UNFILTERABLE_BUILTIN_KEYS: new Set(["id"]),
  loadBizTableFields: mocks.loadBizTableFields
}));

import { queryComponentOptions, queryOptionValues } from "../bizOptions";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("queryComponentOptions", () => {
  it("查询方案按业务主模型查询，并回传 snapshot.modelId", async () => {
    mocks.getDataModelList.mockResolvedValue({
      data: [
        { id: "m-sub", name: "设备明细", code: "dev_item", modelType: "sub" },
        { id: "m-main", name: "设备台账", code: "dev", modelType: "main" }
      ]
    });
    mocks.getModelPlans.mockResolvedValue({
      data: [
        { id: "p-list", name: "列表方案", mode: "MODEL", enabled: true, scene: "LIST", modelId: "m-main" },
        { id: "p-export", name: "导出方案", mode: "SCRIPT", enabled: true, scene: "EXPORT", modelId: "m-main" }
      ]
    });

    const result = await queryComponentOptions({ kind: "queryPlan", businessId: "b1", scene: "LIST" });

    expect(mocks.getDataModelList).toHaveBeenCalledWith("b1");
    expect(mocks.getModelPlans).toHaveBeenCalledWith({ modelId: "m-main" });
    expect(result.snapshot?.modelId).toBe("m-main");
    expect(result.items.map(item => item.value)).toEqual(["p-list"]);
    expect(result.items[0].label).toContain("模型直查");
  });

  it("显式指定的模型不属于该业务时直接报错", async () => {
    mocks.getDataModelList.mockResolvedValue({ data: [{ id: "m-main", modelType: "main" }] });
    const result = await queryComponentOptions({ kind: "queryPlan", businessId: "b1", modelId: "m-other" });
    expect(result.error).toContain("不属于业务");
    expect(mocks.getModelPlans).not.toHaveBeenCalled();
  });

  it("视图候选的 value 是 {code, version}", async () => {
    mocks.getViewList.mockResolvedValue({
      data: [{ id: "v1", name: "设备详情", type: "pc", code: "dev_detail", version: 2, enable: true }]
    });
    const result = await queryComponentOptions({ kind: "view", businessId: "b1" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].value).toEqual({ code: "dev_detail", version: 2 });
  });

  it("缺少 businessId 时返回可读错误，不发起请求", async () => {
    const result = await queryComponentOptions({ kind: "workflow" });
    expect(result.error).toContain("businessId");
    expect(mocks.loadBizWorkflowOptions).not.toHaveBeenCalled();
  });

  it("接口失败转成 error 不抛出", async () => {
    mocks.getDataModelList.mockResolvedValue({ data: [{ id: "m-main", modelType: "main" }] });
    mocks.getModelPlans.mockRejectedValue(new Error("HTTP 500"));
    const result = await queryComponentOptions({ kind: "queryPlan", businessId: "b1" });
    expect(result.items).toEqual([]);
    expect(result.error).toContain("查询查询方案候选失败");
    expect(result.error).toContain("HTTP 500");
  });

  it("按 limit 截断并给出说明，queryOptionValues 返回全量", async () => {
    mocks.loadBusinessList.mockResolvedValue([
      { id: "b1", name: "设备台账", enable: true },
      { id: "b2", name: "设备维修", enable: true },
      { id: "b3", name: "备件库存", enable: true }
    ]);

    const limited = await queryComponentOptions({ kind: "business", limit: 2 });
    expect(limited.items).toHaveLength(2);
    expect(limited.truncated).toContain("共 3 项");

    const filtered = await queryComponentOptions({ kind: "business", keyword: "设备" });
    expect(filtered.items.map(item => item.value)).toEqual(["b1", "b2"]);

    const full = await queryOptionValues({ kind: "business", limit: 2 });
    expect(full.items).toHaveLength(3);
    expect(full.truncated).toBeUndefined();
  });
});
