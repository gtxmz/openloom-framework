import { describe, expect, it } from "vitest";
import {
  buildFilePreviewUrl,
  buildImagePlaceholder,
  buildImageUrls,
  collectImageFieldRefs,
  parseImagePlaceholder
} from "../imageField";

describe("业务字段图片占位符", () => {
  it("识别主表字段与明细字段的占位符", () => {
    expect(parseImagePlaceholder("[IMG:photo]")).toBe("photo");
    expect(parseImagePlaceholder("  [IMG:items.photo]  ")).toBe("items.photo");
  });

  it("普通字段占位符与普通文本不当作图片", () => {
    expect(parseImagePlaceholder("[photo]")).toBeNull();
    expect(parseImagePlaceholder("图片")).toBeNull();
    expect(parseImagePlaceholder("[IMG:photo] 后置文本")).toBeNull();
    expect(parseImagePlaceholder("")).toBeNull();
  });

  it("占位符与解析互为逆运算", () => {
    expect(parseImagePlaceholder(buildImagePlaceholder("items.photo"))).toBe("items.photo");
  });
});

describe("文件地址拼接", () => {
  it("带上数据上下文与模型归属", () => {
    const url = buildFilePreviewUrl("123456", { dataId: "88", modelId: "99" });
    expect(url).toBe("/api/common/file?id=123456&attachment=false&contextType=BIZ_DATA&contextId=88&contextModelId=99");
  });

  it("缺上下文时只保留文件参数", () => {
    const url = buildFilePreviewUrl("123456");
    expect(url).toBe("/api/common/file?id=123456&attachment=false&contextType=BIZ_DATA");
  });
});

describe("字段值转图片地址", () => {
  const ctx = { dataId: "88", modelId: "99" };

  it("单个文件 ID 拼成同源预览地址", () => {
    expect(buildImageUrls("123456", ctx)).toEqual([
      "/api/common/file?id=123456&attachment=false&contextType=BIZ_DATA&contextId=88&contextModelId=99"
    ]);
  });

  it("数组字段多图按顺序展开", () => {
    const urls = buildImageUrls(["123456", "654321"], ctx);
    expect(urls).toHaveLength(2);
    expect(urls[0]).toContain("id=123456");
    expect(urls[1]).toContain("id=654321");
  });

  it("JSON 数组字符串与逗号拼接的存量值都能展开", () => {
    expect(buildImageUrls('["123456","654321"]', ctx)).toHaveLength(2);
    expect(buildImageUrls("123456,654321", ctx)).toHaveLength(2);
  });

  it("已存完整地址的值原样输出", () => {
    const values = ["data:image/png;base64,AAAA", "https://example.com/a.png", "/uploads/a.png"];
    expect(buildImageUrls(values, ctx)).toEqual(values);
  });

  it("空值与非文件 ID 文本不产生图片（避免坏图）", () => {
    expect(buildImageUrls("", ctx)).toEqual([]);
    expect(buildImageUrls(null, ctx)).toEqual([]);
    expect(buildImageUrls("示例文本", ctx)).toEqual([]);
    expect(buildImageUrls(["示例文本", "123456"], ctx)).toHaveLength(1);
  });

  it("兼容 { id } 形态的文件对象", () => {
    expect(buildImageUrls([{ id: "123456" }], ctx)).toHaveLength(1);
  });
});

describe("模板里的图片字段收集", () => {
  it("跨工作表扫描并去重", () => {
    const workbook = {
      sheets: {
        s1: {
          cellData: {
            "0": { "0": { v: "[IMG:photo]" }, "1": "[IMG:items.pic]" },
            "1": { "0": { v: "普通文本" } }
          }
        },
        s2: { cellData: { "2": { "3": { v: "[IMG:photo]" } } } }
      }
    };
    expect(collectImageFieldRefs(workbook)).toEqual(["photo", "items.pic"]);
  });

  it("没有图片占位符时返回空数组", () => {
    expect(collectImageFieldRefs({ sheets: {} })).toEqual([]);
    expect(collectImageFieldRefs(null)).toEqual([]);
  });
});
