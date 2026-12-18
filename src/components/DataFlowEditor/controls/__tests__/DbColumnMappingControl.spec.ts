/**
 * 列映射控件核心纯函数单测：旧行兼容解析、空行丢弃、同名映射与目标列占用/大小写规则。
 */
import { describe, expect, it } from "vitest";
import {
  buildColumnMappings,
  isBlankMapping,
  parseColumnMappings,
  sameNameMappings,
  type DfColumnMappingRow
} from "../../utils/dbColumnMapping";

describe("parseColumnMappings", () => {
  it("空值解析为空数组，旧行只有 source/target 也兼容", () => {
    expect(parseColumnMappings("")).toEqual([]);
    expect(parseColumnMappings(undefined)).toEqual([]);
    expect(parseColumnMappings('[{"source":"orderNo","target":"order_no"}]')).toEqual([
      { source: "orderNo", target: "order_no" }
    ]);
  });

  it("非法 JSON 与非对象数组返回 null（与空数组区分，供图形化锁定）", () => {
    expect(parseColumnMappings("{bad")).toBeNull();
    expect(parseColumnMappings('"text"')).toBeNull();
    expect(parseColumnMappings("[1,2]")).toBeNull();
    expect(parseColumnMappings('[[{"source":"a"}]]')).toBeNull();
  });

  it("新行键（注释/主键/非空）与未知键原样保留", () => {
    const parsed = parseColumnMappings(
      '[{"source":"id","target":"id","primaryKey":true,"notNull":true,"comment":"主键","extra":1}]'
    );
    expect(parsed).toEqual([
      { source: "id", target: "id", primaryKey: true, notNull: true, comment: "主键", extra: 1 }
    ]);
  });
});

describe("buildColumnMappings", () => {
  it("来源与目标都空的行丢弃，有效行按声明顺序写回", () => {
    const rows: DfColumnMappingRow[] = [
      { source: "a", target: "a" },
      { source: "", target: "" },
      { source: "b", target: "b", primaryKey: true }
    ];
    expect(JSON.parse(buildColumnMappings(rows))).toEqual([
      { source: "a", target: "a" },
      { source: "b", target: "b", primaryKey: true }
    ]);
  });

  it("无有效行输出空串（等价未配置，按同名列写入）", () => {
    expect(buildColumnMappings([{ source: " ", target: "" }])).toBe("");
    expect(isBlankMapping({ source: " ", target: "" })).toBe(true);
  });
});

describe("sameNameMappings", () => {
  it("目标表元数据已加载时只匹配真实存在的同名列（大小写不敏感）", () => {
    const added = sameNameMappings(
      ["ORDER_NO", "qty", "notExist"],
      [{ name: "order_no" }, { name: "qty" }],
      false,
      []
    );
    expect(added).toEqual([
      { source: "ORDER_NO", target: "order_no", comment: "", primaryKey: false, notNull: false },
      { source: "qty", target: "qty", comment: "", primaryKey: false, notNull: false }
    ]);
  });

  it("自动建表且无元数据时按同名新建", () => {
    const added = sameNameMappings(["a", "b"], [], true, []);
    expect(added.map(row => row.target)).toEqual(["a", "b"]);
  });

  it("非自动建表且无元数据时不生成（无法确认目标列）", () => {
    expect(sameNameMappings(["a"], [], false, [])).toEqual([]);
  });

  it("已使用的来源列与被占用的目标列跳过", () => {
    const added = sameNameMappings(
      ["a", "b"],
      [{ name: "a" }, { name: "b" }],
      false,
      [{ source: "a", target: "b" }]
    );
    expect(added).toEqual([]);
  });
});
