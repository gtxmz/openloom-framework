import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getBoundPrintTemplates: vi.fn(),
  getPrintTemplateList: vi.fn()
}));

vi.mock("@/api/modules/system/bizDesign", () => ({
  bizDesignApi: () => api
}));

import { loadPrintTemplates } from "../printTemplateDiscovery";

/** 构造模板行（只关心标识与启用状态） */
const template = (id: string, enable?: boolean) =>
  ({ id, code: id, name: id, enable }) as unknown as BizPrintTemplate;

describe("打印模板匹配", () => {
  beforeEach(() => {
    api.getBoundPrintTemplates.mockReset();
    api.getPrintTemplateList.mockReset();
  });

  it("节点命中时不再查询工作流与业务", async () => {
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [template("node")] });
    const list = await loadPrintTemplates({ businessId: "b1", workflowId: "w1", nodeId: "n1" });
    expect(list.map(item => item.id)).toEqual(["node"]);
    expect(api.getBoundPrintTemplates).toHaveBeenCalledWith("NODE", "w1:n1");
    expect(api.getPrintTemplateList).not.toHaveBeenCalled();
  });

  it("节点未绑定回退工作流级", async () => {
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [] });
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [template("flow")] });
    const list = await loadPrintTemplates({ businessId: "b1", workflowId: "w1", nodeId: "n1" });
    expect(list.map(item => item.id)).toEqual(["flow"]);
    expect(api.getBoundPrintTemplates).toHaveBeenLastCalledWith("FLOW", "w1");
    expect(api.getPrintTemplateList).not.toHaveBeenCalled();
  });

  it("流程未绑定回退业务全部启用模板", async () => {
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [] });
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [] });
    api.getPrintTemplateList.mockResolvedValueOnce({ data: [template("a"), template("b", false)] });
    const list = await loadPrintTemplates({ businessId: "b1", workflowId: "w1", nodeId: "n1" });
    expect(list.map(item => item.id)).toEqual(["a"]);
  });

  it("停用模板不参与匹配也不阻断回退", async () => {
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [template("disabled", false)] });
    api.getBoundPrintTemplates.mockResolvedValueOnce({ data: [template("flow")] });
    const list = await loadPrintTemplates({ businessId: "b1", workflowId: "w1", nodeId: "n1" });
    expect(list.map(item => item.id)).toEqual(["flow"]);
  });

  it("没有业务 ID 时不发请求", async () => {
    expect(await loadPrintTemplates({ businessId: "" })).toEqual([]);
    expect(api.getBoundPrintTemplates).not.toHaveBeenCalled();
    expect(api.getPrintTemplateList).not.toHaveBeenCalled();
  });
});
