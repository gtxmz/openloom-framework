import { describe, expect, it, vi } from "vitest";
import { buildCustomValidationRules } from "../useFormItem";

describe("buildCustomValidationRules", () => {
  it("跳过只填了提示文案、没有正则与校验函数的空规则", () => {
    expect(buildCustomValidationRules([{ message: "格式不正确", trigger: "blur" }])).toEqual([]);
  });

  it("跳过空值与非对象规则", () => {
    expect(buildCustomValidationRules(null)).toEqual([]);
    expect(buildCustomValidationRules("")).toEqual([]);
    expect(buildCustomValidationRules("not-json")).toEqual([]);
    expect(buildCustomValidationRules([null, 1, "x", { message: "仅提示" }])).toEqual([]);
  });

  it("pattern 转为 RegExp，并保留提示与默认触发时机", () => {
    const rules = buildCustomValidationRules([{ pattern: "^1[3-9]\\d{9}$", message: "手机号不正确" }]);
    expect(rules).toHaveLength(1);
    expect(rules[0].pattern).toBeInstanceOf(RegExp);
    expect(rules[0].pattern.test("13800138000")).toBe(true);
    expect(rules[0].message).toBe("手机号不正确");
    expect(rules[0].trigger).toBe("blur");
  });

  it("保留自定义触发时机", () => {
    const rules = buildCustomValidationRules([{ pattern: "^a$", trigger: "change" }]);
    expect(rules[0].trigger).toBe("change");
  });

  it("支持 JSON 字符串形式的规则", () => {
    const rules = buildCustomValidationRules('[{"pattern":"^a$","message":"错误"}]');
    expect(rules).toHaveLength(1);
    expect(rules[0].message).toBe("错误");
  });

  it("返回值风格的自定义校验函数转换为 callback 调用", () => {
    const [rule] = buildCustomValidationRules([{ validator: "(r, v) => (v > 0 ? true : '必须大于0')" }]);
    const fail = vi.fn();
    rule.validator({}, -1, fail);
    expect(fail).toHaveBeenCalledWith(expect.any(Error));
    expect((fail.mock.calls[0][0] as Error).message).toBe("必须大于0");

    const pass = vi.fn();
    rule.validator({}, 1, pass);
    expect(pass).toHaveBeenCalledWith(undefined);
  });

  it("callback 风格的自定义校验函数不被重复回调", () => {
    const [rule] = buildCustomValidationRules([
      { validator: "(r, v, cb) => { v === 'ok' ? cb() : cb(new Error('bad')) }" }
    ]);
    const pass = vi.fn();
    rule.validator({}, "ok", pass);
    expect(pass).toHaveBeenCalledTimes(1);
    expect(pass).toHaveBeenCalledWith();

    const fail = vi.fn();
    rule.validator({}, "no", fail);
    expect(fail).toHaveBeenCalledTimes(1);
    expect((fail.mock.calls[0][0] as Error).message).toBe("bad");
  });

  it("校验函数解析失败时跳过该规则", () => {
    expect(buildCustomValidationRules([{ validator: "(((" }])).toEqual([]);
  });
});
