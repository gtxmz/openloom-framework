/**
 * 脏值判定（乐观锁载荷策略）的双端语义一致性测试。
 *
 * `pickDirtyData` 决定「哪些字段进提交载荷」，后端 `FieldPermService.unchanged` 决定
 * 「只读字段值未变则不算越权」——两者是同一个判定的两端。一旦漂移，就会出现前端判脏、
 * 后端判越权，把合法提交拒掉；或前端判未变、后端收到旧值，把别人的改动冲掉。
 *
 * 共享用例来自 ConditionGroupEditor/__tests__/field-perm-cases.json 的 dirtyCases，
 * 真源在后端仓库 core/src/test/resources，由 scripts/sync-field-perm-cases.mjs 复制并校验 SHA-256
 * （哈希断言在 ConditionGroupEditor/__tests__/evaluate.test.ts 里，此处不重复）。
 * 后端 FieldPermEvaluatorTest.changedJudgementMatchesSharedCases 跑的是同一批断言。
 *
 * 本文件后半部分是前端单侧增强：嵌套结构兜底、子表整表指纹、可编辑过滤与载荷形态，
 * 后端没有对应实现（或口径不同），因此不进共享用例。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { PageSchema } from "@/components/designer/types";
import {
  defaultForField,
  enableDetailViewForCreate,
  normalizeBizData,
  pickDirtyData,
  shouldUseCreateDetailView,
} from "../bizFormData";

interface DirtyCase {
  id: string;
  desc: string;
  fieldKey: string;
  type?: string;
  baseline: unknown;
  submitted: unknown;
  expectedChanged: boolean;
}

const fixtureUrl = new URL("../../../../ConditionGroupEditor/__tests__/field-perm-cases.json", import.meta.url);
const fixture = JSON.parse(readFileSync(fileURLToPath(fixtureUrl), "utf8")) as { dirtyCases: DirtyCase[] };

/** 构造最小可用的模型字段（pickDirtyData 只读 fieldKey 与 type） */
function field(fieldKey: string, type?: string): BizDataModelField {
  return {
    id: fieldKey,
    modelId: "1",
    name: fieldKey,
    fieldKey,
    type: type as BizDataModelField["type"],
    required: false,
  };
}

describe("共享用例集", () => {
  it("dirtyCases 非空（防止用例被清空后测试静默通过）", () => {
    expect(fixture.dirtyCases.length).toBeGreaterThan(0);
  });
});

describe.each(fixture.dirtyCases)("脏值判定 [$id] $desc", c => {
  it("与后端 FieldPermService.unchanged 一致", () => {
    const fields = [field(c.fieldKey, c.type)];
    const payload = pickDirtyData({ [c.fieldKey]: c.submitted }, { [c.fieldKey]: c.baseline }, fields);
    expect(c.fieldKey in payload).toBe(c.expectedChanged);
  });
});

/**
 * OBJECT 字段的表单值是 {id,label} 对象，字符串归一化对它一律返回空——两侧都空时
 * 必须退回结构比较，否则用户换了关联对象也永远提交不上去（后端 FieldPermService
 * 只对「只读字段被改」做越权判定，OBJECT 字段的可编辑性另有校验，因此这层兜底只在前端）。
 */
describe("嵌套结构兜底", () => {
  const fields = [field("ref_row", "OBJECT")];

  it("换了关联对象判已变", () => {
    const value = { id: "2", label: "李四" };
    expect(pickDirtyData({ ref_row: value }, { ref_row: { id: "1", label: "张三" } }, fields)).toEqual({ ref_row: value });
  });

  it("关联对象没动就不进载荷", () => {
    const value = { id: "1", label: "张三" };
    expect(pickDirtyData({ ref_row: value }, { ref_row: { id: "1", label: "张三" } }, fields)).toEqual({});
  });

  it("基线为空、当前选中了对象判已变", () => {
    expect(pickDirtyData({ ref_row: { id: "1" } }, { ref_row: null }, fields)).toEqual({ ref_row: { id: "1" } });
  });

  it("空对象与 null 判已变（保守方向：宁可多提交一次）", () => {
    expect(pickDirtyData({ ref_row: {} }, { ref_row: null }, fields)).toEqual({ ref_row: {} });
  });

  it("标量的空白形态不触发结构兜底", () => {
    expect(pickDirtyData({ amount: "" }, { amount: null }, [field("amount", "INTEGER")])).toEqual({});
    expect(pickDirtyData({ ids: [] }, { ids: null }, [field("ids", "ARRAY_1000")])).toEqual({});
  });
});

/**
 * 子表是整表粒度：未变就不提交。否则后端整表删插一遍，明细行 ID 全变，
 * 变更审计里会出现一整页无意义的「删除+新增」。
 * 指纹剔除服务端内置列（明细每次保存都重排，留着会让子表永远判脏），拿不准就判脏。
 */
