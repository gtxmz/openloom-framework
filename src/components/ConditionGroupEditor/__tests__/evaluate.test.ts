/**
 * 字段权限求值器的双端语义一致性测试。
 *
 * 用例来自同目录的 field-perm-cases.json —— 它是前后端共享的唯一真源，
 * 由 scripts/sync-field-perm-cases.mjs 从 core/src/test/resources 复制而来，
 * 真源在后端仓库的 core/src/test/resources/field-perm-cases.json。
 * 后端 FieldPermEvaluatorTest 跑的是同一批断言，两侧必须逐条相同。
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MAX_GROUP_DEPTH,
  collectPermDeps,
  evalGroup,
  explainField,
  resolveColumnPerm,
  resolveEditable,
  resolveField,
  resolveRowPerm
} from "../evaluate";
import { compareNormalized, normalizeForCompare, normalizedKey, toPlainDecimal } from "../normalize";
import type { ConditionGroup, EvalContext, FieldPermConfig, FieldPermValue, FieldTypes } from "../types";

interface FixtureCase {
  id: string;
  desc: string;
  types?: FieldTypes;
  roleCodes?: string[];
  ctx: EvalContext;
  group: ConditionGroup | null;
  expected: boolean;
}

interface FixturePermCase {
  id: string;
  desc: string;
  perm: FieldPermConfig | null;
  fieldKey: string;
  roleCodes?: string[];
  types?: FieldTypes;
  ctx: EvalContext;
  expected: FieldPermValue;
}

interface FixtureColumnCase {
  id: string;
  desc: string;
  perm: FieldPermConfig | null;
  tableKey: string;
  columnKey: string;
  roleCodes?: string[];
  types?: FieldTypes;
  ctx: EvalContext;
  expected: FieldPermValue;
}

interface FixtureRowCase {
  id: string;
  desc: string;
  perm: FieldPermConfig | null;
  tableKey: string;
  roleCodes?: string[];
  types?: FieldTypes;
  ctx: EvalContext;
  expected: { create: boolean; update: boolean; delete: boolean };
}

interface Fixture {
  version: number;
  cases: FixtureCase[];
  permCases: FixturePermCase[];
  columnPermCases: FixtureColumnCase[];
  rowPermCases: FixtureRowCase[];
}

const fixtureUrl = new URL("./field-perm-cases.json", import.meta.url);
const hashUrl = new URL("./field-perm-cases.sha256", import.meta.url);
const fixture = JSON.parse(readFileSync(fileURLToPath(fixtureUrl), "utf8")) as Fixture;

describe("共享用例集完整性", () => {
  it("副本与已提交哈希一致（未被单独改动）", () => {
    const expected = readFileSync(fileURLToPath(hashUrl), "utf8").trim();
    const actual = createHash("sha256").update(readFileSync(fileURLToPath(fixtureUrl))).digest("hex");
    expect(actual, "副本被改动过；请执行 node scripts/sync-field-perm-cases.mjs --update").toBe(expected);
  });

  it("用例集非空且带版本号", () => {
    expect(fixture.version).toBeGreaterThan(0);
    expect(fixture.cases.length).toBeGreaterThan(0);
    expect(fixture.permCases.length).toBeGreaterThan(0);
  });
});

describe.each(fixture.cases)("条件组 [$id] $desc", c => {
  it("与后端求值结果一致", () => {
    expect(evalGroup(c.group, c.ctx, c.types, c.roleCodes)).toBe(c.expected);
  });
});

describe.each(fixture.permCases)("权限归约 [$id] $desc", c => {
  it("与后端归约结果一致", () => {
    expect(resolveField(c.perm, c.fieldKey, c.ctx, c.types, c.roleCodes)).toBe(c.expected);
  });
});

describe.each(fixture.columnPermCases)("子表列权限 [$id] $desc", c => {
  it("与后端归约结果一致", () => {
    expect(resolveColumnPerm(c.perm, c.tableKey, c.columnKey, c.ctx, c.types, c.roleCodes)).toBe(c.expected);
  });
});

describe.each(fixture.rowPermCases)("子表行权限 [$id] $desc", c => {
  it("与后端归约结果一致", () => {
    expect(resolveRowPerm(c.perm, c.tableKey, c.ctx, c.types, c.roleCodes)).toEqual(c.expected);
  });
});

describe("resolveEditable", () => {
  const perm: FieldPermConfig = { mode: "READONLY", rules: [{ fieldKey: "remark", perm: "EDITABLE" }] };

  it("只收集可编辑字段", () => {
    expect(resolveEditable(perm, ["amount", "remark", "sub_detail"], {})).toEqual(new Set(["remark"]));
  });

  it("REQUIRED 视为可写", () => {
    const required: FieldPermConfig = { mode: "READONLY", rules: [{ fieldKey: "amount", perm: "REQUIRED" }] };
    expect(resolveEditable(required, ["amount", "remark"], {})).toEqual(new Set(["amount"]));
  });

  it("角色条件参与可写集合", () => {
    const withRole: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        { fieldKey: "amount", perm: "EDITABLE", when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["10"] }] } }
      ]
    };
    expect(resolveEditable(withRole, ["amount"], {}, undefined, ["10"])).toEqual(new Set(["amount"]));
    expect(resolveEditable(withRole, ["amount"], {}, undefined, ["20"])).toEqual(new Set());
  });

  it("配置或字段列表为空时返回空集", () => {
    expect(resolveEditable(null, ["amount"], {})).toEqual(new Set());
    expect(resolveEditable(perm, null, {})).toEqual(new Set());
  });

  it("嵌套深度上限与后端一致", () => {
    expect(MAX_GROUP_DEPTH).toBe(3);
  });
});

/**
 * collectPermDeps 决定运行时页面的响应式依赖范围：漏收字段会让动态权限不跟着输入刷新，
 * 多收字段会让每次输入都重算整棵 schema 的深拷贝。这两个方向都测。
 */
