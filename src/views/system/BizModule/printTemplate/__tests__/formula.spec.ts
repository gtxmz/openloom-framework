/**
 * 打印模板公式引擎单测
 * 覆盖完整表达式：四则/括号/一元负号、字面量与主表字段、明细行上下文、单元格引用与区间、
 * 嵌套函数、循环引用、未知函数与语法错误；以及签名生成、写入前校验、业务注册与坐标工具。
 */
import { describe, expect, it, vi } from "vitest";
import {
  evaluatePrintFormula,
  getPrintFormula,
  getPrintFormulaArgHint,
  getPrintFormulaList,
  getPrintFormulaSignature,
  isPrintFormula,
  parseCellRef,
  registerPrintFormulas,
  toCellRef,
  validatePrintFormula,
  type PrintFormulaContext
} from "../formula";

const data = {
  title: "采购订单",
  qty: 3,
  amount: 100,
  rate: 0.13,
  items: [{ amount: 10 }, { amount: 20.5 }, { amount: "" }]
};

describe("isPrintFormula", () => {
  it("以 = 开头且有内容即视为公式", () => {
    expect(isPrintFormula("=A1*B1")).toBe(true);
    expect(isPrintFormula("  = sum ( items.amount ) ")).toBe(true);
    expect(isPrintFormula("=(SUM(items.amount)+amount)*1.13")).toBe(true);
    expect(isPrintFormula("=")).toBe(false);
    expect(isPrintFormula("  =   ")).toBe(false);
    expect(isPrintFormula("SUM(items.amount)")).toBe(false);
    expect(isPrintFormula("合计=SUM(1)")).toBe(false);
  });
});

describe("基础运算", () => {
  it("四则与优先级", () => {
    expect(evaluatePrintFormula("=1+2*3")).toBe("7");
    expect(evaluatePrintFormula("=(1+2)*3")).toBe("9");
    expect(evaluatePrintFormula("=10/4")).toBe("2.5");
    expect(evaluatePrintFormula("= 2 * ( 3 + 4 )")).toBe("14");
  });

  it("一元负号与括号嵌套", () => {
    expect(evaluatePrintFormula("=-(2+3)*2")).toBe("-10");
    expect(evaluatePrintFormula("=-(-5)")).toBe("5");
    expect(evaluatePrintFormula("=2-(-3)")).toBe("5");
  });

  it("浮点尾差消除，整数不带 .0", () => {
    expect(evaluatePrintFormula("=0.1+0.2")).toBe("0.3");
    expect(evaluatePrintFormula("=1/3")).toBe("0.3333333333");
    expect(evaluatePrintFormula("=4/2")).toBe("2");
  });

  it("除零/非数字运算返回 null（调用方回退原文）", () => {
    expect(evaluatePrintFormula("=1/0")).toBeNull();
    expect(evaluatePrintFormula('="a"+1')).toBeNull();
  });
});

describe("字面量与字段", () => {
  it("字符串与布尔字面量", () => {
    expect(evaluatePrintFormula('="采购单"')).toBe("采购单");
    expect(evaluatePrintFormula("='单引号'")).toBe("单引号");
    expect(evaluatePrintFormula("=TRUE")).toBe("true");
    expect(evaluatePrintFormula("=false")).toBe("false");
  });

  it("主表字段与表达式组合", () => {
    expect(evaluatePrintFormula("=qty", data)).toBe("3");
    expect(evaluatePrintFormula("=qty*2", data)).toBe("6");
    expect(evaluatePrintFormula("=amount*(1+rate)", data)).toBe("113");
    expect(evaluatePrintFormula("=title", data)).toBe("采购订单");
    expect(evaluatePrintFormula("=missing", data)).toBe("");
  });

  it("不支持字符串拼接", () => {
    expect(evaluatePrintFormula('="a"+"b"')).toBeNull();
  });
});

