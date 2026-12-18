/**
 * 流程中心查询参数构造的单测。
 *
 * 锁定与 PC 事宜详情页一致的查询口径：5 事宜分派、状态参数名差异（任务=instanceState、
 * 抄送/实例=state）、我的请求状态数组化、操作时间仅已办、空值不提交、moduleId 永不提交。
 */
import { describe, expect, it, vi } from "vitest";

// 纯构造函数不涉网络：屏蔽 API 模块，避免测试进程加载 axios 实例与浏览器指纹（window 依赖）
vi.mock("@/api/modules/system/flow", () => ({ flowApi: () => ({}) }));

import { buildFlowCenterPageRequest, flowCenterRowDraft } from "@/utils/flowCenterQuery";

const PAGE = { pageNum: 2, pageSize: 20 };

describe("buildFlowCenterPageRequest", () => {
  it("待办：taskPage + state=PENDING，状态筛选走 instanceState", () => {
    const { api, params } = buildFlowCenterPageRequest("todo", PAGE, { state: "RUNNING" });
    expect(api).toBe("taskPage");
    expect(params).toEqual({ pageNum: 2, pageSize: 20, state: "PENDING", instanceState: "RUNNING" });
  });

  it("已办：taskPage + state=DONE，携带 instanceState 与操作时间", () => {
    const { api, params } = buildFlowCenterPageRequest("done", PAGE, {
      state: "APPROVED",
      operateDateRange: ["2026-01-01", "2026-01-31"]
    });
    expect(api).toBe("taskPage");
    expect(params).toEqual({
      pageNum: 2,
      pageSize: 20,
      state: "DONE",
      instanceState: "APPROVED",
      operateDateRange: ["2026-01-01", "2026-01-31"]
    });
  });

  it("超时：taskPage + overdue=true，同样携带 instanceState", () => {
    const { api, params } = buildFlowCenterPageRequest("overdue", PAGE, { state: "RUNNING" });
    expect(api).toBe("taskPage");
    expect(params).toEqual({ pageNum: 2, pageSize: 20, overdue: true, instanceState: "RUNNING" });
  });

  it("抄送：ccPage + 单值 state", () => {
    const { api, params } = buildFlowCenterPageRequest("cc", PAGE, { state: "RUNNING" });
    expect(api).toBe("ccPage");
    expect(params).toEqual({ pageNum: 2, pageSize: 20, state: "RUNNING" });
  });

  it("我的请求：instancePage + state 数组化", () => {
    const { api, params } = buildFlowCenterPageRequest("mine", PAGE, { state: "REJECTED" });
    expect(api).toBe("instancePage");
    expect(params).toEqual({ pageNum: 2, pageSize: 20, state: ["REJECTED"] });
  });

  it("未选状态时不提交状态键（区分任务接口/抄送接口）", () => {
    expect(buildFlowCenterPageRequest("todo", PAGE).params).toEqual({ pageNum: 2, pageSize: 20, state: "PENDING" });
    expect(buildFlowCenterPageRequest("done", PAGE).params).toEqual({ pageNum: 2, pageSize: 20, state: "DONE" });
    expect(buildFlowCenterPageRequest("overdue", PAGE).params).toEqual({ pageNum: 2, pageSize: 20, overdue: true });
    expect(buildFlowCenterPageRequest("cc", PAGE).params).toEqual({ pageNum: 2, pageSize: 20 });
    expect(buildFlowCenterPageRequest("mine", PAGE).params).toEqual({ pageNum: 2, pageSize: 20 });
  });

  it("空串与空/残缺日期数组视为未填，不提交键", () => {
    const { params } = buildFlowCenterPageRequest("cc", PAGE, {
      keyword: "",
      businessId: "",
      workflowId: "",
      currentNodeNames: "",
      startDateRange: [],
      receiveDateRange: ["2026-01-01", ""],
      operateDateRange: null as any,
      state: ""
    });
    expect(params).toEqual({ pageNum: 2, pageSize: 20 });
  });

  it("moduleId 只收窄业务下拉，永不提交", () => {
    const { params } = buildFlowCenterPageRequest("todo", PAGE, { moduleId: "9001", businessId: "1001" });
    expect(params).not.toHaveProperty("moduleId");
    expect(params.businessId).toBe("1001");
  });

  it("操作时间仅已办提交（其他事宜即使带值也丢弃）", () => {
    const operateDateRange = ["2026-01-01", "2026-01-31"];
    (["todo", "cc", "overdue", "mine"] as const).forEach(tab => {
      expect(buildFlowCenterPageRequest(tab, PAGE, { operateDateRange }).params).not.toHaveProperty("operateDateRange");
    });
  });

  it("公共筛选条件原样透传到全部事宜", () => {
    const filter = {
      keyword: "报销",
      businessId: "1001",
      workflowId: "2001",
      currentNodeNames: "部门经理",
      startDateRange: ["2026-01-01", "2026-01-31"],
      receiveDateRange: ["2026-02-01", "2026-02-28"]
    };
    (["todo", "done", "cc", "overdue", "mine"] as const).forEach(tab => {
      const { params } = buildFlowCenterPageRequest(tab, PAGE, filter);
      expect(params.keyword).toBe("报销");
      expect(params.businessId).toBe("1001");
      expect(params.workflowId).toBe("2001");
      expect(params.currentNodeNames).toBe("部门经理");
      expect(params.startDateRange).toEqual(["2026-01-01", "2026-01-31"]);
      expect(params.receiveDateRange).toEqual(["2026-02-01", "2026-02-28"]);
    });
  });
});

describe("flowCenterRowDraft", () => {
  it("任务行按 instanceState 标注草稿", () => {
    expect(flowCenterRowDraft("todo", { instanceState: "DRAFT" })).toBe(true);
    expect(flowCenterRowDraft("overdue", { instanceState: "DRAFT" })).toBe(true);
    expect(flowCenterRowDraft("todo", { instanceState: "RUNNING" })).toBe(false);
    expect(flowCenterRowDraft("todo", {})).toBe(false);
  });

  it("非任务事宜不标草稿（行结构不含 instanceState）", () => {
    expect(flowCenterRowDraft("cc", { instanceState: "DRAFT" })).toBe(false);
    expect(flowCenterRowDraft("mine", { instanceState: "DRAFT" })).toBe(false);
    expect(flowCenterRowDraft("done", { instanceState: "DRAFT" })).toBe(false);
  });
});
