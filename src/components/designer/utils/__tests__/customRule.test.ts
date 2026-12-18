import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCustomValidationRules,
  normalizeCustomRule,
  normalizeCustomRuleList,
  resolveCustomRuleType,
  validateValidatorCode,
  CUSTOM_RULE_EXAMPLES,
  REGEX_PRESETS,
  VALIDATOR_TIMEOUT_DEFAULT
} from "../customRule";

/** 构建单条规则的 validator 并执行，返回回调记录 */
function runValidator(rule: Record<string, any>, value: any, ctx: Record<string, any> = {}) {
  const [built] = buildCustomValidationRules([rule], ctx);
  expect(built?.validator).toBeTypeOf("function");
  const callback = vi.fn();
  built.validator({}, value, callback);
  return callback;
}

/** 构建单条规则的 validator 并等待回调 */
function waitValidator(rule: Record<string, any>, value: any, ctx: Record<string, any> = {}) {
  const [built] = buildCustomValidationRules([rule], ctx);
  expect(built?.validator).toBeTypeOf("function");
  return new Promise<any>(resolve => built.validator({}, value, (error: any) => resolve(error)));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("customRule 归一化", () => {
  it("按已填值推断校验方式，显式 ruleType 优先", () => {
    expect(resolveCustomRuleType({ pattern: "^a$" })).toBe("pattern");
    expect(resolveCustomRuleType({ validator: "() => true" })).toBe("validator");
    expect(resolveCustomRuleType({ pattern: "^a$", validator: "() => true" })).toBe("validator");
    expect(resolveCustomRuleType({ ruleType: "pattern", validator: "() => true" })).toBe("pattern");
    expect(resolveCustomRuleType({})).toBe("pattern");
  });

  it("归一化补 ruleType 且不改动原对象", () => {
    const source = { pattern: "^a$", message: "格式不正确" };
    const normalized = normalizeCustomRule(source);
    expect(normalized).toEqual({ ...source, ruleType: "pattern" });
    expect(source).not.toHaveProperty("ruleType");
  });

  it("支持 JSON 字符串形态", () => {
    const list = normalizeCustomRuleList('[{"validator":"() => true"}]');
    expect(list).toHaveLength(1);
    expect(list[0].ruleType).toBe("validator");
    expect(normalizeCustomRuleList("not-json")).toEqual([]);
  });
});

describe("buildCustomValidationRules 校验方式互斥", () => {
  it("ruleType=pattern 时忽略残留的 validator", () => {
    const [built] = buildCustomValidationRules([
      { ruleType: "pattern", pattern: "^\\d+$", validator: "(r, v, cb) => cb(new Error('bad'))" }
    ]);
    expect(built.pattern).toBeInstanceOf(RegExp);
    expect(built.validator).toBeUndefined();
  });

  it("ruleType=validator 时忽略残留的 pattern", async () => {
    const [built] = buildCustomValidationRules([
      { ruleType: "validator", pattern: "^x$", validator: "() => true", timeout: 0 }
    ]);
    expect(built.validator).toBeTypeOf("function");
    expect(built.pattern).toBeUndefined();
    await expect(waitValidator({ ruleType: "validator", validator: "() => true", timeout: 0 }, "v")).resolves.toBe(
      undefined
    );
  });

  it("保留提示与触发时机", () => {
    const [built] = buildCustomValidationRules([{ pattern: "^a$", message: "请填 a", trigger: "change" }]);
    expect(built.message).toBe("请填 a");
    expect(built.trigger).toBe("change");
  });
});

describe("buildCustomValidationRules 容错", () => {
  it("非法正则不抛错，只丢弃该条规则", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rules = buildCustomValidationRules([{ pattern: "[" }, { pattern: "^a$" }]);
    expect(rules).toHaveLength(1);
    expect(rules[0].pattern.test("a")).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it("校验函数语法错误时丢弃该条规则", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(buildCustomValidationRules([{ validator: "(((" }])).toEqual([]);
  });

  it("校验函数语法错误但同条带正则时回退为正则规则", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [built] = buildCustomValidationRules([
      { ruleType: "validator", validator: "(((", pattern: "^a$", message: "格式不正确" }
    ]);
    expect(built.pattern).toBeInstanceOf(RegExp);
    expect(built.validator).toBeUndefined();
  });

  it("跳过没有校验条件的空规则", () => {
    expect(buildCustomValidationRules([{ message: "格式不正确" }])).toEqual([]);
    expect(buildCustomValidationRules([{ ruleType: "validator", message: "仅提示" }])).toEqual([]);
  });
});

