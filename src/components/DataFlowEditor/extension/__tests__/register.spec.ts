/**
 * registerDataFlowExtensions 注册校验单测。
 *
 * 该入口是 createOpenloomApp 启动期的 fail-fast 关闸：渲染键前缀、后端类型分段、重复注册、
 * 展示配置完整性、属性控件前缀与撞名必须在此刻拦截；同时钉住内置类型的映射口径
 * （builtin:* → df-*，未注册 biz → 通用渲染），保证图数据保存/渲染的类型转换稳定。
 *
 * 隔离策略：注册表挂在模块级单例上，每个用例前调用 resetDataFlowExtensionsForTest 清理。
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Component } from "vue";
import type { DataFlowNodeExtension } from "../../types/extension";
import {
  DATA_FLOW_GENERIC_RENDER_TYPE,
  getDataFlowLfType,
  getDataFlowNodeExtension,
  getDataFlowPropertyEditor,
  parseDataFlowRenderType,
  registerDataFlowExtensions,
  resetDataFlowExtensionsForTest,
  toDataFlowNodeType,
  toDataFlowRenderType
} from "../register";

/** 普通组件本体 */
const plainRenderer: Component = { name: "PlainNode", render: () => null };

/** 懒加载渲染器装载次数：注册阶段只做包装，不应触发装载 */
let loaderCalls = 0;

const lazyRenderer = () => {
  loaderCalls += 1;
  return Promise.resolve({ default: plainRenderer });
};

/** 最小可用节点扩展项 */
function buildNode(overrides: Partial<DataFlowNodeExtension> = {}): DataFlowNodeExtension {
  return {
    type: "df-x-hcmSample",
    nodeType: "biz:hcm:sample",
    config: { label: "示例节点", group: "process" },
    renderer: lazyRenderer,
    ...overrides
  };
}

beforeEach(() => {
  resetDataFlowExtensionsForTest();
  loaderCalls = 0;
});

describe("registerDataFlowExtensions 成功路径", () => {
  it("注册业务节点后按 nodeType 可反查渲染键与 LogicFlow 类型", () => {
    registerDataFlowExtensions({ nodes: [buildNode()] });
    expect(toDataFlowRenderType("biz:hcm:sample")).toBe("df-x-hcmSample");
    expect(getDataFlowLfType("biz:hcm:sample")).toBe("dataflow-df-x-hcmSample");
    expect(getDataFlowNodeExtension("df-x-hcmSample")?.config.label).toBe("示例节点");
    expect(toDataFlowNodeType("df-x-hcmSample")).toBe("biz:hcm:sample");
  });

  it("内置类型映射为 df- 渲染键，解析可逆", () => {
    expect(toDataFlowRenderType("builtin:dbRead")).toBe("df-dbRead");
    expect(getDataFlowLfType("builtin:setVar")).toBe("dataflow-df-setVar");
    expect(toDataFlowNodeType("df-pivot")).toBe("builtin:pivot");
    expect(parseDataFlowRenderType("dataflow-df-filter")).toBe("df-filter");
  });

  it("未注册的 biz 类型与未知 builtin 类型回退通用渲染键", () => {
    expect(toDataFlowRenderType("biz:other:unknown")).toBe(DATA_FLOW_GENERIC_RENDER_TYPE);
    expect(toDataFlowRenderType("builtin:notExist")).toBe(DATA_FLOW_GENERIC_RENDER_TYPE);
    expect(parseDataFlowRenderType("other-prefix")).toBeNull();
  });

  it("懒加载渲染器注册期不装载，仅包装", () => {
    registerDataFlowExtensions({ nodes: [buildNode()] });
    expect(loaderCalls).toBe(0);
  });

  it("renderer 缺省的节点允许注册（走通用节点渲染）", () => {
    registerDataFlowExtensions({ nodes: [buildNode({ renderer: undefined })] });
    expect(toDataFlowRenderType("biz:hcm:sample")).toBe("df-x-hcmSample");
  });

  it("属性控件注册后可查询", () => {
    registerDataFlowExtensions({ propertyEditors: [{ type: "x-myEditor", editor: plainRenderer }] });
    expect(getDataFlowPropertyEditor("x-myEditor")).toBe(plainRenderer);
  });
});

describe("registerDataFlowExtensions 失败路径", () => {
  it("渲染键缺少 df-x- 前缀拒绝注册", () => {
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ type: "df-hcmSample" })] })).toThrow(/df-x-/);
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ type: "df-x-" })] })).toThrow(/df-x-/);
  });

  it("nodeType 非 biz: 分段拒绝注册", () => {
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ nodeType: "builtin:dbRead" })] })).toThrow(/biz:/);
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ nodeType: "hcm:sample" })] })).toThrow(/biz:/);
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ nodeType: "biz:" })] })).toThrow(/biz:/);
  });

  it("渲染键或后端类型重复注册拒绝", () => {
    registerDataFlowExtensions({ nodes: [buildNode()] });
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ nodeType: "biz:hcm:other" })] })).toThrow(
      /已被注册/
    );
    expect(() => registerDataFlowExtensions({ nodes: [buildNode({ type: "df-x-other" })] })).toThrow(/已被/);
  });

  it("缺少 label 或分组非法拒绝注册", () => {
    expect(() =>
      registerDataFlowExtensions({ nodes: [buildNode({ config: { label: "", group: "process" } })] })
    ).toThrow(/config\.label/);
    expect(() =>
      registerDataFlowExtensions({
        nodes: [buildNode({ config: { label: "x", group: "bad" as unknown as DataFlowNodeExtension["config"]["group"] } })]
      })
    ).toThrow(/group/);
  });

  it("属性控件缺少 x- 前缀或重复注册拒绝", () => {
    expect(() =>
      registerDataFlowExtensions({ propertyEditors: [{ type: "myEditor", editor: plainRenderer }] })
    ).toThrow(/x-/);
    registerDataFlowExtensions({ propertyEditors: [{ type: "x-myEditor", editor: plainRenderer }] });
    expect(() =>
      registerDataFlowExtensions({ propertyEditors: [{ type: "x-myEditor", editor: plainRenderer }] })
    ).toThrow(/已被注册/);
  });
});