describe("明细字段与行上下文", () => {
  it("无行上下文时整列只允许聚合", () => {
    expect(evaluatePrintFormula("=SUM(items.amount)", data)).toBe("30.5");
    expect(evaluatePrintFormula("=COUNT(items.amount)", data)).toBe("2");
    expect(evaluatePrintFormula("=AVG(items.amount)", data)).toBe("15.25");
    expect(evaluatePrintFormula("=MIN(items.amount)", data)).toBe("10");
    expect(evaluatePrintFormula("=MAX(items.amount)", data)).toBe("20.5");
    expect(evaluatePrintFormula("=items.amount*2", data)).toBeNull();
  });

  it("行上下文取当前行值（子表编码匹配时）", () => {
    const context = { data, row: { amount: 10 } };
    expect(evaluatePrintFormula("=items.amount*2", context)).toBe("20");
    expect(evaluatePrintFormula("=items.amount", context)).toBe("10");
    expect(evaluatePrintFormula("=SUM(items.amount)", context)).toBe("10");
    expect(evaluatePrintFormula("=COUNT(items.amount)", context)).toBe("1");
    // 主表字段仍取主表值
    expect(evaluatePrintFormula("=qty", context)).toBe("3");
  });

  it("行对象不含该字段时回落整列", () => {
    const context = { data, row: { other: 1 } };
    expect(evaluatePrintFormula("=SUM(items.amount)", context)).toBe("30.5");
  });
});

