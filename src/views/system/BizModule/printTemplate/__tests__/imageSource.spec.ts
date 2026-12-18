import { describe, expect, it } from "vitest";
import { estimateDataUrlBytes, fitImageSize, isImageFile } from "../imageSource";

describe("打印模板图片资源", () => {
  it("小图不放大", () => {
    expect(fitImageSize(320, 200)).toEqual({ width: 320, height: 200 });
  });

  it("超过最长边按比例缩放", () => {
    expect(fitImageSize(1600, 800, 800)).toEqual({ width: 800, height: 400 });
    expect(fitImageSize(300, 1600, 800)).toEqual({ width: 150, height: 800 });
  });

  it("尺寸异常回退为 1px", () => {
    expect(fitImageSize(0, 0)).toEqual({ width: 1, height: 1 });
    expect(fitImageSize(Number.NaN, 100)).toEqual({ width: 1, height: 100 });
  });

  it("按 base64 长度估算体积并扣除填充", () => {
    expect(estimateDataUrlBytes("data:image/png;base64,AAAA")).toBe(3);
    expect(estimateDataUrlBytes("data:image/png;base64,AAA=")).toBe(2);
    expect(estimateDataUrlBytes("data:image/png;base64,AA==")).toBe(1);
    expect(estimateDataUrlBytes("")).toBe(0);
  });

  it("只接受图片类型文件", () => {
    expect(isImageFile(new File(["x"], "a.png", { type: "image/png" }))).toBe(true);
    expect(isImageFile(new File(["x"], "a.pdf", { type: "application/pdf" }))).toBe(false);
  });
});