describe("collectPermDeps", () => {
  it("静态规则不引入任何依赖", () => {
    const perm: FieldPermConfig = { mode: "READONLY", rules: [{ fieldKey: "remark", perm: "EDITABLE" }] };
    expect(collectPermDeps(perm)).toEqual(new Set());
  });

  it("收集条件引用的字段", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [{ fieldKey: "discount", perm: "EDITABLE", when: { logic: "AND", items: [{ fieldKey: "amount", operator: "gt", value: 10000 }] } }]
    };
    expect(collectPermDeps(perm)).toEqual(new Set(["amount"]));
  });

  it("valueType=FIELD 时把比较目标字段一并收集", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        {
          fieldKey: "discount",
          perm: "EDITABLE",
          when: { logic: "AND", items: [{ fieldKey: "amount", operator: "le", valueType: "FIELD", value: "max_amount" }] }
        }
      ]
    };
    expect(collectPermDeps(perm)).toEqual(new Set(["amount", "max_amount"]));
  });

  it("递归收集嵌套子组与多条规则的依赖", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        {
          fieldKey: "a",
          perm: "EDITABLE",
          when: { logic: "OR", items: [{ fieldKey: "level", operator: "eq", value: "VIP" }], groups: [{ logic: "AND", items: [{ fieldKey: "amount", operator: "gt", value: 0 }] }] }
        },
        { fieldKey: "b", perm: "READONLY", when: { logic: "AND", items: [{ fieldKey: "amount", operator: "lt", value: 0 }] } }
      ]
    };
    expect(collectPermDeps(perm)).toEqual(new Set(["level", "amount"]));
  });

  it("规则内的角色条件不引入字段依赖，字段条件照常收集", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        {
          fieldKey: "discount",
          perm: "EDITABLE",
          when: {
            logic: "AND",
            items: [{ fieldKey: "level", operator: "eq", value: "VIP" }],
            roleItems: [{ operator: "in", roleCodes: ["10"] }]
          }
        }
      ]
    };
    expect(collectPermDeps(perm)).toEqual(new Set(["level"]));
  });

  it("空配置与脏数据都得到空集且不抛异常", () => {
    expect(collectPermDeps(null)).toEqual(new Set());
    expect(collectPermDeps({})).toEqual(new Set());
    expect(collectPermDeps({ mode: "READONLY", rules: [] })).toEqual(new Set());
    const dirty = { mode: "READONLY", rules: [null, { fieldKey: "x", perm: "EDITABLE", when: { items: [null, { fieldKey: "" }], groups: [null] } }] } as unknown as FieldPermConfig;
    expect(collectPermDeps(dirty)).toEqual(new Set());
  });
});

