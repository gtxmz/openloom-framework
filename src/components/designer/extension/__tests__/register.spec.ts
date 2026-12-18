/**
 * registerDesignerExtensions 注册校验单测。
 *
 * 该入口是 createOpenloomApp 启动期的 fail-fast 关闸：type 前缀、覆盖冲突、半注册、
 * 属性控件引用、运行时状态响应声明（respondsTo）五类违规必须在此刻拦截，否则问题会漂移到
 * 画布占位符或运行期报错。
 * 本文件逐条钉住这些校验的错误路径，同时钉住成功路径的落表形态
 * （物料入 componentRegistry、懒加载函数被包装为异步组件、模型绑定规则两级查询）。
 *
 * 隔离策略：register.ts 的校验状态全部挂在模块级单例上（componentRegistry /
 * propEditorRegistry / customRenderers / customModelBindings / registeredCustomTypes），
 * 故每个用例前 vi.resetModules()，用例内再动态 import 重建一整张模块图——
 * 被测函数与断言用的注册表来自同一批全新单例，用例之间零串扰，type 名无需错开。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Component } from "vue";
import type { ComponentConfigModel } from "../../types/component";
import type { DesignerComponentExtension, DesignerRendererInput } from "../../types/extension";
import type { ModelBindingRule } from "../../types/modelTypeMapping";

/** 普通组件本体（非懒加载函数形态），用于断言「组件本体原样返回」 */
const plainRenderer: Component = { name: "PlainRenderer", render: () => null };

/** 懒加载渲染器被实际装载的次数：注册阶段只做包装，不应触发装载 */
let pcLoaderCalls = 0;

/** 懒加载渲染器（推荐形态），断言包装结果时配合 pcLoaderCalls 验证「懒」 */
const pcLoader: DesignerRendererInput = () => {
  pcLoaderCalls += 1;
  return Promise.resolve({ default: plainRenderer });
};

/** 最小可用组件配置：其余字段与本文件覆盖的校验无关，仅保证类型合法 */
function buildConfig(type: string, overrides: Partial<ComponentConfigModel> = {}): ComponentConfigModel {
  return {
    type,
    label: `测试组件-${type}`,
    groupName: "业务组件",
    icon: "Setting",
    defaultSchema: { type, props: {} },
    propConfigs: [],
    ...overrides
  };
}

/** 默认携带 PC 懒加载渲染器的组件项，按用例需要覆写 renderer / config 等字段 */
function buildItem(type: string, overrides: Partial<DesignerComponentExtension> = {}): DesignerComponentExtension {
  return { config: buildConfig(type), renderer: pcLoader, ...overrides };
}

/**
 * vi.resetModules 后重建的模块图视图。
 * 先动态 import register.ts 触发整张图落缓存，随后同一缓存内的注册表即被测函数使用的实例。
 */
async function loadGraph() {
  const register = await import("../register");
  const componentsRegistry = await import("../../components/registry");
  const renderers = await import("../customRenderers");
  const modelTypeMapping = await import("../../types/modelTypeMapping");
  const propEditorsRegistry = await import("../../panels/propEditors/registry");
  return {
    register,
    componentRegistry: componentsRegistry.componentRegistry,
    getCustomRenderer: renderers.getCustomRenderer,
    getModelBindingRule: modelTypeMapping.getModelBindingRule,
    propEditorRegistry: propEditorsRegistry.propEditorRegistry
  };
}

beforeEach(() => {
  pcLoaderCalls = 0;
  vi.resetModules();
});

describe("type 前缀校验（组件与属性控件共用 x- 前缀）", () => {
  it("组件 type 缺少 x- 前缀时抛错", async () => {
    const { register } = await loadGraph();
    expect(() => register.registerDesignerExtensions({ components: [buildItem("myWidget")] })).toThrow(
      /自定义设计器组件 type "myWidget" 不合法：必须以 "x-" 为前缀/
    );
  });

  it('组件 type 仅为 "x-"（前缀后无名称）时抛错', async () => {
    const { register } = await loadGraph();
    expect(() => register.registerDesignerExtensions({ components: [buildItem("x-")] })).toThrow(/前缀后有名称/);
  });

  it("属性编辑控件 type 缺少 x- 前缀时抛错", async () => {
    const { register } = await loadGraph();
    expect(() =>
      register.registerDesignerExtensions({ propEditors: [{ type: "customEditor", editor: plainRenderer }] })
    ).toThrow(/自定义属性编辑控件 type "customEditor" 不合法：必须以 "x-" 为前缀/);
  });

  it('属性编辑控件 type 仅为 "x-" 时同样抛错', async () => {
    const { register } = await loadGraph();
    expect(() =>
      register.registerDesignerExtensions({ propEditors: [{ type: "x-", editor: plainRenderer }] })
    ).toThrow(/前缀后有名称/);
  });
});

