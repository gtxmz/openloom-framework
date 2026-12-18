import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXCEL_GRID,
  applyExcelBorderPreset,
  cellKey,
  collectMergeSourceKeys,
  collectRectCellKeys,
  cumulativeOffsets,
  isRectMergeValid,
  makeSizes,
  mergeCells,
  mergeExcelCellStyle,
  normalizeExcelGrid,
  parseMeasuredRowHeights,
  raisePaddingMin,
  resolveCellDrawBorders,
  resolveCellStyle,
  resolveExcelCells,
  resolveRowFitFlags,
  resizeExcelGrid,
  unmergeCells,
  type ExcelBorderSide,
  type ExcelGridConfig,
  type ExcelMergeRange
} from "../excelGrid";

/** 画笔：实线 2px 红色 */
const PEN: ExcelBorderSide = { style: "solid", width: 2, color: "#f00" };
/** 网格线回退 */
const GRID_FALLBACK: ExcelBorderSide = { style: "solid", width: 1, color: "#ccc" };

/** 生成指定行列的空白表格 */
function makeGrid(rows: number, cols: number, merges: ExcelMergeRange[] = []): ExcelGridConfig {
  return { rows: makeSizes(rows, 40), cols: makeSizes(cols, 120), merges };
}

/** 网格的全部格键 */
function allKeys(rows: number, cols: number): string[] {
  const keys: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) keys.push(cellKey(r, c));
  return keys;
}

describe("excelGrid 单元格解析", () => {
  it("无合并时锚点覆盖全部格且无被覆盖格", () => {
    const { anchors, coveredKeys } = resolveExcelCells(makeGrid(3, 4));
    expect(anchors).toHaveLength(12);
    expect(coveredKeys.size).toBe(0);
    expect(anchors.map(a => a.key).sort()).toEqual(allKeys(3, 4).sort());
  });

  it("2x2 合并后锚点减少 3、被覆盖格正确", () => {
    const { anchors, coveredKeys } = resolveExcelCells(makeGrid(3, 4, [{ r: 0, c: 0, rowSpan: 2, colSpan: 2 }]));
    expect(anchors).toHaveLength(9);
    expect(anchors.find(a => a.key === cellKey(0, 0))).toMatchObject({ rowSpan: 2, colSpan: 2 });
    expect([...coveredKeys].sort()).toEqual([cellKey(0, 1), cellKey(1, 0), cellKey(1, 1)].sort());
  });

  it("1x1~6x6 网格上锚点与被覆盖格合起来恰好是全部格键且无重复（穷举）", () => {
    for (let rows = 1; rows <= 6; rows++) {
      for (let cols = 1; cols <= 6; cols++) {
        const cases: ExcelMergeRange[][] = [
          [],
          [{ r: 0, c: 0, rowSpan: 2, colSpan: 2 }],
          [
            { r: 0, c: 0, rowSpan: 1, colSpan: Math.min(3, cols) },
            { r: Math.min(1, rows - 1), c: 0, rowSpan: Math.min(2, rows - Math.min(1, rows - 1)), colSpan: 1 }
          ]
        ];
        for (const merges of cases) {
          const { anchors, coveredKeys } = resolveExcelCells(makeGrid(rows, cols, merges));
          const keys = [...anchors.map(a => a.key), ...coveredKeys];
          expect(new Set(keys).size, `${rows}x${cols}`).toBe(keys.length);
          expect(keys.sort()).toEqual(allKeys(rows, cols).sort());
        }
      }
    }
  });

  it("归一化对越界与非数字尺寸兜底，且可重复调用（幂等）", () => {
    const normalized = normalizeExcelGrid({
      rows: [0, -5, 30] as number[],
      cols: ["abc", 60] as unknown as number[],
      merges: [{ r: 5, c: 0, rowSpan: 2, colSpan: 2 }]
    });
    expect(normalized.rows).toHaveLength(3);
    expect(normalized.rows[0]).toBe(40);
    expect(normalized.rows[1]).toBe(40);
    expect(normalized.rows[2]).toBe(30);
    expect(normalized.cols[0]).toBe(120);
    expect(normalized.cols[1]).toBe(60);
    expect(normalized.merges).toEqual([]);
    expect(normalizeExcelGrid(normalized)).toEqual(normalized);
    expect(normalizeExcelGrid(null)).toEqual(normalizeExcelGrid(DEFAULT_EXCEL_GRID));
  });

  it("跨度相同的重叠合并块按声明顺序剔除后一个", () => {
    const normalized = normalizeExcelGrid(
      makeGrid(4, 4, [
        { r: 0, c: 0, rowSpan: 2, colSpan: 2 },
        { r: 1, c: 1, rowSpan: 2, colSpan: 2 }
      ])
    );
    expect(normalized.merges).toEqual([{ r: 0, c: 0, rowSpan: 2, colSpan: 2 }]);
  });
});

