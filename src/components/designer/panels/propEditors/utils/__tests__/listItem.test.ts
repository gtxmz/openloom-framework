import { describe, expect, it } from "vitest";
import { applyListItemFieldChange, isListItemFieldVisible } from "../listItem";
import type { ListItemFieldConfig } from "../../../../types/component";

const ruleTypeField: ListItemFieldConfig = {
  name: "ruleType",
  type: "radio",
  clearFields: ["pattern", "validator"]
};

const messageField: ListItemFieldConfig = { name: "message", type: "input" };

describe("applyListItemFieldChange", () => {
  it("切换校验方式时清空另一侧内容", () => {
    const next = applyListItemFieldChange(
      { ruleType: "pattern", pattern: "^a$", validator: "(r, v, cb) => cb()", message: "格式不正确" },
      ruleTypeField,
      "validator"
    );
    expect(next.ruleType).toBe("validator");
    expect(next.pattern).toBeUndefined();
    expect(next.validator).toBeUndefined();
    expect(next.message).toBe("格式不正确");
  });

  it("普通字段变更不清空兄弟字段", () => {
    const source = { ruleType: "pattern", pattern: "^a$", message: "旧提示" };
    const next = applyListItemFieldChange(source, messageField, "新提示");
    expect(next).toEqual({ ruleType: "pattern", pattern: "^a$", message: "新提示" });
    expect(source.message).toBe("旧提示");
  });
});

describe("isListItemFieldVisible", () => {
  it("未声明 show 时恒显示", () => {
    expect(isListItemFieldVisible(messageField, {}, 0)).toBe(true);
  });

  it("按 show 返回值控制显隐", () => {
    const patternField: ListItemFieldConfig = {
      name: "pattern",
      type: "input",
      show: item => item.ruleType === "pattern"
    };
    expect(isListItemFieldVisible(patternField, { ruleType: "pattern" }, 0)).toBe(true);
    expect(isListItemFieldVisible(patternField, { ruleType: "validator" }, 0)).toBe(false);
  });
});
