/**
 * 事件上下文单一定义单测。
 *
 * 钉住三件事：
 * 1. 清单（编辑器说明/补全展示）与运行时注入同源同序，杜绝「写了不能用」；
 * 2. 页面级事件上下文必须带 api / callApi，不允许再出现 undefined；
 * 3. 业务视图 dataLoaded 的说明文字与实际能力一致。
 */
import { describe, expect, it, vi } from "vitest";
import {
  COMMON_EVENT_CONTEXT_PARAMS,
  PAGE_EVENT_COMPONENT_ID,
  ROW_EVENT_CONTEXT_PARAMS,
  createPageEventContext,
  getEventContextParams,
  resolveContextArgs
} from "../eventContext";
import { DATA_LOADED_DESCRIPTION } from "../../utils/pageEvents";

describe("事件上下文单一定义", () => {
  it("通用参数清单固定，且按声明顺序输出", () => {
    expect(COMMON_EVENT_CONTEXT_PARAMS.map(param => param.name)).toEqual([
      "formData",
      "componentId",
      "containerComponentId",
      "api",
      "callApi"
    ]);
    expect(COMMON_EVENT_CONTEXT_PARAMS.every(param => param.group === "common")).toBe(true);
  });

  it("行上下文参数不进入页面级清单", () => {
    expect(getEventContextParams()).toEqual(COMMON_EVENT_CONTEXT_PARAMS);
    expect(getEventContextParams({ includeRowContext: true })).toEqual([
      ...COMMON_EVENT_CONTEXT_PARAMS,
      ...ROW_EVENT_CONTEXT_PARAMS
    ]);
  });

  it("页面级上下文注入集合与展示集合严格相等（不含行参数）", () => {
    const pageContext = createPageEventContext({
      formData: {},
      componentAPI: {} as any,
      callApi: vi.fn()
    });

    expect(resolveContextArgs(pageContext).names).toEqual(getEventContextParams().map(param => param.name));
  });

  it("组件上下文默认注入行参数，与组件事件展示集合一致", () => {
    const componentContext = { formData: {}, row: { a: 1 } };

    expect(resolveContextArgs(componentContext).names).toEqual(
      getEventContextParams({ includeRowContext: true }).map(param => param.name)
    );
  });

  it("按参数名注入实际值，formData/componentId 有兜底", () => {
    const api = { setVisible: vi.fn() } as any;
    const callApi = vi.fn();
    const args = resolveContextArgs({ componentAPI: api, callApi });

    expect(args.values[args.names.indexOf("formData")]).toEqual({});
    expect(args.values[args.names.indexOf("componentId")]).toBe("");
    expect(args.values[args.names.indexOf("api")]).toBe(api);
    expect(args.values[args.names.indexOf("callApi")]).toBe(callApi);
  });
});

describe("页面级事件上下文", () => {
  it("api / callApi 必填注入，componentId 固定为页面标识", () => {
    const api = { setVisible: vi.fn() } as any;
    const callApi = vi.fn();
    const formData = { error_msg: "x" };

    const context = createPageEventContext({ formData, componentAPI: api, callApi });

    expect(context.formData).toBe(formData);
    expect(context.componentId).toBe(PAGE_EVENT_COMPONENT_ID);
    expect(context.componentAPI).toBe(api);
    expect(context.callApi).toBe(callApi);
    expect(context.rowContextAvailable).toBe(false);
  });

  it("注入后 api.setVisible 可直接调用", () => {
    const api = { setVisible: vi.fn() } as any;
    const context = createPageEventContext({ formData: {}, componentAPI: api, callApi: vi.fn() });
    const { names, values } = resolveContextArgs(context);
    const injectedApi = values[names.indexOf("api")];

    injectedApi.setVisible("comp-1", true);
    expect(api.setVisible).toHaveBeenCalledWith("comp-1", true);
  });
});

describe("业务视图 dataLoaded 说明", () => {
  it("不再声明「不提供 api / callApi」", () => {
    expect(DATA_LOADED_DESCRIPTION).not.toContain("不提供 api");
    expect(DATA_LOADED_DESCRIPTION).toContain("api");
    expect(DATA_LOADED_DESCRIPTION).toContain("callApi");
  });
});