describe("子表整表指纹", () => {
  const fields = [field("amount", "DECIMAL")];
  const options = { subKeys: ["detail"] };
  const baseline = { detail: [{ id: "1", master_id: "9", name: "A", qty: 2, create_time: "2026-01-01 00:00:00" }] };

  it("服务端内置列变化不算脏", () => {
    const current = { detail: [{ id: "2", master_id: "9", name: "A", qty: 2, create_time: "2026-02-02 00:00:00" }] };
    expect(pickDirtyData(current, baseline, fields, options)).toEqual({});
  });

  it("业务列的等价写法不算脏", () => {
    expect(pickDirtyData({ detail: [{ ...baseline.detail[0], qty: "2" }] }, baseline, fields, options)).toEqual({});
  });

  it("改了单元格判脏", () => {
    const current = { detail: [{ ...baseline.detail[0], qty: 3 }] };
    expect(pickDirtyData(current, baseline, fields, options)).toEqual(current);
  });

  it("增行与删行都判脏", () => {
    expect(pickDirtyData({ detail: [...baseline.detail, { name: "B", qty: 1 }] }, baseline, fields, options).detail).toHaveLength(2);
    expect(pickDirtyData({ detail: [] }, baseline, fields, options)).toEqual({ detail: [] });
  });

  it("行序变化判脏（整表删插后顺序即语义）", () => {
    const two = { detail: [{ name: "A", qty: 1 }, { name: "B", qty: 2 }] };
    const reversed = { detail: [{ name: "B", qty: 2 }, { name: "A", qty: 1 }] };
    expect(pickDirtyData(reversed, two, fields, options)).toEqual(reversed);
  });

  it("基线缺列时判脏（拿不准就提交，退回今天的行为）", () => {
    expect(pickDirtyData({ detail: [] }, {}, fields, options)).toEqual({ detail: [] });
  });
});

/**
 * 字段权限的整表载荷裁剪：隐藏/只读列在「当前值」与「基线值」两端同时剔除，
 * 否则用户看不到（或改不了）的列会让整子表永远判脏，每次保存都整表重写。
 */
describe("子表载荷裁剪（字段权限）", () => {
  const fields = [field("amount", "DECIMAL")];
  const options = {
    subKeys: ["detail"],
    subRowFilter: (_key: string, rows: any[]) =>
      rows.map(row => {
        const picked: Record<string, any> = {};
        for (const key of ["id", "qty"]) if (key in row) picked[key] = row[key];
        return picked;
      })
  };

  it("被裁掉的隐藏/只读列不构成明细变化", () => {
    const baseline = { detail: [{ id: "1", qty: 2, remark: "原值" }] };
    const current = { detail: [{ id: "1", qty: 2, remark: "用户不可见的列被脚本改了" }] };
    expect(pickDirtyData(current, baseline, fields, options)).toEqual({});
  });

  it("可写列变化照常提交，载荷为裁剪后的行（保留服务端列）", () => {
    const baseline = { detail: [{ id: "1", qty: 2, remark: "原值" }] };
    const current = { detail: [{ id: "1", qty: 3, remark: "原值" }] };
    expect(pickDirtyData(current, baseline, fields, options)).toEqual({ detail: [{ id: "1", qty: 3 }] });
  });

  it("新增/删除行在裁剪后仍判脏（行数变化）", () => {
    const baseline = { detail: [{ id: "1", qty: 2 }] };
    expect(pickDirtyData({ detail: [...baseline.detail, { qty: 1 }] }, baseline, fields, options).detail).toHaveLength(2);
    expect(pickDirtyData({ detail: [] }, baseline, fields, options)).toEqual({ detail: [] });
  });
});

describe("载荷过滤与形态", () => {
  const fields = [field("amount", "DECIMAL"), field("remark", "TEXT")];

  it("只读字段即使用户改了也不进载荷", () => {
    const payload = pickDirtyData({ amount: 200, remark: "改过" }, { amount: 100, remark: "" }, fields, {
      editable: key => key === "remark",
    });
    expect(payload).toEqual({ remark: "改过" });
  });

  it("视图里的辅助绑定字段被丢弃", () => {
    expect(pickDirtyData({ amount: 200, helperText: "x" }, { amount: 100 }, fields)).toEqual({ amount: 200 });
  });

  it("数值型清空必须显式提交 null（丢键=该列不进 SET=旧值残留）", () => {
    expect(pickDirtyData({ amount: "" }, { amount: 100 }, fields)).toEqual({ amount: null });
  });

  it("布尔值提交真布尔而不是 tinyint 形态", () => {
    expect(pickDirtyData({ enabled: 1 }, { enabled: false }, [field("enabled", "BOOLEAN")])).toEqual({ enabled: true });
  });

  it("整单未动时载荷为空对象（后端据此跳过 CAS，不空涨版本号）", () => {
    const row = { amount: 100, remark: "原样" };
    expect(pickDirtyData({ ...row }, row, fields)).toEqual({});
  });
});

/**
 * 日期型空值：空串交给 JDBC 会被数据库判为非法日期，默认值与提交载荷必须落 null。
 * 文本列的空串是有效值，口径不能一起改。
 */
