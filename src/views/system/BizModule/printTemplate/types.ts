/**
 * 打印模板文档结构
 * <p>模板内容以 JSON 形式存于 sys_biz_print_template.template：
 * Univer 工作簿快照 + 单元格字段绑定 + 明细行扩展配置。</p>
 */

/** 单元格字段绑定（key = `${sheetId}!${row},${col}`） */
export interface PrintCellBinding {
  /** 数据字段 key */
  fieldKey: string;
  /** 字段展示名（占位符文本使用） */
  label: string;
  /** 所属子表编码（明细列绑定时有值） */
  subCode?: string;
}

/** 明细行扩展区（按子表数据行数复制模板行） */
export interface PrintExpansion {
  /** 锚点标识（sheetId!row,col） */
  id: string;
  /** 工作表 ID */
  sheetId: string;
  /** 子表模型编码（运行时数据以该键嵌入主表行） */
  subCode: string;
  /** 子表展示名 */
  subLabel: string;
  /** 表头锚点行 */
  headerRow: number;
  /** 数据模板行（渲染时按数据行复制该行） */
  templateRow: number;
  /** 列号 → 子表字段 key */
  columns: Record<string, string>;
  /** 扩展方向：vertical 逐条向下复制（缺省）；horizontal 逐条向右铺开 */
  direction?: "vertical" | "horizontal";
  /** 模板行组起始行（缺省 = templateRow，存量模板行为不变） */
  startRow?: number;
  /** 模板行组结束行（缺省 = templateRow，存量模板行为不变） */
  endRow?: number;
  /** 横向模式下每行排列的列组数（缺省 1） */
  columnsPerRow?: number;
  /** 父格分组字段 key（子表字段）：按该字段的值分组，组内明细连续展开（仅纵向扩展生效） */
  groupBy?: string;
  /** 父格列显示方式：merge 组首行写值并按页内组行合并（缺省）；header 每组前插入一行组头 */
  groupDisplay?: "merge" | "header";
  /** 组尾是否追加小计行：首列写「小计」，数值列按组求和 */
  groupSubtotal?: boolean;
}

/** 页眉 / 页脚内容（左中右三段，支持 {page} {pages} {date} {time} 与主表字段 {fieldKey}） */
export interface PrintHeaderFooter {
  /** 是否启用 */
  enabled: boolean;
  /** 左侧内容 */
  left?: string;
  /** 中间内容 */
  center?: string;
  /** 右侧内容 */
  right?: string;
  /** 是否显示底部分隔线（页眉）/ 顶部分隔线（页脚） */
  border?: boolean;
  /** 区域高度（mm），默认 8 */
  height?: number;
}

/** 打印模板文档 */
export interface PrintTemplateDoc {
  version: number;
  /** Univer 工作簿快照 */
  workbook: any;
  /** 单元格字段绑定 */
  bindings: Record<string, PrintCellBinding>;
  /** 明细行扩展配置 */
  expansions: PrintExpansion[];
  /** 页眉配置 */
  header?: PrintHeaderFooter;
  /** 页脚配置 */
  footer?: PrintHeaderFooter;
}

/** 纸张尺寸（mm）：宽 × 高 */
export const PAPER_SIZES: Record<string, { width: number; height: number; label: string }> = {
  A4: { width: 210, height: 297, label: "A4" },
  A5: { width: 148, height: 210, label: "A5" },
  B5: { width: 176, height: 250, label: "B5" },
  CUSTOM: { width: 210, height: 297, label: "自定义" }
};

/** 默认页边距（mm） */
export const DEFAULT_MARGINS = { top: 15, right: 15, bottom: 15, left: 15 };

/** 解析模板文档（兼容直接存 Univer 快照的旧数据） */
export function parsePrintTemplateDoc(raw?: string): PrintTemplateDoc | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.sheets && !parsed.workbook) {
      return { version: 1, workbook: parsed, bindings: {}, expansions: [] };
    }
    return {
      version: parsed.version ?? 1,
      workbook: parsed.workbook,
      bindings: parsed.bindings ?? {},
      expansions: parsed.expansions ?? [],
      header: parsed.header,
      footer: parsed.footer
    };
  } catch {
    return null;
  }
}

/** 解析页边距 JSON */
export function parseMargins(raw?: string) {
  if (!raw) return { ...DEFAULT_MARGINS };
  try {
    const obj = JSON.parse(raw);
    return {
      top: Number(obj.top ?? DEFAULT_MARGINS.top),
      right: Number(obj.right ?? DEFAULT_MARGINS.right),
      bottom: Number(obj.bottom ?? DEFAULT_MARGINS.bottom),
      left: Number(obj.left ?? DEFAULT_MARGINS.left)
    };
  } catch {
    return { ...DEFAULT_MARGINS };
  }
}