/**
 * explainField 只服务「字段权限说明」弹窗：最终权限必须与 resolveField 一致，
 * ruleIndex 指向最后一条命中的规则（-1 = 基础模式）。
 */
describe("explainField", () => {
  it("无规则命中时返回基础模式", () => {
    const perm: FieldPermConfig = { mode: "READONLY", rules: [{ fieldKey: "remark", perm: "EDITABLE" }] };
    expect(explainField(perm, "amount", {})).toEqual({ perm: "READONLY", ruleIndex: -1 });
  });

  it("返回最后一条命中规则的下标", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        { fieldKey: "amount", perm: "REQUIRED" },
        { fieldKey: "amount", perm: "EDITABLE" },
        { fieldKey: "amount", perm: "HIDDEN", when: { logic: "AND", items: [{ fieldKey: "level", operator: "eq", value: "VIP" }] } }
      ]
    };
    expect(explainField(perm, "amount", { level: "NORMAL" })).toEqual({ perm: "EDITABLE", ruleIndex: 1 });
    expect(explainField(perm, "amount", { level: "VIP" })).toEqual({ perm: "HIDDEN", ruleIndex: 2 });
  });

  it("角色条件命中与否决定规则是否生效", () => {
    const perm: FieldPermConfig = {
      mode: "READONLY",
      rules: [
        { fieldKey: "amount", perm: "EDITABLE", when: { logic: "AND", roleItems: [{ operator: "in", roleCodes: ["10"] }] } }
      ]
    };
    expect(explainField(perm, "amount", {}, undefined, ["10"])).toEqual({ perm: "EDITABLE", ruleIndex: 0 });
    expect(explainField(perm, "amount", {}, undefined, ["20"])).toEqual({ perm: "READONLY", ruleIndex: -1 });
  });
});

/**
 * toPlainDecimal 是手写的大数归一化（对齐 BigDecimal.stripTrailingZeros().toPlainString()），
 * 是本次移植里最容易与后端漂移的一段，因此单独钉住边界；共享用例集只间接覆盖了它。
 */
describe("toPlainDecimal", () => {
  it("折叠等价的数值写法", () => {
    expect(toPlainDecimal("100.50")).toBe("100.5");
    expect(toPlainDecimal("100.500")).toBe("100.5");
    expect(toPlainDecimal("1.0")).toBe("1");
    expect(toPlainDecimal("0.50")).toBe("0.5");
    expect(toPlainDecimal("-5.50")).toBe("-5.5");
    expect(toPlainDecimal("+5")).toBe("5");
  });

  it("整数剥尾零后不产生科学计数法", () => {
    expect(toPlainDecimal("100")).toBe("100");
    expect(toPlainDecimal("1000")).toBe("1000");
    expect(toPlainDecimal("1e3")).toBe("1000");
    expect(toPlainDecimal("1E+3")).toBe("1000");
    expect(toPlainDecimal("1.5e2")).toBe("150");
  });

  it("各种零形态归一为 0", () => {
    expect(toPlainDecimal("0")).toBe("0");
    expect(toPlainDecimal("0.00")).toBe("0");
    expect(toPlainDecimal("-0.0")).toBe("0");
    expect(toPlainDecimal("000")).toBe("0");
  });

  it("接受缺省整数位或小数位的写法", () => {
    expect(toPlainDecimal(".5")).toBe("0.5");
    expect(toPlainDecimal("5.")).toBe("5");
    expect(toPlainDecimal(" 42 ")).toBe("42");
  });

  it("非数值文本返回 null 由调用方退化为字符串比较", () => {
    expect(toPlainDecimal("abc")).toBeNull();
    expect(toPlainDecimal("")).toBeNull();
    expect(toPlainDecimal("1,2")).toBeNull();
    expect(toPlainDecimal("1e")).toBeNull();
    expect(toPlainDecimal("2026-09-05")).toBeNull();
    expect(toPlainDecimal("NaN")).toBeNull();
  });

  it("指数超限时放弃数值归一而不是把浏览器拖死", () => {
    expect(toPlainDecimal("1e99999")).toBeNull();
  });
});