describe("日期型空值", () => {
  it("日期/时间字段默认值为 null", () => {
    expect(defaultForField(field("plan_start_time", "DATETIME"))).toBeNull();
    expect(defaultForField(field("plan_date", "DATE"))).toBeNull();
    expect(defaultForField(field("plan_time", "TIME"))).toBeNull();
  });

  it("插入载荷丢弃日期空串，文本空串保留", () => {
    const fields = [field("plan_start_time", "DATETIME"), field("remark", "TEXT")];
    expect(normalizeBizData({ plan_start_time: "", remark: "" }, fields)).toEqual({ remark: "" });
  });

  it("更新时日期清空必须显式提交 null（丢键会残留旧值）", () => {
    const fields = [field("plan_start_time", "DATETIME")];
    expect(pickDirtyData({ plan_start_time: "" }, { plan_start_time: "2026-10-20 08:00:00" }, fields)).toEqual({
      plan_start_time: null
    });
  });

  it("日期值等价写法不产生载荷", () => {
    const fields = [field("plan_start_time", "DATETIME")];
    expect(
      pickDirtyData({ plan_start_time: "2026-10-20T08:00:00" }, { plan_start_time: "2026-10-20 08:00:00" }, fields)
    ).toEqual({});
  });
});

/**
 * 布尔值：PC 开关默认发射字符串 "true"/"false"（activeValue/inactiveValue），
 * 旧逻辑只认 true/1/"1"，把 "true" 判成 false——开启状态被写成关闭。
 */
describe("布尔归一", () => {
  const fields = [field("enabled", "BOOLEAN")];

  it("字符串 true/false 按语义归一", () => {
    expect(normalizeBizData({ enabled: "true" }, fields)).toEqual({ enabled: true });
    expect(normalizeBizData({ enabled: "false" }, fields)).toEqual({ enabled: false });
    expect(normalizeBizData({ enabled: "TRUE" }, fields)).toEqual({ enabled: true });
  });

  it("数字与常见真值文本", () => {
    expect(normalizeBizData({ enabled: 1 }, fields)).toEqual({ enabled: true });
    expect(normalizeBizData({ enabled: "1" }, fields)).toEqual({ enabled: true });
    expect(normalizeBizData({ enabled: "0" }, fields)).toEqual({ enabled: false });
    expect(normalizeBizData({ enabled: "yes" }, fields)).toEqual({ enabled: true });
    expect(normalizeBizData({ enabled: "n" }, fields)).toEqual({ enabled: false });
    expect(normalizeBizData({ enabled: "" }, fields)).toEqual({ enabled: false });
  });

  it("脏值载荷同样提交真布尔", () => {
    expect(pickDirtyData({ enabled: "true" }, { enabled: false }, fields)).toEqual({ enabled: true });
    expect(pickDirtyData({ enabled: "false" }, { enabled: true }, fields)).toEqual({ enabled: false });
  });
});

/** 详情视图复用为新增表单：未配工作流时以详情视图渲染，新增态放开设计期只读 */
describe("详情视图复用为新增", () => {
  it("仅列表未配工作流且后端未返回节点视图时启用", () => {
    expect(shouldUseCreateDetailView({ workflowId: "", source: "auto", detailViewCode: "V1" })).toBe(true);
    expect(shouldUseCreateDetailView({ workflowId: "9", source: "auto", detailViewCode: "V1" })).toBe(false);
    expect(shouldUseCreateDetailView({ workflowId: "", source: "view", detailViewCode: "V1" })).toBe(false);
    expect(shouldUseCreateDetailView({ workflowId: "", source: "auto", detailViewCode: "" })).toBe(false);
  });

  it("放开模型字段与明细容器的设计期只读，保留隐藏/必填与内置字段", () => {
    const schema = {
      components: [
        {
          id: "input-name",
          type: "input",
          field: "name",
          input: true,
          props: { disabled: true, readonly: true, required: true },
        },
        {
          id: "input-createBy",
          type: "input",
          field: "createBy",
          input: true,
          props: { disabled: true, readonly: true },
        },
        {
          id: "rows-items",
          type: "dynamicRows",
          field: "items",
          props: { disabled: true, readonly: true },
        },
        {
          id: "layout",
          type: "formLayout",
          children: [
            {
              id: "input-remark",
              type: "input",
              field: "remark",
              input: true,
              props: { readonly: true, hidden: true },
            },
          ],
        },
      ],
    } as unknown as PageSchema;
    const fields = [
      { ...field("name", "STRING"), builtIn: false },
      { ...field("createBy", "STRING"), builtIn: true },
      { ...field("remark", "STRING"), builtIn: false },
    ];

    enableDetailViewForCreate(schema, fields, ["items"]);

    const [name, createBy, rows, layout] = schema.components!;
    expect(name.props).toMatchObject({ disabled: false, readonly: false, required: true });
    expect(createBy.props).toMatchObject({ disabled: true, readonly: true });
    expect(rows.props).toMatchObject({ disabled: false, readonly: false });
    expect(layout.children![0].props).toMatchObject({ readonly: false, hidden: true });
  });
});
