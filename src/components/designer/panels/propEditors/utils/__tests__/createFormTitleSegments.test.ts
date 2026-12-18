import { describe, expect, it } from "vitest";
import { CREATE_FORM_TITLE_VARIABLE_KEYS } from "@/components/designer/utils/createFormTitle";
import {
  CREATE_FORM_TITLE_PALETTE,
  CREATE_FORM_TITLE_SINGLETON_TYPES,
  createCreateFormTitleSegment,
  createFormTitleSegmentsToSample,
  parseCreateFormTitle,
  serializeCreateFormTitle,
  type CreateFormTitleSegment
} from "../createFormTitleSegments";

/** 抽出可断言的片段结构（忽略随机 id） */
const shape = (template: string) =>
  parseCreateFormTitle(template).map((segment: CreateFormTitleSegment) => {
    if (segment.type === "text") return { type: segment.type, content: segment.content };
    if (segment.type === "date") return { type: segment.type, format: segment.format };
    return { type: segment.type };
  });

describe("parseCreateFormTitle", () => {
  it("空串解析为空片段", () => {
    expect(parseCreateFormTitle("")).toEqual([]);
  });

  it("纯文本保留为单个文本片段", () => {
    expect(shape("新增客户")).toEqual([{ type: "text", content: "新增客户" }]);
  });

  it("业务变量拆分为变量片段", () => {
    expect(shape("新增{businessName}")).toEqual([{ type: "text", content: "新增" }, { type: "businessName" }]);
  });

  it("日期格式串拆分为 date 片段并携带格式", () => {
    expect(shape("新增{yyyyMMdd}")).toEqual([
      { type: "text", content: "新增" },
      { type: "date", format: "yyyyMMdd" }
    ]);
    expect(shape("{yyyy-MM-dd}")).toEqual([{ type: "date", format: "yyyy-MM-dd" }]);
    expect(shape("{yyyy-MM-dd HH:mm:ss}")).toEqual([{ type: "date", format: "yyyy-MM-dd HH:mm:ss" }]);
  });

  it("相邻占位不产生空文本片段", () => {
    expect(shape("{yyyyMMdd}-{HH:mm:ss}")).toEqual([
      { type: "date", format: "yyyyMMdd" },
      { type: "text", content: "-" },
      { type: "date", format: "HH:mm:ss" }
    ]);
  });

  it("未知占位、旧日期变量与大小写不符保留在文本片段", () => {
    expect(shape("新增{foo}")).toEqual([{ type: "text", content: "新增{foo}" }]);
    expect(shape("{date}")).toEqual([{ type: "text", content: "{date}" }]);
    expect(shape("{BusinessName}")).toEqual([{ type: "text", content: "{BusinessName}" }]);
  });

  it("重复变量与重复日期片段各自成为独立片段", () => {
    expect(shape("{businessName}-{businessName}")).toEqual([
      { type: "businessName" },
      { type: "text", content: "-" },
      { type: "businessName" }
    ]);
    expect(shape("{yyyyMMdd}/{yyyyMMdd}")).toEqual([
      { type: "date", format: "yyyyMMdd" },
      { type: "text", content: "/" },
      { type: "date", format: "yyyyMMdd" }
    ]);
  });
});

describe("serializeCreateFormTitle", () => {
  it("解析后再序列化保持原模板", () => {
    const templates = [
      "",
      "新增客户",
      "新增{businessName}",
      "{yyyyMMdd}-{HH:mm:ss}",
      "{yyyy-MM-dd HH:mm:ss}",
      "新增{foo}",
      "{BusinessName}",
      "{businessName}-{businessName}",
      "{userRealName}于{yyyy-MM-dd HH:mm:ss}新增{businessName}"
    ];
    for (const template of templates) {
      expect(serializeCreateFormTitle(parseCreateFormTitle(template))).toBe(template);
    }
  });

  it("空文本片段不产生多余字符，日期片段回落默认格式", () => {
    expect(
      serializeCreateFormTitle([createCreateFormTitleSegment("text"), createCreateFormTitleSegment("date")])
    ).toBe("{yyyyMMdd}");
  });

  it("缺少格式的日期片段按默认格式序列化", () => {
    expect(serializeCreateFormTitle([{ id: "x", type: "date" }])).toBe("{yyyyMMdd}");
  });
});

describe("CREATE_FORM_TITLE_PALETTE", () => {
  it("依次为固定文本、日期，随后覆盖全部业务变量", () => {
    const types = CREATE_FORM_TITLE_PALETTE.map(item => item.type);
    expect(types).toEqual(["text", "date", ...CREATE_FORM_TITLE_VARIABLE_KEYS]);
  });
});

describe("CREATE_FORM_TITLE_SINGLETON_TYPES", () => {
  it("仅三个业务变量为单例，固定文本与日期可多次", () => {
    expect([...CREATE_FORM_TITLE_SINGLETON_TYPES].sort()).toEqual([...CREATE_FORM_TITLE_VARIABLE_KEYS].sort());
    expect(CREATE_FORM_TITLE_SINGLETON_TYPES).not.toContain("text");
    expect(CREATE_FORM_TITLE_SINGLETON_TYPES).not.toContain("date");
  });
});

describe("createFormTitleSegmentsToSample", () => {
  it("用示例值渲染业务变量", () => {
    expect(createFormTitleSegmentsToSample(parseCreateFormTitle("新增{businessName}"))).toBe("新增客户");
  });

  it("日期片段按当前时间渲染为对应格式", () => {
    expect(createFormTitleSegmentsToSample(parseCreateFormTitle("{yyyy-MM-dd}"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(createFormTitleSegmentsToSample(parseCreateFormTitle("{yyyyMMdd}"))).toMatch(/^\d{8}$/);
  });

  it("空模板与纯空白回落默认标题", () => {
    expect(createFormTitleSegmentsToSample([])).toBe("新增业务数据");
    expect(createFormTitleSegmentsToSample(parseCreateFormTitle("   "))).toBe("新增业务数据");
  });
});