describe("属性编辑控件重复注册", () => {
  it("同一 payload 内两条同 type 时第二条抛错", async () => {
    const { register, propEditorRegistry } = await loadGraph();
    expect(() =>
      register.registerDesignerExtensions({
        propEditors: [
          { type: "x-dup-editor", editor: plainRenderer },
          { type: "x-dup-editor", editor: plainRenderer }
        ]
      })
    ).toThrow(/自定义属性编辑控件 "x-dup-editor" 已被注册，禁止覆盖/);
    // fail-fast 前第一条已入表（注册过程不做回滚，只保证不再继续）
    expect(propEditorRegistry.has("x-dup-editor")).toBe(true);
  });

  it("先注册后再次注册同 type 时抛错", async () => {
    const { register } = await loadGraph();
    register.registerDesignerExtensions({ propEditors: [{ type: "x-dup-editor", editor: plainRenderer }] });
    expect(() =>
      register.registerDesignerExtensions({ propEditors: [{ type: "x-dup-editor", editor: plainRenderer }] })
    ).toThrow(/已被注册，禁止覆盖/);
  });
});

describe("自定义组件重复注册", () => {
  it("同一 payload 内两个组件 type 相同时第二个抛错", async () => {
    const { register } = await loadGraph();
    expect(() =>
      register.registerDesignerExtensions({
        components: [buildItem("x-dup-widget"), buildItem("x-dup-widget")]
      })
    ).toThrow(/自定义组件 "x-dup-widget" 已被注册，禁止重复注册\/覆盖/);
  });

  it("先注册后再次注册同 type 时抛错", async () => {
    const { register, componentRegistry } = await loadGraph();
    register.registerDesignerExtensions({ components: [buildItem("x-dup-widget")] });
    expect(componentRegistry.get("x-dup-widget")).toBeTruthy();
    expect(() => register.registerDesignerExtensions({ components: [buildItem("x-dup-widget")] })).toThrow(
      /已被注册，禁止重复注册\/覆盖/
    );
  });

  it("componentRegistry 已有同 type（绕过本入口写入）时也拦截", async () => {
    const { register, componentRegistry } = await loadGraph();
    componentRegistry.register(buildConfig("x-manual-widget"));
    expect(() => register.registerDesignerExtensions({ components: [buildItem("x-manual-widget")] })).toThrow(
      /已被注册，禁止重复注册\/覆盖/
    );
  });
});