describe("compareNormalized", () => {
  it("两侧均为数值形态时按数值比较而非字典序", () => {
    expect(compareNormalized("90", "100")).toBeLessThan(0);
    expect(compareNormalized("15000", "10000")).toBeGreaterThan(0);
    expect(compareNormalized("100.5", "100.50")).toBe(0);
    expect(compareNormalized("-1", "0")).toBeLessThan(0);
    expect(compareNormalized("-10", "-2")).toBeLessThan(0);
  });

  it("非数值按 UTF-16 码元字典序（对齐 Java String.compareTo）", () => {
    expect(compareNormalized("abc", "abd")).toBeLessThan(0);
    expect(compareNormalized("2026-09-05", "2026-09-01")).toBeGreaterThan(0);
    expect(compareNormalized("2026-09-05 10:30:00", "2026-09-05 10:30:00")).toBe(0);
    // 一侧数值一侧非数值时整体退化为字符串比较
    expect(compareNormalized("100", "abc")).toBeLessThan(0);
  });
});

describe("normalizeForCompare", () => {
  it("BOOLEAN 抹平数字与布尔字面量的差异", () => {
    expect(normalizeForCompare("BOOLEAN", 1)).toBe("true");
    expect(normalizeForCompare("BOOLEAN", "1")).toBe("true");
    expect(normalizeForCompare("BOOLEAN", true)).toBe("true");
    expect(normalizeForCompare("BOOLEAN", 0)).toBe("false");
    expect(normalizeForCompare("BOOLEAN", "FALSE")).toBe("false");
    expect(normalizeForCompare("BOOLEAN", " ")).toBeNull();
  });

  it("非 BOOLEAN 字段直接走 normalizedKey", () => {
    expect(normalizeForCompare("INTEGER", 1)).toBe("1");
    expect(normalizeForCompare("TEXT", 1)).toBe("1");
  });
});

describe("normalizedKey", () => {
  it("空值形态统一归一为 null", () => {
    expect(normalizedKey("TEXT", null)).toBeNull();
    expect(normalizedKey("TEXT", undefined)).toBeNull();
    expect(normalizedKey("TEXT", "")).toBeNull();
    expect(normalizedKey("TEXT", "   ")).toBeNull();
    expect(normalizedKey("ARRAY_1000", [])).toBeNull();
    expect(normalizedKey("ARRAY_1000", [" ", null])).toBeNull();
    expect(normalizedKey("OBJECT", { id: 1 })).toBeNull();
  });

  it("数组逐项 trim 后逗号 join", () => {
    expect(normalizedKey("ARRAY_1000", ["1", "2"])).toBe("1,2");
    expect(normalizedKey("ARRAY_1000", [1, " 2 "])).toBe("1,2");
  });

  it("数组类型的磁盘 JSON 文本与运行时集合归一为同一键", () => {
    expect(normalizedKey("ARRAY_1000", '["1","2"]')).toBe("1,2");
    expect(normalizedKey("ARRAY_1000", '["1", "2"]')).toBe("1,2");
    expect(normalizedKey("ARRAY_MAX", "[1]")).toBe("1");
    expect(normalizedKey("ARRAY_1000", "[broken")).toBe("[broken");
  });

  it("日期时间统一为空格分隔的秒精度", () => {
    expect(normalizedKey("DATETIME", "2026-09-05T10:30:00")).toBe("2026-09-05 10:30:00");
    expect(normalizedKey("DATETIME", "2026-09-05 10:30:00.123")).toBe("2026-09-05 10:30:00");
    expect(normalizedKey("DATE", "2026-09-05")).toBe("2026-09-05");
  });

  it("对象形态的字段值不参与比较（后端 instanceof Map 分支）", () => {
    expect(normalizedKey("OBJECT", { id: 1, label: "张三" })).toBeNull();
  });

  it("原型成员名不会被误当作字段值", () => {
    // ctx 是普通对象，字段名撞上原型成员时 evalGroup 必须视其为空
    expect(evalGroup({ logic: "AND", items: [{ fieldKey: "toString", operator: "isNotNull" }] }, {})).toBe(false);
    expect(evalGroup({ logic: "AND", items: [{ fieldKey: "constructor", operator: "isNull" }] }, {})).toBe(true);
  });
});
