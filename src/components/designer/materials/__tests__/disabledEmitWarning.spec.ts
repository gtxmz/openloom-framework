/**
 * 「未响应 disabled」开发告警（maybeWarnDisabledEmit）单测。
 *
 * 该模块是 respondsTo 注册期契约的运行期旁证：注册期只能强制表态（表单类必声明），
 * 渲染器是否真的消费 schema.props.disabled 只有运行期可见——disabled 态仍上报
 * update:modelValue 即违约证据。本文件钉住触发条件（模式/x- 前缀/disabled/emitSeq）、
 * 抑制策略（首 emit 豁免）与去重粒度（设备:type），防止误报与刷屏回归。
 *
 * 隔离策略：模块级 warnedKeys 挂在单例上，每用例 vi.resetModules() 后动态 import 重建。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** console.warn 间谍：每用例前重建，调用记录用于断言 */
let warnSpy: ReturnType<typeof vi.spyOn>;

/** vi.resetModules 后重建的模块视图（warnedKeys 每用例归零） */
async function loadHelper() {
  return await import("../disabledEmitWarning");
}

/** 可触发告警的基线入参：仅按用例覆写差异字段 */
const baseInput = {
  mode: "render" as const,
  type: "x-demoRate",
  id: "comp-1",
  label: "演示评分",
  device: "pc" as const,
  mergedProps: { disabled: true },
  emitSeq: 2
};

beforeEach(() => {
  vi.resetModules();
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warnSpy.mockRestore();
});

describe("触发条件", () => {
  it("设计模式下不告警（画布无字段权限语义）", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput, mode: "design" });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("实例首次 emit 不告警（初始化规范化回填/钳位豁免）", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput, emitSeq: 1 });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("内置组件 type 不告警", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput, type: "input" });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("disabled 非 true 时不告警", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput, mergedProps: { disabled: false } });
    maybeWarnDisabledEmit({ ...baseInput, mergedProps: {} });
    maybeWarnDisabledEmit({ ...baseInput, mergedProps: undefined });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("运行模式下违约（x- 组件 disabled 态二次 emit）告警一次且含定位信息", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const message = warnSpy.mock.calls[0][0] as string;
    expect(message).toContain("[Openloom]");
    expect(message).toContain('"x-demoRate"');
    expect(message).toContain("comp-1");
    expect(message).toContain("respondsTo");
  });

  it("预览模式（设计器预览弹窗）同样触发告警", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput, mode: "preview" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});

describe("去重策略", () => {
  it("同设备同 type 的后续违约不再重复告警（N 个实例只报一条）", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput });
    maybeWarnDisabledEmit({ ...baseInput, id: "comp-2" });
    maybeWarnDisabledEmit({ ...baseInput, id: "comp-3" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it("pc 告警后 mobile 同 type 仍可告警一次（设备维度独立）", async () => {
    const { maybeWarnDisabledEmit } = await loadHelper();
    maybeWarnDisabledEmit({ ...baseInput });
    maybeWarnDisabledEmit({ ...baseInput, device: "mobile" });
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