describe("半注册校验（有物料无渲染器）", () => {
  it("platform 含 pc 但未提供 renderer 时抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-pc-widget", {
      renderer: undefined,
      config: buildConfig("x-pc-widget", { platform: ["pc"] })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(
      /声明支持 pc 平台但未提供 renderer（半注册状态）/
    );
  });

  it("platform 缺省时按 pc 校验，未提供 renderer 同样抛错", async () => {
    const { register } = await loadGraph();
    expect(() =>
      register.registerDesignerExtensions({ components: [buildItem("x-default-widget", { renderer: undefined })] })
    ).toThrow(/半注册/);
  });

  it("platform 含 mobile 且 mobileRenderer 与 renderer 均未提供时抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-mobile-widget", {
      renderer: undefined,
      config: buildConfig("x-mobile-widget", { platform: ["mobile"] })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(
      /声明支持 mobile 平台但 mobileRenderer 与 renderer 均未提供/
    );
  });

  it("platform 含 mobile 但提供了 renderer 时可通过（移动端回退 PC 渲染器）", async () => {
    const { register, getCustomRenderer } = await loadGraph();
    const item = buildItem("x-mobile-fallback", {
      config: buildConfig("x-mobile-fallback", { platform: ["pc", "mobile"] })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).not.toThrow();
    // 回退发生在渲染查询侧，注册表本身不落 mobile 条目
    expect(getCustomRenderer("x-mobile-fallback", "mobile")).toBeUndefined();
  });
});

describe("respondsTo 运行时状态响应声明校验", () => {
  /** 表单类组件配置：defaultSchema.input 为 true，注册期强制声明 respondsTo 且必须含 "disabled" */
  function buildFormConfig(type: string, overrides: Partial<ComponentConfigModel> = {}): ComponentConfigModel {
    return buildConfig(type, { defaultSchema: { type, input: true, props: {} }, ...overrides });
  }

  it("表单类组件缺少 respondsTo 声明时抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-form-widget", { config: buildFormConfig("x-form-widget") });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/缺少 respondsTo 声明/);
  });

  it('表单类组件 respondsTo 未包含 "disabled" 时抛错', async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-form-widget", {
      config: buildFormConfig("x-form-widget"),
      respondsTo: ["readonly"]
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/未包含 "disabled"/);
  });

  it('表单类组件 respondsTo 为空数组时按未包含 "disabled" 抛错', async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-form-widget", {
      config: buildFormConfig("x-form-widget"),
      respondsTo: []
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/未包含 "disabled"/);
  });

  it("非表单类组件声明非法值时抛错（取值校验对任意组件生效）", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-plain-widget", { respondsTo: ["readOnly"] as any });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/含非法值 "readOnly"/);
  });

  it("respondsTo 非数组时抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-form-widget", {
      config: buildFormConfig("x-form-widget"),
      respondsTo: "disabled" as any
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/必须为数组/);
  });

  it("非法值优先于表单类缺失校验报出（先形态取值、后表单类强制）", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-form-widget", {
      config: buildFormConfig("x-form-widget"),
      respondsTo: ["bogus"] as any
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(/含非法值 "bogus"/);
  });

  it('表单类组件 respondsTo 含 "disabled" 时注册通过并入表', async () => {
    const { register, componentRegistry } = await loadGraph();
    const item = buildItem("x-form-widget", {
      config: buildFormConfig("x-form-widget"),
      respondsTo: ["disabled"]
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).not.toThrow();
    expect(componentRegistry.get("x-form-widget")).toBe(item.config);
  });

  it("非表单类组件不声明 respondsTo 时豁免（不误加全局强制）", async () => {
    const { register } = await loadGraph();
    expect(() => register.registerDesignerExtensions({ components: [buildItem("x-plain-widget")] })).not.toThrow();
  });
});

