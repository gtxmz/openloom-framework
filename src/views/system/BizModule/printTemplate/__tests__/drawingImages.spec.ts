import { describe, expect, it } from "vitest";
import { DRAWING_RESOURCE_NAME, measureDrawingExtent, parseDrawingImages, type PrintDrawingImage } from "../drawingImages";

/** 构造单元格锚点 */
const anchor = (row: number, column: number) => ({
  from: { row, column, rowOffset: 2, columnOffset: 3 },
  to: { row, column, rowOffset: 22, columnOffset: 43 }
});

/** 构造绘图插件资源 */
const resource = (data: unknown) => [{ name: DRAWING_RESOURCE_NAME, data }];

describe("工作表图片解析", () => {
  it("从 resources 读出图片的锚点与尺寸", () => {
    const data = {
      sheet1: {
        data: {
          img1: {
            source: "data:image/png;base64,AAAA",
            sheetTransform: anchor(3, 2),
            transform: { width: 120, height: 60, angle: 0 }
          }
        },
        order: ["img1"]
      }
    };
    const images = parseDrawingImages({ resources: resource(JSON.stringify(data)) });
    expect(images.sheet1).toHaveLength(1);
    expect(images.sheet1[0]).toMatchObject({
      id: "img1",
      sheetId: "sheet1",
      source: "data:image/png;base64,AAAA",
      anchor: { row: 3, column: 2, rowOffset: 2, columnOffset: 3 },
      width: 120,
      height: 60,
      angle: 0
    });
  });

  it("按 order 排序，缺 order 时按键顺序", () => {
    const data = {
      sheet1: {
        data: {
          a: { source: "a", sheetTransform: anchor(1, 1), transform: { width: 10, height: 10 } },
          b: { source: "b", sheetTransform: anchor(2, 2), transform: { width: 10, height: 10 } }
        },
        order: ["b", "a"]
      }
    };
    const images = parseDrawingImages({ resources: resource(data) });
    expect(images.sheet1.map(image => image.id)).toEqual(["b", "a"]);
  });

  it("丢弃缺图源、缺锚点、尺寸非正的图片", () => {
    const data = {
      sheet1: {
        data: {
          noSource: { sheetTransform: anchor(1, 1), transform: { width: 10, height: 10 } },
          noAnchor: { source: "x", transform: { width: 10, height: 10 } },
          zeroSize: { source: "x", sheetTransform: anchor(1, 1), transform: { width: 0, height: 10 } }
        },
        order: ["noSource", "noAnchor", "zeroSize"]
      }
    };
    expect(parseDrawingImages({ resources: resource(JSON.stringify(data)) })).toEqual({});
  });

  it("多个工作表分别归类", () => {
    const data = {
      sheet1: {
        data: { a: { source: "a", sheetTransform: anchor(1, 1), transform: { width: 10, height: 10 } } },
        order: ["a"]
      },
      sheet2: {
        data: { b: { source: "b", sheetTransform: anchor(2, 2), transform: { width: 10, height: 10 } } },
        order: ["b"]
      }
    };
    const images = parseDrawingImages({ resources: resource(JSON.stringify(data)) });
    expect(Object.keys(images).sort()).toEqual(["sheet1", "sheet2"]);
  });

  it("非本插件的资源与非法 JSON 都被忽略", () => {
    expect(parseDrawingImages({ resources: [{ name: "OTHER", data: "{}" }] })).toEqual({});
    expect(parseDrawingImages({ resources: resource("{not json") })).toEqual({});
    expect(parseDrawingImages({})).toEqual({});
  });
});

describe("图片锚点范围", () => {
  /** 构造打印用图片（只关心锚点） */
  const image = (row: number, column: number): PrintDrawingImage => ({
    id: `${row}-${column}`,
    sheetId: "sheet1",
    source: "x",
    anchor: { row, column, rowOffset: 0, columnOffset: 0 },
    width: 100,
    height: 100,
    angle: 0
  });

  it("取锚点行列的最大值", () => {
    expect(measureDrawingExtent([image(2, 5), image(8, 1)])).toEqual({ maxRow: 8, maxCol: 5 });
  });

  it("没有图片时返回 -1", () => {
    expect(measureDrawingExtent([])).toEqual({ maxRow: -1, maxCol: -1 });
  });
});