describe("excelGrid 合并合法性", () => {
  it("越界与单格不合法", () => {
    const grid = makeGrid(3, 3);
    expect(isRectMergeValid(grid, { r0: 2, c0: 0, r1: 3, c1: 1 })).toEqual({ ok: false, reason: "outOfRange" });
    expect(isRectMergeValid(grid, { r0: 1, c0: 1, r1: 1, c1: 1 })).toEqual({ ok: false, reason: "outOfRange" });
  });

  it("与既有合并区部分重叠不合法，完整包含合法", () => {
    const grid = makeGrid(4, 4, [{ r: 1, c: 1, rowSpan: 2, colSpan: 2 }]);
    expect(isRectMergeValid(grid, { r0: 1, c0: 1, r1: 2, c1: 1 })).toEqual({ ok: false, reason: "partialOverlap" });
    expect(isRectMergeValid(grid, { r0: 0, c0: 0, r1: 1, c1: 1 })).toEqual({ ok: false, reason: "partialOverlap" });
    expect(isRectMergeValid(grid, { r0: 1, c0: 1, r1: 3, c1: 3 }).ok).toBe(true);
    expect(isRectMergeValid(grid, { r0: 0, c0: 0, r1: 3, c1: 3 }).ok).toBe(true);
  });

  it("1x1~6x6 网格穷举全部矩形：合法判定与合并结果自洽", () => {
    for (let rows = 1; rows <= 6; rows++) {
      for (let cols = 1; cols <= 6; cols++) {
        for (let r0 = 0; r0 < rows; r0++) {
          for (let c0 = 0; c0 < cols; c0++) {
            for (let r1 = r0; r1 < rows; r1++) {
              for (let c1 = c0; c1 < cols; c1++) {
                const grid = makeGrid(rows, cols);
                const rect = { r0, c0, r1, c1 };
                const multi = r0 !== r1 || c0 !== c1;
                const verdict = isRectMergeValid(grid, rect);
                expect(verdict.ok, `${rows}x${cols} ${r0},${c0}-${r1},${c1}`).toBe(multi);
                const merged = mergeCells(grid, rect);
                if (!multi) {
                  expect(merged).toEqual(normalizeExcelGrid(grid));
                  continue;
                }
                expect(merged.merges).toHaveLength(1);
                const { anchors } = resolveExcelCells(merged);
                expect(anchors).toHaveLength(rows * cols - (r1 - r0 + 1) * (c1 - c0 + 1) + 1);
                expect(anchors.some(a => a.key === cellKey(r0, c0))).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it("合并待迁移内容覆盖选区内全部格（含被吸收合并块的锚点）", () => {
    const grid = makeGrid(4, 4, [
      { r: 0, c: 0, rowSpan: 1, colSpan: 2 },
      { r: 2, c: 2, rowSpan: 1, colSpan: 2 }
    ]);
    const rect = { r0: 0, c0: 0, r1: 2, c1: 3 };
    expect(isRectMergeValid(grid, rect).ok).toBe(true);
    const expected = collectRectCellKeys(rect).filter(key => key !== cellKey(0, 0));
    expect(collectMergeSourceKeys(rect)).toEqual(expected);
    expect(collectMergeSourceKeys(rect)).toContain(cellKey(2, 2));
    const merged = mergeCells(grid, rect);
    expect(merged.merges).toEqual([{ r: 0, c: 0, rowSpan: 3, colSpan: 4 }]);
  });

  it("取消合并只移除对应锚点，其余合并不受影响", () => {
    const grid = makeGrid(4, 4, [
      { r: 0, c: 0, rowSpan: 2, colSpan: 2 },
      { r: 2, c: 2, rowSpan: 2, colSpan: 2 }
    ]);
    const result = unmergeCells(grid, 0, 0);
    expect(result.merges).toEqual([{ r: 2, c: 2, rowSpan: 2, colSpan: 2 }]);
    expect(resolveExcelCells(result).anchors).toHaveLength(13);
  });
});

describe("excelGrid 行列增减", () => {
  it("增加行列使用默认尺寸并保留原内容", () => {
    const { grid, removedKeys } = resizeExcelGrid(makeGrid(2, 2), 3, 4);
    expect(grid.rows).toEqual([40, 40, 40]);
    expect(grid.cols).toEqual([120, 120, 120, 120]);
    expect(removedKeys).toEqual([]);
  });

  it("减少行列返回被删锚点键并裁剪越界合并", () => {
    const grid = makeGrid(4, 4, [{ r: 1, c: 1, rowSpan: 3, colSpan: 3 }]);
    const { grid: next, removedKeys } = resizeExcelGrid(grid, 3, 3);
    expect(next.rows).toHaveLength(3);
    expect(next.cols).toHaveLength(3);
    expect(next.merges).toEqual([{ r: 1, c: 1, rowSpan: 2, colSpan: 2 }]);
    // 被删行列中只有未被合并覆盖的格是锚点，需交给属性面板判空
    expect(removedKeys.sort()).toEqual([cellKey(0, 3), cellKey(3, 0)].sort());
    const noMerge = resizeExcelGrid(makeGrid(3, 3), 2, 2);
    expect(noMerge.removedKeys.sort()).toEqual(
      [cellKey(2, 0), cellKey(2, 1), cellKey(2, 2), cellKey(0, 2), cellKey(1, 2)].sort()
    );
  });

  it("行列数下限为 1", () => {
    const { grid } = resizeExcelGrid(makeGrid(3, 3), 0, -2);
    expect(grid.rows).toHaveLength(1);
    expect(grid.cols).toHaveLength(1);
  });
});

describe("excelGrid 手柄定位", () => {
  it("累计偏移长度比尺寸多一且单调递增", () => {
    expect(cumulativeOffsets([40, 60, 20])).toEqual([0, 40, 100, 120]);
  });
});

describe("excelGrid 样式合并", () => {
  it("字体逐项覆盖且保留未覆盖项", () => {
    const merged = mergeExcelCellStyle(
      { font: { size: 14, bold: true, color: "#111" }, background: "#fff" },
      { font: { italic: true, bold: false } }
    );
    expect(merged.font).toEqual({ size: 14, bold: false, color: "#111", italic: true });
    expect(merged.background).toBe("#fff");
  });

  it("边框逐边覆盖，显式 none 表示该缝不画线", () => {
    const merged = mergeExcelCellStyle(
      { border: { top: PEN, right: PEN, bottom: PEN } },
      { border: { right: { style: "none", width: 1, color: "#000" } } }
    );
    expect(merged.border?.top).toEqual(PEN);
    expect(merged.border?.right?.style).toBe("none");
    expect(merged.border?.bottom).toEqual(PEN);
    expect(merged.border?.left).toBeUndefined();
  });

  it("合并不修改入参（深拷贝）", () => {
    const base = { border: { top: PEN } };
    const merged = mergeExcelCellStyle(base, { border: { top: { style: "dashed", width: 1, color: "#0f0" } } });
    expect(base.border.top).toEqual(PEN);
    expect(merged.border?.top?.style).toBe("dashed");
  });

  it("单元格覆盖样式在整表默认之上逐项覆盖", () => {
    const table = { font: { size: 16, color: "#333" }, background: "#fff" };
    const cells = { [cellKey(1, 1)]: { font: { size: 20 }, background: "#fafafa" } };
    const own = resolveCellStyle(table, cells, cellKey(1, 1));
    expect(own.font).toEqual({ size: 20, color: "#333" });
    expect(own.background).toBe("#fafafa");
    expect(resolveCellStyle(table, cells, cellKey(0, 0)).font?.size).toBe(16);
  });
});

describe("excelGrid 行高适应内容", () => {
  it("未设置时各行均不启用", () => {
    expect(resolveRowFitFlags(makeGrid(2, 3), null, null)).toEqual([false, false]);
  });

  it("整表样式启用时每一行都自适应", () => {
    expect(resolveRowFitFlags(makeGrid(2, 3), { fitContent: true }, {})).toEqual([true, true]);
  });

  it("单元格覆盖启用时仅命中该行", () => {
    const flags = resolveRowFitFlags(makeGrid(2, 3), null, { [cellKey(1, 2)]: { fitContent: true } });
    expect(flags).toEqual([false, true]);
  });

  it("合并单元格跨行时覆盖的全部行都自适应", () => {
    const grid = makeGrid(3, 2, [{ r: 0, c: 0, rowSpan: 2, colSpan: 2 }]);
    const flags = resolveRowFitFlags(grid, null, { [cellKey(0, 0)]: { fitContent: true } });
    expect(flags).toEqual([true, true, false]);
  });

  it("整表启用后整行覆盖关闭可取消该行", () => {
    const cells = {
      [cellKey(0, 0)]: { fitContent: false },
      [cellKey(0, 1)]: { fitContent: false }
    };
    expect(resolveRowFitFlags(makeGrid(2, 2), { fitContent: true }, cells)).toEqual([false, true]);
  });

  it("合并样式时显式 false 会清除继承的启用状态", () => {
    expect(mergeExcelCellStyle({ fitContent: true }, null).fitContent).toBe(true);
    expect(mergeExcelCellStyle({ fitContent: true }, { fitContent: false }).fitContent).toBeUndefined();
    expect(mergeExcelCellStyle(null, { fitContent: true }).fitContent).toBe(true);
  });

  it("边框预置清理不误删只含行高设置的覆盖", () => {
    const existing = { [cellKey(0, 0)]: { fitContent: true } };
    const next = applyExcelBorderPreset(makeGrid(1, 1), existing, { r0: 0, c0: 0, r1: 0, c1: 0 }, "none", PEN);
    expect(next[cellKey(0, 0)]?.fitContent).toBe(true);
  });

  it("解析带单位的实测行高（gridTemplateRows 使用值）", () => {
    expect(parseMeasuredRowHeights("40px 120px 40px", 3)).toEqual([40, 120, 40]);
    expect(parseMeasuredRowHeights(" 40.5px ", 1)).toEqual([40.5]);
  });

  it("实测行高数量不符或无法解析时返回 null 以回退设定值", () => {
    expect(parseMeasuredRowHeights("minmax(40px, 120px)", 1)).toBeNull();
    expect(parseMeasuredRowHeights("40px 120px", 3)).toBeNull();
    expect(parseMeasuredRowHeights("", 2)).toBeNull();
  });
});

describe("excelGrid 边框归属", () => {
  it("无自定义边框时由网格线绘满，且相邻格不重复绘制同一条缝", () => {
    const borders = resolveCellDrawBorders(makeGrid(2, 2), null, null, GRID_FALLBACK);
    expect(borders.size).toBe(4);
    expect(borders.get(cellKey(0, 0))).toEqual({
      top: GRID_FALLBACK,
      right: GRID_FALLBACK,
      bottom: GRID_FALLBACK,
      left: GRID_FALLBACK
    });
    const right = borders.get(cellKey(0, 1))!;
    expect(right.left).toBeUndefined();
    expect(right.right).toEqual(GRID_FALLBACK);
  });

  it("接缝优先取左格右边，其次右邻左边，均绘制在左格右边", () => {
    const grid = makeGrid(1, 2);
    const viaRight = resolveCellDrawBorders(grid, null, { [cellKey(0, 0)]: { border: { right: PEN } } }, GRID_FALLBACK);
    expect(viaRight.get(cellKey(0, 0))!.right).toEqual(PEN);
    expect(viaRight.get(cellKey(0, 1))!.left).toBeUndefined();
    const viaLeft = resolveCellDrawBorders(grid, null, { [cellKey(0, 1)]: { border: { left: PEN } } }, GRID_FALLBACK);
    expect(viaLeft.get(cellKey(0, 0))!.right).toEqual(PEN);
    expect(viaLeft.get(cellKey(0, 1))!.left).toBeUndefined();
  });

  it("显式无边框压制网格线回退", () => {
    const borders = resolveCellDrawBorders(
      makeGrid(1, 2),
      null,
      { [cellKey(0, 0)]: { border: { right: { style: "none", width: 1, color: "#000" } } } },
      GRID_FALLBACK
    );
    expect(borders.get(cellKey(0, 0))?.right).toBeUndefined();
  });

  it("关闭网格线后只有显式边框才绘制", () => {
    expect(resolveCellDrawBorders(makeGrid(2, 2), null, null, null).size).toBe(0);
    const styled = resolveCellDrawBorders(makeGrid(2, 2), null, { [cellKey(0, 0)]: { border: { top: PEN } } }, null);
    expect(styled.get(cellKey(0, 0))).toEqual({ top: PEN });
  });

  it("合并块内部的缝不绘制，整块四周由自身绘制", () => {
    const borders = resolveCellDrawBorders(makeGrid(2, 2, [{ r: 0, c: 0, rowSpan: 2, colSpan: 2 }]), null, null, GRID_FALLBACK);
    expect(borders.size).toBe(1);
    expect(borders.get(cellKey(0, 0))).toEqual({
      top: GRID_FALLBACK,
      right: GRID_FALLBACK,
      bottom: GRID_FALLBACK,
      left: GRID_FALLBACK
    });
  });

  it("合并块与相邻块的竖直缝只归属左块右边", () => {
    const grid = makeGrid(2, 2, [{ r: 0, c: 0, rowSpan: 2, colSpan: 1 }]);
    const borders = resolveCellDrawBorders(grid, null, null, GRID_FALLBACK);
    expect(borders.get(cellKey(0, 0))!.right).toEqual(GRID_FALLBACK);
    expect(borders.get(cellKey(0, 1))!.left).toBeUndefined();
  });

  it("1x1~5x5 网格上每条缝恰好由一个锚点绘制（穷举不叠粗）", () => {
    for (let rows = 1; rows <= 5; rows++) {
      for (let cols = 1; cols <= 5; cols++) {
        const borders = resolveCellDrawBorders(makeGrid(rows, cols), null, null, GRID_FALLBACK);
        let tops = 0;
        let rights = 0;
        let bottoms = 0;
        let lefts = 0;
        borders.forEach(draw => {
          if (draw.top) tops++;
          if (draw.right) rights++;
          if (draw.bottom) bottoms++;
          if (draw.left) lefts++;
        });
        const tag = `${rows}x${cols}`;
        expect(tops, tag).toBe(cols);
        expect(lefts, tag).toBe(rows);
        expect(rights, tag).toBe(rows * cols);
        expect(bottoms, tag).toBe(rows * cols);
      }
    }
  });
});

describe("excelGrid 边框预设", () => {
  it("全部框线：区域内每个锚点四边都是画笔，相邻缝仍只画一次", () => {
    const grid = makeGrid(2, 2);
    const styleMap = applyExcelBorderPreset(grid, null, { r0: 0, c0: 0, r1: 1, c1: 1 }, "all", PEN);
    expect(Object.keys(styleMap).sort()).toEqual([cellKey(0, 0), cellKey(0, 1), cellKey(1, 0), cellKey(1, 1)].sort());
    const draw = resolveCellDrawBorders(grid, null, styleMap, null);
    // 左上角格同时持有上外框、左外框与右/下接缝
    expect(draw.get(cellKey(0, 0))).toEqual({ top: PEN, right: PEN, bottom: PEN, left: PEN });
    // 右下角格只持有末列外框与末行外框（上/左接缝由左邻/上邻绘制）
    expect(draw.get(cellKey(1, 1))).toEqual({ right: PEN, bottom: PEN });
    let tops = 0;
    let rights = 0;
    let bottoms = 0;
    let lefts = 0;
    draw.forEach(item => {
      if (item.top) tops++;
      if (item.right) rights++;
      if (item.bottom) bottoms++;
      if (item.left) lefts++;
    });
    expect(tops).toBe(2);
    expect(lefts).toBe(2);
    expect(rights).toBe(4);
    expect(bottoms).toBe(4);
  });

  it("外边框：只有区域最外圈带边，内部格无边", () => {
    const grid = makeGrid(3, 3);
    const styleMap = applyExcelBorderPreset(grid, null, { r0: 0, c0: 0, r1: 2, c1: 2 }, "outline", PEN);
    const draw = resolveCellDrawBorders(grid, null, styleMap, null);
    expect(draw.get(cellKey(1, 1))).toBeUndefined();
    expect(draw.get(cellKey(0, 1))).toEqual({ top: PEN });
    expect(draw.get(cellKey(0, 0))).toEqual({ top: PEN, left: PEN });
    expect(draw.get(cellKey(2, 2))).toEqual({ bottom: PEN, right: PEN });
  });

  it("内部横线：只画相邻行之间的缝，跳过合并块内部", () => {
    const grid = makeGrid(2, 2, [{ r: 0, c: 0, rowSpan: 2, colSpan: 1 }]);
    const styleMap = applyExcelBorderPreset(grid, null, { r0: 0, c0: 0, r1: 1, c1: 1 }, "innerHorizontal", PEN);
    expect(styleMap[cellKey(0, 0)]).toBeUndefined();
    expect(styleMap[cellKey(0, 1)]!.border!.bottom).toEqual(PEN);
    const draw = resolveCellDrawBorders(grid, null, styleMap, null);
    expect(draw.get(cellKey(0, 1))!.bottom).toEqual(PEN);
  });

  it("内部竖线：相邻列之间逐行设缝", () => {
    const styleMap = applyExcelBorderPreset(makeGrid(2, 3), null, { r0: 0, c0: 0, r1: 1, c1: 2 }, "innerVertical", PEN);
    expect(styleMap[cellKey(0, 0)]!.border!.right).toEqual(PEN);
    expect(styleMap[cellKey(1, 0)]!.border!.right).toEqual(PEN);
    expect(styleMap[cellKey(0, 1)]!.border!.right).toEqual(PEN);
    expect(styleMap[cellKey(0, 2)]).toBeUndefined();
    expect(styleMap[cellKey(0, 0)]!.border!.left).toBeUndefined();
  });

  it("无边框：区域内四边显式设为无线并压制网格线，背景保留", () => {
    const grid = makeGrid(2, 2);
    const existing = { [cellKey(0, 0)]: { border: { top: PEN, bottom: PEN }, background: "#eee" } };
    const styleMap = applyExcelBorderPreset(grid, existing, { r0: 0, c0: 0, r1: 0, c1: 0 }, "none", PEN);
    expect(styleMap[cellKey(0, 0)]!.background).toBe("#eee");
    for (const side of ["top", "right", "bottom", "left"] as const) {
      expect(styleMap[cellKey(0, 0)]!.border![side]?.style).toBe("none");
    }
    const draw = resolveCellDrawBorders(grid, null, styleMap, GRID_FALLBACK);
    expect(draw.get(cellKey(0, 0))).toBeUndefined();
  });

  it("内部预设：内横与内竖同时生效，外圈四边不受影响", () => {
    const grid = makeGrid(3, 3);
    const styleMap = applyExcelBorderPreset(grid, null, { r0: 0, c0: 0, r1: 2, c1: 2 }, "inner", PEN);
    expect(styleMap[cellKey(0, 0)]!.border!.right).toEqual(PEN);
    expect(styleMap[cellKey(0, 0)]!.border!.bottom).toEqual(PEN);
    expect(styleMap[cellKey(0, 0)]!.border!.top).toBeUndefined();
    expect(styleMap[cellKey(0, 0)]!.border!.left).toBeUndefined();
    expect(styleMap[cellKey(2, 2)]).toBeUndefined();
    const draw = resolveCellDrawBorders(grid, null, styleMap, null);
    expect(draw.get(cellKey(0, 0))!.right).toEqual(PEN);
    expect(draw.get(cellKey(0, 0))!.bottom).toEqual(PEN);
  });

  it("内部预设：单行或单列时没有对应方向的内部缝", () => {
    const singleRow = applyExcelBorderPreset(makeGrid(1, 3), null, { r0: 0, c0: 0, r1: 0, c1: 2 }, "inner", PEN);
    expect(singleRow[cellKey(0, 0)]!.border!.right).toEqual(PEN);
    expect(singleRow[cellKey(0, 0)]!.border!.bottom).toBeUndefined();
    const singleCol = applyExcelBorderPreset(makeGrid(3, 1), null, { r0: 0, c0: 0, r1: 2, c1: 0 }, "inner", PEN);
    expect(singleCol[cellKey(0, 0)]!.border!.bottom).toEqual(PEN);
    expect(singleCol[cellKey(0, 0)]!.border!.right).toBeUndefined();
  });

  it("预设返回新样式表且不修改原入参", () => {
    const existing = { [cellKey(0, 0)]: { background: "#eee" } };
    const next = applyExcelBorderPreset(makeGrid(2, 2), existing, { r0: 0, c0: 0, r1: 1, c1: 1 }, "all", PEN);
    expect(existing[cellKey(0, 0)]).toEqual({ background: "#eee" });
    expect(next[cellKey(0, 0)]!.border!.top).toEqual(PEN);
    expect(next[cellKey(0, 0)]!.background).toBe("#eee");
  });
});

describe("excelGrid 设计态单元格内边距", () => {
  it("小于最小值的 px 内边距抬到最小值", () => {
    expect(raisePaddingMin("4px", 6)).toBe("6px");
    expect(raisePaddingMin("2px", 6)).toBe("6px");
  });

  it("已不小于最小值的 px 内边距保持不变", () => {
    expect(raisePaddingMin("8px", 6)).toBe("8px");
    expect(raisePaddingMin("6px", 6)).toBe("6px");
  });

  it("多值内边距逐分量抬升", () => {
    expect(raisePaddingMin("4px 8px", 6)).toBe("6px 8px");
    expect(raisePaddingMin("2px 10px 4px 0px", 6)).toBe("6px 10px 6px 6px");
  });

  it("无单位数字按 px 处理，其它单位原样保留", () => {
    expect(raisePaddingMin("0", 6)).toBe("6px");
    expect(raisePaddingMin("5% 4px", 6)).toBe("5% 6px");
  });

  it("空值与前后空白安全处理", () => {
    expect(raisePaddingMin("", 6)).toBe("");
    expect(raisePaddingMin("  4px  ", 6)).toBe("6px");
  });
});