describe("propConfigs / styleConfigs 属性控件引用校验", () => {
  it("propConfigs 引用未注册的控件 type 时抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-ref-widget", {
      config: buildConfig("x-ref-widget", {
        propConfigs: [{ name: "mode", label: "模式", type: "x-ref-editor" }]
      })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(
      /使用了未注册的属性编辑控件 "x-ref-editor"/
    );
  });

  it("styleConfigs 引用未注册的控件 type 时同样抛错", async () => {
    const { register } = await loadGraph();
    const item = buildItem("x-ref-widget", {
      config: buildConfig("x-ref-widget", {
        styleConfigs: [{ name: "bg", label: "背景", type: "x-ref-editor" }]
      })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).toThrow(
      /未注册的属性编辑控件 "x-ref-editor"/
    );
  });

  it("控件 type 先在 propEditors 注册后，同一 payload 内组件引用可通过", async () => {
    const { register, propEditorRegistry, componentRegistry } = await loadGraph();
    const item = buildItem("x-ref-widget", {
      config: buildConfig("x-ref-widget", {
        propConfigs: [{ name: "mode", label: "模式", type: "x-ref-editor" }],
        styleConfigs: [{ name: "bg", label: "背景", type: "x-ref-editor" }]
      })
    });
    expect(() =>
      register.registerDesignerExtensions({
        propEditors: [{ type: "x-ref-editor", editor: plainRenderer }],
        components: [item]
      })
    ).not.toThrow();
    expect(propEditorRegistry.has("x-ref-editor")).toBe(true);
    expect(componentRegistry.get("x-ref-widget")).toBe(item.config);
  });

  it("propEditors 先于 components 处理：跨两次调用的先注册后引用亦可通过", async () => {
    const { register } = await loadGraph();
    register.registerDesignerExtensions({ propEditors: [{ type: "x-ref-editor", editor: plainRenderer }] });
    const item = buildItem("x-ref-widget", {
      config: buildConfig("x-ref-widget", {
        propConfigs: [{ name: "mode", label: "模式", type: "x-ref-editor" }]
      })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).not.toThrow();
  });

  it("内置控件 type（如 input）无需额外注册即可被引用", async () => {
    const { register, componentRegistry } = await loadGraph();
    const item = buildItem("x-builtin-ref", {
      config: buildConfig("x-builtin-ref", {
        propConfigs: [{ name: "title", label: "标题", type: "input" }]
      })
    });
    expect(() => register.registerDesignerExtensions({ components: [item] })).not.toThrow();
    expect(componentRegistry.get("x-builtin-ref")).toBe(item.config);
  });
});

describe("成功路径", () => {
  it("注册后物料、PC 渲染器（懒加载包装）、模型绑定规则均可查得", async () => {
    const { register, componentRegistry, getCustomRenderer, getModelBindingRule } = await loadGraph();
    const rule: ModelBindingRule = { types: ["TEXT"], tip: "仅支持文本字段" };
    const withRule = buildItem("x-demo-widget", { modelBinding: rule });
    const withoutRule = buildItem("x-demo-widget-plain");

    expect(() => register.registerDesignerExtensions({ components: [withRule, withoutRule] })).not.toThrow();

    // 物料配置入 componentRegistry
    expect(componentRegistry.get("x-demo-widget")).toBe(withRule.config);
    // 懒加载函数被包装为异步组件：注册阶段不触发装载，取回的是非函数对象
    const pcComp = getCustomRenderer("x-demo-widget", "pc");
    expect(pcComp).toBeTruthy();
    expect(typeof pcComp).not.toBe("function");
    expect(pcLoaderCalls).toBe(0);
    // 传了 modelBinding：getModelBindingRule 返回该规则；未传返回 null
    expect(getModelBindingRule("x-demo-widget")).toBe(rule);
    expect(getModelBindingRule("x-demo-widget-plain")).toBeNull();
    // 未提供 mobileRenderer：移动端表中没有该 type
    expect(getCustomRenderer("x-demo-widget", "mobile")).toBeUndefined();
  });

  it("组件本体原样返回；提供 mobileRenderer 时移动端表可查得", async () => {
    const { register, getCustomRenderer } = await loadGraph();
    const item = buildItem("x-plain-widget", { renderer: plainRenderer, mobileRenderer: pcLoader });
    register.registerDesignerExtensions({ components: [item] });

    expect(getCustomRenderer("x-plain-widget", "pc")).toBe(plainRenderer);
    const mobileComp = getCustomRenderer("x-plain-widget", "mobile");
    expect(mobileComp).toBeTruthy();
    expect(typeof mobileComp).not.toBe("function");
    expect(pcLoaderCalls).toBe(0);
  });
});

describe("空载荷与内置注册", () => {
  it("不传参（或空对象）时不抛错且不改变已注册状态", async () => {
    const { register, componentRegistry, propEditorRegistry } = await loadGraph();
    const propEditorCount = propEditorRegistry.size;
    expect(propEditorCount).toBeGreaterThan(0);
    expect(componentRegistry.getAll()).toHaveLength(0);

    expect(() => register.registerDesignerExtensions()).not.toThrow();
    expect(() => register.registerDesignerExtensions({})).not.toThrow();

    expect(propEditorRegistry.size).toBe(propEditorCount);
    expect(componentRegistry.getAll()).toHaveLength(0);
  });

  it("内置属性控件已随 register.ts 顶层副作用入表", async () => {
    const { register, propEditorRegistry } = await loadGraph();
    expect(register.CUSTOM_TYPE_PREFIX).toBe("x-");
    expect(propEditorRegistry.has("input")).toBe(true);
    // builtin.ts 逐条注册 38 个内置控件，数量对不上说明有静默丢失
    expect(propEditorRegistry.size).toBe(38);
  });
});