describe("单元格引用与区间", () => {
  const readCell = (ref: string) => {
    const cells: Record<string, string | number | null> = {
      A1: "2",
      B1: "5",
      A2: 3,
      B2: ""
    };
    return cells[ref] ?? null;
  };

  it("单元格引用与 $ 前缀等价", () => {
    expect(evaluatePrintFormula("=A1*B1", { data, readCell })).toBe("10");
    expect(evaluatePrintFormula("=$A$1+B1", { data, readCell })).toBe("7");
    expect(evaluatePrintFormula("=A1", { data, readCell })).toBe("2");
    expect(evaluatePrintFormula("=A2*2", { data, readCell })).toBe("6");
  });

  it("坐标统一按大写 A1 交给取值器", () => {
    const refs: string[] = [];
    evaluatePrintFormula("=a1+1", {
      data,
      readCell: ref => {
        refs.push(ref);
        return 2;
      }
    });
    expect(refs).toEqual(["A1"]);
  });

  it("空单元格按空值参与运算（算术按 0）", () => {
    expect(evaluatePrintFormula("=A1+1", { data, readCell: () => null })).toBe("1");
  });

  it("区间只允许作为聚合函数参数", () => {
    expect(evaluatePrintFormula("=SUM(A1:B2)", { data, readCell })).toBe("10");
    expect(evaluatePrintFormula("=COUNT(A1:B2)", { data, readCell })).toBe("3");
    expect(evaluatePrintFormula("=A1:B2", { data, readCell })).toBeNull();
  });

  it("缺少取值器时单元格引用求值失败", () => {
    expect(evaluatePrintFormula("=A1*2", data)).toBeNull();
  });

  it("取值器返回公式原文时继续递归求值", () => {
    const cells: Record<string, string> = { A1: "=B1+1", B1: "2" };
    expect(evaluatePrintFormula("=A1", { data, readCell: ref => cells[ref] ?? null })).toBe("3");
  });

  it("循环引用输出 #CIRCULAR 且只告警一次", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const cells: Record<string, string> = { A1: "=B1", B1: "=A1" };
    expect(evaluatePrintFormula("=A1", { data, readCell: ref => cells[ref] ?? null })).toBe("#CIRCULAR");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("函数调用与嵌套", () => {
  it("参数可以是表达式，支持嵌套", () => {
    expect(evaluatePrintFormula("=(SUM(items.amount)+amount)*1.13", data)).toBe("147.465");
    expect(evaluatePrintFormula("=SUM(SUM(items.amount), qty)", data)).toBe("33.5");
    expect(evaluatePrintFormula("=SUM(items.amount)/COUNT(items.amount)", data)).toBe("15.25");
  });

  it("单元格引用参与聚合", () => {
    const cells: Record<string, string | number> = { A1: 1, B1: 2, A2: 3, B2: 4 };
    expect(evaluatePrintFormula("=SUM(A1:B2)*2", { data, readCell: ref => cells[ref] ?? null })).toBe("20");
  });

  it("ROUND 未注册按未知函数处理（不新增内置）", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(evaluatePrintFormula("=ROUND(SUM(items.amount),2)", data)).toBeNull();
    expect(getPrintFormula("ROUND")).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("未知函数与语法错误返回 null", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(evaluatePrintFormula("=NOPE(1)", data)).toBeNull();
    expect(evaluatePrintFormula("=SUM(items.amount", data)).toBeNull();
    expect(evaluatePrintFormula("=1+", data)).toBeNull();
    expect(evaluatePrintFormula("=1 2", data)).toBeNull();
    expect(evaluatePrintFormula("=1@2", data)).toBeNull();
    expect(evaluatePrintFormula("SUM(items.amount)", data)).toBeNull();
    expect(evaluatePrintFormula("=", data)).toBeNull();
    warn.mockRestore();
  });
});

describe("业务注册扩展", () => {
  it("多参数、字面量与表达式参数（保留旧 ctx 语义）", () => {
    registerPrintFormulas([
      {
        name: "TAX",
        label: "含税金额 TAX",
        description: "按明细金额合计乘以（1+税率）得出含税金额，保留两位小数",
        params: [
          { name: "明细字段", desc: "明细表字段路径，格式：子表编码.字段", example: "items.amount" },
          { name: "税率", desc: "小数形式的税率，如 0.13", example: "0.13" }
        ],
        example: "=TAX(items.amount, 0.13)",
        evaluate: (args: string[], ctx: PrintFormulaContext) => {
          const sum = ctx
            .column(args[0])
            .map(value => Number(value))
            .filter(value => Number.isFinite(value))
            .reduce((total, value) => total + value, 0);
          const rate = Number(ctx.resolve(args[1]));
          return (sum * (1 + rate)).toFixed(2);
        }
      },
      {
        name: "PRE",
        label: "前缀 PRE",
        description: "在字段值前拼接固定前缀",
        params: [{ name: "值", desc: "字段路径或引号字符串", example: '"a,b"' }],
        example: '=PRE("a,b")',
        evaluate: (args: string[], ctx: PrintFormulaContext) => `前缀-${ctx.resolve(args[0])}`
      },
      {
        name: "DOUBLE",
        label: "两倍 DOUBLE",
        description: "把参数表达式的结果乘以 2",
        params: [{ name: "值", desc: "任意表达式" }],
        evaluate: (args: string[], ctx: PrintFormulaContext) => Number(ctx.resolve(args[0])) * 2
      },
      {
        name: "ROWVAL",
        label: "行值 ROWVAL",
        description: "按字段路径解析值，明细行上下文取当前行",
        params: [{ name: "字段", desc: "字段路径" }],
        evaluate: (args: string[], ctx: PrintFormulaContext) => String(ctx.resolve(args[0]) ?? "")
      },
      {
        name: "COLSUM",
        label: "整列合计 COLSUM",
        description: "按 ctx.column 取整列合计，保持旧语义",
        params: [{ name: "字段", desc: "字段路径" }],
        evaluate: (args: string[], ctx: PrintFormulaContext) =>
          ctx.column(args[0]).reduce((total, value) => total + (Number(value) || 0), 0)
      }
    ]);

    expect(evaluatePrintFormula("=TAX(items.amount, 0.13)", data)).toBe("34.46");
    // 引号内的逗号不拆分参数
    expect(evaluatePrintFormula('=PRE("a,b")', data)).toBe("前缀-a,b");
    // 业务函数参数可以是表达式与嵌套函数
    expect(evaluatePrintFormula("=DOUBLE(SUM(items.amount))", data)).toBe("61");
    // 行上下文对 ctx.resolve 生效，ctx.column 仍是整列
    const context = { data, row: { amount: 7 } };
    expect(evaluatePrintFormula("=ROWVAL(items.amount)", context)).toBe("7");
    expect(evaluatePrintFormula("=COLSUM(items.amount)", context)).toBe("30.5");
    expect(getPrintFormula("tax")?.label).toBe("含税金额 TAX");
    expect(getPrintFormulaList().map(item => item.name)).toContain("TAX");
  });

  it("求值抛错返回 null 并告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    registerPrintFormulas([
      {
        name: "BOOM",
        label: "异常测试",
        description: "求值抛错时回退原文，用于验证异常兜底",
        params: [],
        evaluate: () => {
          throw new Error("boom");
        }
      }
    ]);
    expect(evaluatePrintFormula("=BOOM()", data)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("签名与参数占位由 params 生成（可选参数用方括号）", () => {
    const tax = getPrintFormula("TAX")!;
    expect(getPrintFormulaSignature(tax)).toBe("=TAX(明细字段, 税率)");
    expect(getPrintFormulaArgHint(tax)).toBe("如：items.amount");
    const sum = getPrintFormula("SUM")!;
    expect(getPrintFormulaSignature(sum)).toBe("=SUM(明细字段)");
    const boom = getPrintFormula("BOOM")!;
    expect(getPrintFormulaSignature(boom)).toBe("=BOOM()");
    expect(getPrintFormulaArgHint(boom)).toBe("无参数，直接插入");
  });

  it("注册校验：撞名/非法名称/缺实现/缺 label/缺说明/缺参数说明直接抛错", () => {
    expect(() =>
      registerPrintFormulas([
        { name: "sum", label: "重复", description: "重复注册", params: [], evaluate: () => "" }
      ])
    ).toThrow(/已被注册/);
    expect(() =>
      registerPrintFormulas([{ name: "1X", label: "非法", description: "非法名称", params: [], evaluate: () => "" }])
    ).toThrow(/不合法/);
    expect(() =>
      registerPrintFormulas([
        { name: "NOVALIDATE", label: "缺实现", description: "缺实现", params: [], evaluate: undefined as never }
      ])
    ).toThrow(/缺少 evaluate/);
    expect(() =>
      registerPrintFormulas([{ name: "NOLABEL", label: "  ", description: "缺 label", params: [], evaluate: () => "" }])
    ).toThrow(/缺少 label/);
    expect(() =>
      registerPrintFormulas([{ name: "NODESC", label: "缺说明", description: "  ", params: [], evaluate: () => "" }])
    ).toThrow(/缺少 description/);
    expect(() =>
      registerPrintFormulas([
        { name: "NOPARAMS", label: "缺参数", description: "缺参数说明", params: undefined as never, evaluate: () => "" }
      ])
    ).toThrow(/缺少 params/);
    expect(() =>
      registerPrintFormulas([
        {
          name: "NOPARAMDESC",
          label: "参数缺说明",
          description: "参数缺说明",
          params: [{ name: "字段", desc: " " }],
          evaluate: () => ""
        }
      ])
    ).toThrow(/缺少 desc/);
  });
});

describe("validatePrintFormula", () => {
  registerPrintFormulas([
    {
      name: "OPT",
      label: "可选参数 OPT",
      description: "验证可选参数缺失时仍可写入",
      params: [
        { name: "必填", desc: "必填参数，如主表字段" },
        { name: "可选", desc: "可选参数，留空即用默认值", optional: true }
      ],
      evaluate: (args: string[], ctx: PrintFormulaContext) => String(ctx.resolve(args[0]) ?? "")
    }
  ]);

  it("空文本与格式错误", () => {
    expect(validatePrintFormula("").ok).toBe(false);
    expect(validatePrintFormula("   ").message).toMatch(/以 = 开头/);
    expect(validatePrintFormula("SUM(items.amount)").message).toMatch(/格式应为/);
    expect(validatePrintFormula("=   ").message).toMatch(/= 后输入表达式/);
  });

  it("合法表达式通过", () => {
    expect(validatePrintFormula("=(SUM(items.amount)+amount)*1.13")).toEqual({ ok: true, message: "" });
    expect(validatePrintFormula("=A1*B1")).toEqual({ ok: true, message: "" });
    expect(validatePrintFormula("=SUM(A1:B5)")).toEqual({ ok: true, message: "" });
    expect(validatePrintFormula("=TAX(items.amount, 0.13)")).toEqual({ ok: true, message: "" });
    expect(validatePrintFormula("=OPT(qty)").ok).toBe(true);
    expect(validatePrintFormula("=BOOM()").ok).toBe(true);
    expect(validatePrintFormula("=TRUE").ok).toBe(true);
    expect(validatePrintFormula('=PRE("a,b")').ok).toBe(true);
  });

  it("括号与语法错误给出中文提示", () => {
    expect(validatePrintFormula("=SUM(items.amount").message).toMatch(/缺少右括号/);
    expect(validatePrintFormula("=1+").message).toMatch(/表达式不完整/);
    expect(validatePrintFormula("=1 2").message).toMatch(/缺少运算符/);
    expect(validatePrintFormula("=1@2").message).toMatch(/非法字符/);
    expect(validatePrintFormula('= "abc').message).toMatch(/右引号/);
    expect(validatePrintFormula("=1<2").message).toMatch(/比较运算符/);
    expect(validatePrintFormula('="a"&"b"').message).toMatch(/字符串拼接/);
  });

  it("未知函数与区间格式错误", () => {
    const unknown = validatePrintFormula("=ROUND(SUM(items.amount), 2)");
    expect(unknown.ok).toBe(false);
    expect(unknown.message).toMatch(/未注册的函数 ROUND/);
    expect(validatePrintFormula("=NOPE(1)").message).toMatch(/未注册的函数 NOPE/);
    expect(validatePrintFormula("=SUM(A1:)").message).toMatch(/区间格式错误/);
  });

  it("区间只能作为聚合函数参数", () => {
    const result = validatePrintFormula("=A1:B5+1");
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/只能作为聚合函数/);
    expect(validatePrintFormula("=TAX(A1:B5, 0.13)").message).toMatch(/只能作为聚合函数/);
  });

  it("聚合参数类型不匹配", () => {
    const result = validatePrintFormula('=SUM("abc")');
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/不能是字符串常量/);
  });

  it("缺必填参数时给出参数名与说明", () => {
    const result = validatePrintFormula("=TAX(items.amount)");
    expect(result.ok).toBe(false);
    expect(result.message).toContain("税率");
    expect(result.message).toContain("小数形式的税率");
    expect(validatePrintFormula("=SUM()").message).toMatch(/缺少参数「明细字段」/);
  });
});

describe("单元格坐标工具", () => {
  it("0 基行列转 A1", () => {
    expect(toCellRef(0, 0)).toBe("A1");
    expect(toCellRef(1, 1)).toBe("B2");
    expect(toCellRef(9, 26)).toBe("AA10");
    expect(toCellRef(0, 27)).toBe("AB1");
  });

  it("A1 解析支持 $ 与大小写", () => {
    expect(parseCellRef("A1")).toEqual({ row: 0, col: 0 });
    expect(parseCellRef("$B$2")).toEqual({ row: 1, col: 1 });
    expect(parseCellRef("a1")).toEqual({ row: 0, col: 0 });
    expect(parseCellRef("AA10")).toEqual({ row: 9, col: 26 });
    expect(parseCellRef("A")).toBeNull();
    expect(parseCellRef("1A")).toBeNull();
    expect(parseCellRef("A0")).toBeNull();
    expect(parseCellRef("")).toBeNull();
  });
});
