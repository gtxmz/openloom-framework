/**
 * 网格吸附单测：数据流 14px 网格下节点坐标对齐网格点，工作流不传尺寸时保持原值。
 */
import { describe, expect, it } from "vitest";
import { snapCoord } from "../gridSnap";

describe("snapCoord（坐标吸附网格点）", () => {
  it("不传网格尺寸时原样返回（工作流编辑器无吸附）", () => {
    expect(snapCoord(123.4)).toBe(123.4);
    expect(snapCoord(0)).toBe(0);
  });

  it("非正数网格尺寸不生效", () => {
    expect(snapCoord(123, 0)).toBe(123);
    expect(snapCoord(123, -14)).toBe(123);
  });

  it("14px 网格：就近吸附到网格点", () => {
    expect(snapCoord(0, 14)).toBe(0);
    expect(snapCoord(6, 14)).toBe(0);
    expect(snapCoord(8, 14)).toBe(14);
    expect(snapCoord(20, 14)).toBe(14);
    expect(snapCoord(27, 14)).toBe(28);
    expect(snapCoord(28, 14)).toBe(28);
  });

  it("负坐标按就近吸附", () => {
    expect(snapCoord(-6, 14)).toBe(-0);
    expect(snapCoord(-8, 14)).toBe(-14);
    expect(snapCoord(-28, 14)).toBe(-28);
  });
});