describe("buildCustomValidationRules 上下文注入", () => {
  it("把 formData / api / callApi / field / row 传入校验函数", () => {
    const api = { getValue: vi.fn() };
    const callApi = vi.fn();
    const row = { name: "行数据" };
    const ctx = { formData: { password: "pwd" }, api, callApi, field: "confirm", row };
    const code =
      "(rule, value, callback, formData, api, callApi, field, row) => {" +
      " globalThis.__customRuleCaptured = { formData, api, callApi, field, row }; callback(); }";
    runValidator({ ruleType: "validator", validator: code, timeout: 0 }, "v", ctx);
    expect((globalThis as any).__customRuleCaptured).toEqual({
      formData: ctx.formData,
      api,
      callApi,
      field: "confirm",
      row
    });
    delete (globalThis as any).__customRuleCaptured;
  });

  it("未注入上下文时以空对象兜底", () => {
    const code =
      "(rule, value, callback, formData, api, callApi, field, row) => {" +
      " globalThis.__customRuleEmpty = { formData, field, row }; callback(); }";
    runValidator({ ruleType: "validator", validator: code, timeout: 0 }, "v");
    expect((globalThis as any).__customRuleEmpty).toEqual({ formData: {}, field: "", row: undefined });
    delete (globalThis as any).__customRuleEmpty;
  });
});

describe("buildCustomValidationRules 回调语义", () => {
  it("返回值风格：true 通过、字符串与 Error 失败", () => {
    const passed = runValidator({ validator: "() => true", timeout: 0 }, "v");
    expect(passed).toHaveBeenCalledTimes(1);
    expect(passed.mock.calls[0][0]).toBeUndefined();

    const failed = runValidator({ validator: "() => '必须大于0'", timeout: 0 }, "v");
    expect((failed.mock.calls[0][0] as Error).message).toBe("必须大于0");

    const error = runValidator({ validator: "() => new Error('直接错误')", timeout: 0 }, "v");
    expect((error.mock.calls[0][0] as Error).message).toBe("直接错误");
  });

  it("返回值 false 使用规则提示", () => {
    const failed = runValidator({ validator: "() => false", message: "不合法", timeout: 0 }, "v");
    expect((failed.mock.calls[0][0] as Error).message).toBe("不合法");
  });

  it("callback 与返回值同时完成时只回调一次", () => {
    const callback = runValidator({ validator: "(r, v, cb) => { cb(); return false; }", timeout: 0 }, "v");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]).toEqual([]);
  });

  it("同步抛错转为校验失败", () => {
    const callback = runValidator({ validator: "() => { throw new Error('同步错误') }", timeout: 0 }, "v");
    expect((callback.mock.calls[0][0] as Error).message).toBe("同步错误");
  });

  it("异步校验：resolve / reject 均正确收敛", async () => {
    await expect(waitValidator({ validator: "async () => true", timeout: 0 }, "v")).resolves.toBeUndefined();
    await expect(waitValidator({ validator: "async () => '异步失败'", timeout: 0 }, "v")).resolves.toBeInstanceOf(Error);
    const rejected = await waitValidator(
      { validator: "async () => { throw new Error('异步异常') }", timeout: 0 },
      "v"
    );
    expect((rejected as Error).message).toBe("异步异常");
  });

  it("Promise 不 settle 时按规则超时失败", () => {
    vi.useFakeTimers();
    const [built] = buildCustomValidationRules([
      { ruleType: "validator", validator: "() => new Promise(() => {})", timeout: 30 }
    ]);
    const callback = vi.fn();
    built.validator({}, "", callback);
    vi.advanceTimersByTime(30);
    expect(callback).toHaveBeenCalledTimes(1);
    expect((callback.mock.calls[0][0] as Error).message).toBe("校验超时");
  });

  it("timeout 为 0 时不启动超时定时器", () => {
    vi.useFakeTimers();
    const [built] = buildCustomValidationRules([
      { ruleType: "validator", validator: "() => new Promise(() => {})", timeout: 0 }
    ]);
    built.validator({}, "", vi.fn());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("缺省超时为 VALIDATOR_TIMEOUT_DEFAULT", () => {
    vi.useFakeTimers();
    const [built] = buildCustomValidationRules([
      { ruleType: "validator", validator: "() => new Promise(() => {})" }
    ]);
    const callback = vi.fn();
    built.validator({}, "", callback);
    vi.advanceTimersByTime(VALIDATOR_TIMEOUT_DEFAULT - 1);
    expect(callback).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("validateValidatorCode", () => {
  it("合法表达式返回 null，语法错误返回错误信息", () => {
    expect(validateValidatorCode("(rule, value, callback) => { callback(); }")).toBeNull();
    expect(validateValidatorCode("(((")).toBeTruthy();
    expect(validateValidatorCode("   ")).toBeNull();
  });

  it("内置示例全部通过语法预检", () => {
    for (const example of CUSTOM_RULE_EXAMPLES) {
      expect(validateValidatorCode(example.code), example.title).toBeNull();
    }
  });
});

describe("REGEX_PRESETS", () => {
  it("全部可编译且命中样例", () => {
    for (const preset of REGEX_PRESETS) {
      const regexp = new RegExp(preset.value);
      expect(regexp.test(preset.sample), `${preset.label} 应命中 ${preset.sample}`).toBe(true);
    }
  });
});
