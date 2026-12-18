<template>
  <div class="print-renderer">
    <!-- 工具栏：缩放 / 翻页 / 导出 PDF / 打印（预览与打印共用同一份文档） -->
    <div class="preview-toolbar">
      <el-tooltip content="缩小" placement="top" :enterable="false">
        <el-button size="small" :icon="ZoomOut" :disabled="!canZoomOut" @click="stepZoom(-ZOOM_STEP)" />
      </el-tooltip>
      <el-tooltip content="点击恢复 100%" placement="top" :enterable="false">
        <el-button size="small" link class="zoom-value" @click="resetZoom">{{ zoomPercent }}%</el-button>
      </el-tooltip>
      <el-tooltip content="放大" placement="top" :enterable="false">
        <el-button size="small" :icon="ZoomIn" :disabled="!canZoomIn" @click="stepZoom(ZOOM_STEP)" />
      </el-tooltip>
      <el-tooltip content="按容器宽度自适应缩放" placement="top" :enterable="false">
        <el-button size="small" :icon="FullScreen" @click="fitWidth">适应宽度</el-button>
      </el-tooltip>
      <el-divider direction="vertical" />
      <el-tooltip content="上一页" placement="top" :enterable="false">
        <el-button size="small" :icon="ArrowLeft" :disabled="currentPage <= 1" @click="gotoPage(currentPage - 1)" />
      </el-tooltip>
      <span class="page-indicator">第 {{ currentPage }} / {{ totalPages }} 页</span>
      <el-tooltip content="下一页" placement="top" :enterable="false">
        <el-button size="small" :icon="ArrowRight" :disabled="currentPage >= pageCount" @click="gotoPage(currentPage + 1)" />
      </el-tooltip>
      <div class="toolbar-spacer" />
      <el-tooltip content="通过打印对话框另存为 PDF，效果与预览一致" placement="top" :enterable="false">
        <el-button size="small" :icon="Download" :disabled="!ready" @click="exportPdf">
          导出 PDF
        </el-button>
      </el-tooltip>
      <el-button size="small" type="primary" :icon="Printer" @click="print">打印</el-button>
    </div>

    <div ref="scrollContainer" v-loading="!ready" class="preview-scroll" @scroll="onScroll">
      <!-- transform 不参与布局：外层 sizer 用缩放后的尺寸撑开滚动区域，缩放层再等比放大 iframe -->
      <div class="zoom-sizer" :style="sizerStyle">
        <div class="zoom-wrapper" :style="wrapperStyle">
          <iframe
            ref="previewFrame"
            class="preview-frame"
            :title="'打印预览'"
            :style="{ width: `${frameWidth}px`, height: `${contentHeight}px` }"
            @load="onFrameLoad"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from "vue";
import { ElMessage } from "element-plus";
import { ArrowLeft, ArrowRight, Download, FullScreen, Printer, ZoomIn, ZoomOut } from "@element-plus/icons-vue";
import {
  PAPER_SIZES,
  parseMargins,
  parsePrintTemplateDoc,
  type PrintExpansion,
  type PrintHeaderFooter,
  type PrintTemplateDoc
} from "./types";
import { DateSystem, getNumfmtLocaleTag, isDefaultFormat, isTextFormat, numfmt } from "@univerjs/core";
import { evaluatePrintFormula, isPrintFormula, parseCellRef, toCellRef } from "./formula";
import { buildImpliedExpansions } from "./impliedExpansions";
import { groupRows, type RowGroup } from "./groupRows";
import { measureDrawingExtent, parseDrawingImages, type PrintDrawingImage } from "./drawingImages";
import { buildImageUrls, parseImagePlaceholder } from "./imageField";

defineOptions({ name: "PrintRenderer" });

const props = defineProps<{
  /** 打印渲染数据（后端 renderPrintData 返回；批量打印时作为第一条） */
  report: BizPrintRenderData;
  /** 批量打印的完整数据列表（有值时覆盖 report，逐条渲染并强制分页合并为一篇文档） */
  reports?: BizPrintRenderData[];
}>();

/** 渲染单元格 */
interface RenderCell {
  /** 纯文本（公式引用、分页测量用） */
  text: string;
  /** 展示 HTML（已转义，含手动换行与富文本 run 样式） */
  html: string;
  rowspan: number;
  colspan: number;
  style: Record<string, string>;
  /** 内容包装层样式（文字旋转 / 竖排） */
  contentStyle?: Record<string, string>;
  /** 内容盒宽度（px）：有值时按该宽度裁切并允许溢出到相邻空格 */
  contentWidth?: number;
  /** 业务字段图片地址（有值时整格输出图片，忽略 text/html） */
  imageUrls?: string[];
  skip?: boolean;
}

/** 渲染行 */
interface RenderRow {
  /** 该行来自模板的原始行号（明细展开时复制行与模板行同号） */
  originRow: number;
  height?: number;
  cells: RenderCell[];
  /** 分页归属：head 为跨页重复的表头区，body 为正文 */
  section: "head" | "body";
  /** 父格分组键（未分组为 undefined；同组连续行为同一段） */
  groupKey?: string;
  /** 父格列号（merge 模式按页内同组段合并该列） */
  groupColumn?: number;
  /** 父格显示方式：merge 页内合并父格列；header 只显示组头行（明细行父格列留空） */
  groupDisplay?: "merge" | "header";
  /** 组头行（header 模式每组前插入的合成标题行） */
  groupHeader?: boolean;
  /** 组尾小计行 */
  subtotal?: boolean;
}

/** 渲染页（一个工作表一页） */
interface RenderPage {
  /** 工作表 ID（用于取该表上的图片） */
  sheetId: string;
  headRows: RenderRow[];
  bodyRows: RenderRow[];
  columnWidths: number[];
}

/** 分页结果：每页包含重复表头与当前页数据行 */
interface PagedSheet {
  /** 工作表 ID */
  sheetId: string;
  columnWidths: number[];
  headRows: RenderRow[];
  rows: RenderRow[];
  /** 表头各行实测高度（px），用于给图片算纵向位置 */
  headHeights: number[];
  /** 正文各行实测高度（px），与 rows 一一对应 */
  rowHeights: number[];
  /** 本页需要绘制的图片（已按锚点行分配到页） */
  images: PrintDrawingImage[];
}

/** 明细扩展区运行期计划（补齐缺省值后的扩展配置） */
interface ExpansionPlan {
  /** 原始扩展配置 */
  expansion: PrintExpansion;
  /** 扩展方向 */
  direction: "vertical" | "horizontal";
  /** 模板行组起始行 */
  startRow: number;
  /** 模板行组结束行 */
  endRow: number;
  /** 列组起始列 */
  minCol: number;
  /** 列组结束列 */
  maxCol: number;
  /** 列组宽度（列数） */
  colSpan: number;
  /** 横向模式每行列组数 */
  columnsPerRow: number;
  /** 父格分组字段（空串表示不分组；仅纵向扩展有效） */
  groupBy: string;
  /** 父格列号（分组字段所在列；-1 表示分组字段未绑定到列，分组失效） */
  groupColumn: number;
  /** 组内显示方式：merge 合并父格列 / header 每组加组头行 */
  groupDisplay: "merge" | "header";
  /** 组尾是否输出小计行 */
  groupSubtotal: boolean;
}

/** 单行输出的构造参数 */
interface OutputRowOptions {
  /** 源行号（模板中的行号） */
  sourceRow: number;
  /** 该行所属扩展计划（静态行为 undefined） */
  plan?: ExpansionPlan;
  /** 各列组对应的明细行（纵向为单元素数组，横向按列组顺序） */
  records?: (Record<string, any> | undefined)[];
  /** 是否始终复制原文（横向扩展上方重复的表头行不套用明细字段） */
  keepStatic?: boolean;
  /** 分页归属 */
  section: "head" | "body";
  /** 数据作用域（分组小计：把子表数组替换为当前组，公式聚合只作用于本组） */
  scopedData?: Record<string, any>;
  /** 父格分组键（同组连续行按页合并父格列） */
  groupKey?: string;
  /** header 模式：明细行的父格列留空（分组值只由组头行显示，避免重复） */
  hideGroupValue?: boolean;
}

/** 缩放上下限（百分比）与步进 */
const ZOOM_MIN = 50;
const ZOOM_MAX = 200;
const ZOOM_STEP = 10;

/** 滚动容器内边距（滚动目标需叠加该留白） */
const SCROLL_PADDING = 12;

/** 1mm 对应的 CSS 像素（96dpi） */
const MM_TO_PX = 96 / 25.4;

/**
 * Univer 1.3.1 的缺省行高/列宽（px）
 * <p>设计器画布按这两个值布局（DATABASE 里 DEFAULT_WORKSHEET_ROW_HEIGHT/COLUMN_WIDTH），
 * 而快照只记录被手工调整过的行高列宽。打印若对缺省行不给高度，行会被 12px 文字撑到约 17px，
 * 同一纸张会多排十几行，与设计器虚线框严重不符。升级 Univer 后需重新核对。</p>
 */
const DEFAULT_ROW_HEIGHT = 24;
const DEFAULT_COLUMN_WIDTH = 88;

/**
 * Univer 1.3.1 缺省单元格样式（DEFAULT_STYLES / DEFAULT_PADDING_DATA）
 * <p>设计器画布按 Arial 11pt、黑色、垂直顶端对齐渲染，单元格内边距为上下 0/2px、左右 2px；
 * 打印若用浏览器缺省（Times 12px、垂直居中、无内边距）会与设计器观感明显不同。</p>
 */
const DEFAULT_FONT_FAMILY = "Arial";
const DEFAULT_FONT_SIZE_PT = 11;
const DEFAULT_TEXT_COLOR = "#000000";
const DEFAULT_CELL_PADDING = "0 2px 2px 2px";

/** Univer CellValueType：1 字符串、2 数字、3 布尔、4 强制文本（决定未指定对齐方式时的水平对齐） */
const CELL_VALUE_TYPE_NUMBER = 2;
const CELL_VALUE_TYPE_BOOLEAN = 3;
const CELL_VALUE_TYPE_FORCE_STRING = 4;

/**
 * Univer 单元格换行策略（WrapStrategy）：0 未指定、1 溢出、2 截断、3 自动换行
 * <p>只有 0/1 且值为文本时才会向空格方向溢出，2/3 都限制在本格内。</p>
 */
const WRAP_CLIP = 2;
const WRAP_WRAP = 3;

/** 两端对齐 / 分散对齐（Univer HorizontalAlign 4 / 6）：这类对齐铺满整格，不参与溢出 */
const FULL_WIDTH_ALIGNMENTS = new Set([4, 6]);

/** 单元格缺省内边距（Univer DEFAULT_PADDING_DATA，单位 px） */
const DEFAULT_PADDING = { t: 0, r: 2, b: 2, l: 2 };

/** Excel 1900 日期系统（Univer 快照缺省值） */
const DEFAULT_DATE_SYSTEM: DateSystem = DateSystem.Date1900;

/** 数字兜底：非有限数回退缺省值（模板 JSON 可能来自旧版本或被手工编辑） */
const toNumber = (value: unknown, fallback: number): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const previewFrame = ref<HTMLIFrameElement>();
const scrollContainer = ref<HTMLDivElement>();
/** 预览文档是否就绪（测量 + 分页两阶段完成） */
const ready = ref(false);
/** 当前缩放比例（1 = 100%） */
const zoom = ref(1);
/** 当前页（1 起） */
const currentPage = ref(1);
/** 总页数（分页结果） */
const pageCount = ref(0);
/** 每页顶部在未缩放文档中的偏移（px） */
const pageTops = ref<number[]>([]);
/** 预览文档未缩放高度（px），用于撑开缩放滚动区 */
const contentHeight = ref(0);
/** 最近一次渲染出来的完整 HTML（与预览同一份，iframe 直写） */
const currentHtml = ref("");

/** 批量数据列表：拆成多条报告时逐条渲染，每条之间自然分页 */
const reportList = computed<BizPrintRenderData[]>(() => {
  const list = (props.reports ?? []).filter(item => Boolean(item));
  if (list.length) return list;
  return props.report ? [props.report] : [];
});

const docs = computed<(PrintTemplateDoc | null)[]>(() => reportList.value.map(item => parsePrintTemplateDoc(item.template)));
const doc = computed<PrintTemplateDoc | null>(() => docs.value[0] ?? null);
/** 各报告工作簿快照里的浮层图片（按 sheetId 归类），批量打印时每份模板各取各的 */
const drawings = computed<Record<string, PrintDrawingImage[]>[]>(() =>
  docs.value.map(docValue => parseDrawingImages(docValue?.workbook))
);
const margins = computed(() => parseMargins(reportList.value[0]?.margins));
const paper = computed(() => {
  const size = PAPER_SIZES[reportList.value[0]?.paperSize || "A4"] ?? PAPER_SIZES.A4;
  return reportList.value[0]?.orientation === "landscape" ? { width: size.height, height: size.width } : size;
});

/** iframe 宽度（px，与纸张等宽，保证屏幕端一页刚好铺满） */
const frameWidth = computed(() => Math.round(paper.value.width * MM_TO_PX));

/** 缩放后的滚动区域尺寸 */
const sizerStyle = computed<CSSProperties>(() => ({
  width: `${Math.round(frameWidth.value * zoom.value)}px`,
  height: `${Math.round(contentHeight.value * zoom.value)}px`
}));

/** 缩放层样式（CSS 变量驱动 transform） */
const wrapperStyle = computed<CSSProperties>(() => ({ "--zoom": String(zoom.value) }) as CSSProperties);

const zoomPercent = computed(() => Math.round(zoom.value * 100));
const canZoomIn = computed(() => zoomPercent.value < ZOOM_MAX);
const canZoomOut = computed(() => zoomPercent.value > ZOOM_MIN);
const totalPages = computed(() => Math.max(pageCount.value, 1));

/** 取数：支持子表路径 subCode.fieldKey */
const resolveValue = (fieldKey: string, dataRow: Record<string, any> | undefined, data: Record<string, any>): any => {
  const dot = fieldKey.indexOf(".");
  if (dot > 0) {
    const subCode = fieldKey.slice(0, dot);
    const key = fieldKey.slice(dot + 1);
    return dataRow ? dataRow[key] : data?.[subCode]?.[0]?.[key];
  }
  return dataRow ? dataRow[fieldKey] : data?.[fieldKey];
};

/** 值格式化（对象/数组转 JSON，空值空串） */
const formatValue = (value: any): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/**
 * Univer 边框线型（BorderStyleTypes）→ CSS 线宽与线型
 * <p>IBorderData.s 是线型枚举（1 THIN / 4 DASHED / 8 MEDIUM …），不是像素宽度；
 * 早期实现直接把它当宽度输出，选虚线边框会变成 4px 实线。</p>
 * @param type 线型枚举值
 * @returns CSS 线宽与线型；NONE 返回 null 表示不输出边框
 */
const borderStyleOf = (type: number): { width: number; style: string } | null => {
  switch (type) {
    case 0:
      return null;
    case 2:
    case 1:
      return { width: 1, style: "solid" };
    case 3:
      return { width: 1, style: "dotted" };
    case 4:
    case 5:
    case 6:
      return { width: 1, style: "dashed" };
    case 7:
      return { width: 3, style: "double" };
    case 8:
      return { width: 2, style: "solid" };
    case 9:
    case 10:
    case 11:
    case 12:
      return { width: 2, style: "dashed" };
    case 13:
      return { width: 3, style: "solid" };
    default:
      return { width: 1, style: "solid" };
  }
};

/**
 * 解析单元格样式对象（Univer 允许内联对象或样式表哈希索引）
 * @param style 单元格样式
 * @param styleTable 工作簿样式表
 * @returns 样式对象（不存在时为空对象）
 */
const resolveStyleObject = (style: any, styleTable?: Record<string, any>): any =>
  !style ? {} : typeof style === "string" ? styleTable?.[style] ?? {} : style;

/**
 * 数字格式渲染上下文（取自单元格样式 n.pattern）
 */
interface NumberFormatContext {
  /** numfmt 格式串（如 0.00% / #,##0.00） */
  pattern: string;
  /** numfmt 区域标识（zh-CN） */
  locale: string;
  /** 日期系统（Univer DateSystem：date1900 / date1904） */
  dateSystem: DateSystem;
}

/**
 * 读取单元格的数字格式（等价于 sheets-numfmt 插件读 style.n.pattern）
 * @param style 单元格样式
 * @param styleTable 工作簿样式表
 * @param locale numfmt 区域标识
 * @param dateSystem 日期系统
 * @returns 数字格式上下文；未设置或 General 返回 null
 */
const resolveNumberFormat = (
  style: any,
  styleTable: Record<string, any> | undefined,
  locale: string,
  dateSystem: DateSystem
): NumberFormatContext | null => {
  const pattern = resolveStyleObject(style, styleTable)?.n?.pattern;
  if (typeof pattern !== "string" || isDefaultFormat(pattern)) return null;
  return { pattern, locale, dateSystem };
};

/**
 * 按数字格式输出显示文本（与设计器一致：sheets-numfmt 的 CELL_CONTENT 拦截）
 * <p>布尔/强制文本/文本格式/非数值原样返回，由调用方回退原始文本。</p>
 * @param value 单元格原始值
 * @param format 数字格式上下文
 * @param valueType 单元格值类型
 * @returns 格式化文本；不适用返回 null
 */
const formatNumberText = (
  value: any,
  format: NumberFormatContext | null,
  valueType?: number
): string | null => {
  if (!format) return null;
  if (valueType === CELL_VALUE_TYPE_BOOLEAN || valueType === CELL_VALUE_TYPE_FORCE_STRING) return null;
  if (typeof value === "boolean" || isTextFormat(format.pattern)) return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  try {
    const text = numfmt.format(format.pattern, num, {
      locale: format.locale,
      dateSystem: format.dateSystem,
      throws: false
    });
    return typeof text === "string" ? text : null;
  } catch (error) {
    console.warn("[print-template] 数字格式解析失败，按原文输出", format.pattern, error);
    return null;
  }
};

/**
 * 富文本单元格（Univer ICellData.p）提取纯文本
 * <p>dataStream 以 \r\n 表示段落结束，末尾的换行不占行。</p>
 * @param documentData 富文本文档（IDocumentData）
 * @returns 纯文本（含换行）
 */
const richPlainText = (documentData: any): string => {
  const stream = documentData?.body?.dataStream;
  if (typeof stream !== "string") return "";
  // 去掉数据流里的排版控制字符（\u0000-\u0008、\u000B、\u000C、\u000E-\u001F），保留 \t \r \n
  const text = stream.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  return text.replace(/\r\n$/, "").replace(/\r\n?/g, "\n");
};

/**
 * Univer 样式 → CSS（bl 为加粗、bd 为边框，与 Univer IStyleData 约定一致）
 * <p>未显式设置的部分一律补 Univer 的缺省值，保证预览/打印与设计器同版式：
 * 水平对齐按值类型（数字右、布尔居中、其余左）、垂直顶端对齐、Arial 11pt、黑色、单元格内边距。</p>
 * <p>文字方向（td 左到右/右到左）与文字旋转（tr 角度、竖排）同样按 Univer 语义输出，
 * 旋转属于画布式排版，HTML 侧用 writing-mode / transform 近似。</p>
 * @param style 单元格样式（内联对象或样式表索引）
 * @param styleTable 工作簿样式表
 * @param options.ignoreBackground 忽略背景色（字段绑定格/明细区等设计器自动着色，不应进入打印）
 * @param options.cellValueType 单元格值类型（Univer CellValueType，缺省按字符串处理）
 * @returns CSS 声明表
 */
const styleToCss = (
  style: any,
  styleTable?: Record<string, any>,
  options?: { ignoreBackground?: boolean; cellValueType?: number }
): Record<string, string> => {
  const s = resolveStyleObject(style, styleTable);
  const css: Record<string, string> = {};
  // 自动着色的格子跳过背景：历史模板把「字段/公式/明细区」染成黄/蓝底，打印时不应带出
  if (s.bg?.rgb && !options?.ignoreBackground) css["background-color"] = s.bg.rgb;
  css.color = s.cl?.rgb || DEFAULT_TEXT_COLOR;
  css["font-family"] = s.ff || DEFAULT_FONT_FAMILY;
  // Univer 字号单位为 pt，屏幕/打印按 pt 输出
  css["font-size"] = `${s.fs || DEFAULT_FONT_SIZE_PT}pt`;
  if (s.bl) css["font-weight"] = "bold";
  if (s.it) css["font-style"] = "italic";
  const decorations: string[] = [];
  if (s.ul?.s) decorations.push("underline");
  if (s.st?.s) decorations.push("line-through");
  if (decorations.length) css["text-decoration"] = decorations.join(" ");
  // 水平对齐：显式设置优先（4/5/6 为两端/分散对齐），未设置时与 Univer 一致——数字右、布尔居中、其余左
  const alignMap: Record<number, string> = { 1: "left", 2: "center", 3: "right", 4: "justify", 5: "justify", 6: "justify" };
  if (s.ht && alignMap[s.ht]) css["text-align"] = alignMap[s.ht];
  else if (options?.cellValueType === CELL_VALUE_TYPE_NUMBER) css["text-align"] = "right";
  else if (options?.cellValueType === CELL_VALUE_TYPE_BOOLEAN) css["text-align"] = "center";
  else css["text-align"] = "left";
  // 垂直对齐：Univer 缺省为底端对齐——样式未设 vt 时渲染配置传 UNSPECIFIED，
  // engine-render `_verticalHandler` 的 else 分支按 height - pageHeight - paddingBottom 定位
  const vAlignMap: Record<number, string> = { 1: "top", 2: "middle", 3: "bottom" };
  css["vertical-align"] = (s.vt && vAlignMap[s.vt]) || "bottom";
  // 单元格内边距：沿用 Univer 缺省值，左右 2px 会占用内容宽度，影响换行位置
  const pd = s.pd;
  if (pd && (pd.t != null || pd.r != null || pd.b != null || pd.l != null)) {
    css.padding = `${pd.t ?? 0}px ${pd.r ?? 0}px ${pd.b ?? 0}px ${pd.l ?? 0}px`;
  } else {
    css.padding = DEFAULT_CELL_PADDING;
  }
  // 换行策略：3 自动换行；其余（含 1 溢出、2 截断）单行，溢出与否交给外层内容盒控制
  if (s.tb === WRAP_WRAP) {
    css["white-space"] = "pre-wrap";
    css["word-break"] = "break-word";
  } else {
    css["white-space"] = "nowrap";
  }
  // 文字方向：Univer TextDirection 1 左到右、2 右到左
  if (s.td === 2) css.direction = "rtl";
  else if (s.td === 1) css.direction = "ltr";
  // 文字旋转（tr）不写在这里：旋转要落在单元格内容包装层，直接给 td 加 transform 会破坏表格布局
  if (s.tr?.v === 1 || s.tr?.a) css.overflow = "visible";
  // 边框：bd 为四边定义，兼容 bl/bt/br/bb 宽度写法（逐边输出，避免只保留一条边）
  if (s.bd) {
    const border = s.bd;
    const side = (b: any) => {
      if (!b) return "";
      const spec = borderStyleOf(Number(b.s ?? 1));
      return spec ? `${spec.width}px ${spec.style} ${b.cl?.rgb ?? DEFAULT_TEXT_COLOR}` : "";
    };
    if (side(border.t)) css["border-top"] = side(border.t);
    if (side(border.b)) css["border-bottom"] = side(border.b);
    if (side(border.l)) css["border-left"] = side(border.l);
    if (side(border.r)) css["border-right"] = side(border.r);
  } else {
    const w = (v: any) => (v ? `${Math.max(1, Math.round(Number(v)))}px solid #000000` : "");
    if (w(s.bt)) css["border-top"] = w(s.bt);
    if (w(s.bb)) css["border-bottom"] = w(s.bb);
    if (s.bl && typeof s.bl === "number" && s.bl > 1) css["border-left"] = w(s.bl);
    if (w(s.br)) css["border-right"] = w(s.br);
  }
  return css;
};

/**
 * 文字旋转（Univer TextRotation）→ 内容包装层 CSS
 * <p>与 convertTextRotation 同口径：v=1 视为竖排（Vertex/Center 角均 90°），否则按 a 角度旋转。
 * 正角度在 Excel/Univer 中为逆时针，CSS rotate 正值为顺时针，故取反。</p>
 * @param style 单元格样式
 * @param styleTable 工作簿样式表
 * @returns 包装层 CSS；无旋转返回 null
 */
const textRotationToCss = (style: any, styleTable?: Record<string, any>): Record<string, string> | null => {
  const rotation = resolveStyleObject(style, styleTable)?.tr;
  if (!rotation) return null;
  if (rotation.v === 1) {
    return { display: "inline-block", "writing-mode": "vertical-rl", "text-orientation": "upright" };
  }
  const angle = Number(rotation.a);
  if (!Number.isFinite(angle) || angle === 0) return null;
  return { display: "inline-block", transform: `rotate(${-angle}deg)`, "transform-origin": "center center" };
};

/**
 * 绑定/占位符字段值 → 显示文本（先按数字格式渲染，不可格式化时按原值输出）
 * <p>设计器里绑定格显示的是占位符文本，看不到数字格式效果；但运行时该格是真实数值，
 * 用户给金额列设的千分位/百分比格式必须在打印结果里体现。</p>
 * @param value 字段值
 * @param format 单元格数字格式
 * @returns 显示文本
 */
const formatBoundValue = (value: any, format: NumberFormatContext | null): string => {
  const formatted = formatNumberText(value, format, typeof value === "number" ? CELL_VALUE_TYPE_NUMBER : undefined);
  return formatted ?? formatValue(value);
};

/**
 * 取单元格显示文本（公式优先，其次 binding，最后解析字段占位符文本）
 * @param sheetId 工作表 ID
 * @param row 源行号
 * @param col 源列号
 * @param raw 单元格原始数据（Univer cellData 的单元格对象或值）
 * @param docValue 模板文档
 * @param dataRow 当前明细行（无明细或静态行时为空）
 * @param data 当前报告的主表数据（含子表数组）
 * @param readCell 单元格取值器（公式内的 A1 引用按设计期模板坐标解析）
 * @param numberFormat 单元格数字格式（仅在文本直接来自单元格原始值时生效）
 * @returns 单元格展示文本
 */
const cellText = (
  sheetId: string,
  row: number,
  col: number,
  raw: any,
  docValue: PrintTemplateDoc,
  dataRow: Record<string, any> | undefined,
  data: Record<string, any>,
  readCell?: (ref: string) => string | number | null,
  numberFormat?: NumberFormatContext | null
) => {
  if (raw === null || raw === undefined || raw === "") return "";
  // 取文本来源：设计器「插入公式」按文本类型写入（v 即 "=表达式"，无 f）；
  // 若用户在单元格里直接敲等号公式，Univer 会把原文存到 f、v 变成结果/错误值，此时以 f 原文求值。
  // 仅当 f 本身是打印公式时才用 f，避免普通 Excel 公式丢掉已算好的 v。
  const isObj = typeof raw === "object" && raw !== null;
  const rawFormula = isObj && typeof raw.f === "string" && isPrintFormula(raw.f) ? raw.f : "";
  // 富文本单元格（ICellData.p）没有 v，文本在 dataStream 里
  const text = rawFormula || (isObj ? (raw.p ? richPlainText(raw.p) : raw.v) : raw);
  if (text === null || text === undefined || text === "") return "";
  const str = String(text);
  // 公式单元格：完整表达式由公式引擎求值（四则/字段/单元格引用/聚合/业务函数），未命中回退原文。
  // 明细行上下文随 row 传入，使 items.amount 在该行内取当前行值（避免整列聚合）。
  if (isPrintFormula(str)) {
    const computedText = evaluatePrintFormula(str, { data: data ?? {}, row: dataRow, readCell });
    if (computedText !== null) return computedText;
    // 公式求值失败（语法错误 / 未注册函数等）：若单元格带表格引擎缓存的结果（v），
    // 退回缓存值，避免普通 Excel 公式反而把公式原文打印出来
    if (rawFormula) {
      const cached = isObj ? raw.v : undefined;
      if (cached !== null && cached !== undefined && cached !== "") return formatBoundValue(cached, numberFormat ?? null);
    }
  }
  const binding = docValue.bindings?.[`${sheetId}!${row},${col}`];
  if (binding) {
    return formatBoundValue(resolveValue(binding.fieldKey, dataRow, data), numberFormat ?? null);
  }
  const match = str.match(/^\[([^\]]+)\]$/);
  if (match) {
    return formatBoundValue(resolveValue(match[1], dataRow, data), numberFormat ?? null);
  }
  // 单元格原始值：按数字格式显示（与设计器 sheets-numfmt 拦截器同口径）
  const formatted = formatNumberText(isObj ? raw.v : raw, numberFormat ?? null, isObj ? raw.t : undefined);
  return formatted ?? str;
};

/**
 * 构建单个工作表的渲染表（表头行与数据行分开：表头跨页重复用 thead 承载）
 * <p>明细扩展语义：纵向把 startRow..endRow 作为行组按明细逐组向下复制；
 * 横向按 columnsPerRow 把明细铺到同一行的多个列组，列组序号 = i % columnsPerRow、
 * 行组序号 = floor(i / columnsPerRow)。缺省参数等价于「单行纵向复制」的历史行为。</p>
 * @param sheetId 工作表 ID
 * @param docValue 模板文档（工作簿快照 + 绑定 + 扩展配置）
 * @param data 当前报告的主表数据（子表以子模型编码为键嵌入数组）
 * @param modelId 关联的数据模型 ID（业务字段图片拼文件地址时带上，供后端校验归属）
 * @param images 当前工作表的浮层图片（锚点行/列要计入输出表范围）
 * @returns 渲染页（表头行、正文行、列宽）
 */
const buildSheet = (
  sheetId: string,
  docValue: PrintTemplateDoc,
  data: Record<string, any>,
  modelId?: string,
  images: PrintDrawingImage[] = []
): RenderPage => {
  const sheet = docValue.workbook?.sheets?.[sheetId] ?? {};
  const cellData: Record<string, Record<string, any>> = sheet.cellData ?? {};
  const rowData: Record<string, any> = sheet.rowData ?? {};
  const columnData: Record<string, any> = sheet.columnData ?? {};
  const styleTable: Record<string, any> = docValue.workbook?.styles ?? {};
  const merges: any[] = sheet.mergeData ?? [];
  const configuredExpansions = (docValue.expansions ?? []).filter(e => e.sheetId === sheetId);
  // 只绑了明细字段、没有扩展区配置（直接拖字段或早期模板）时按行推导隐式扩展区，
  // 否则预览与打印都只取第一条明细
  const expansions = [
    ...configuredExpansions,
    ...buildImpliedExpansions(sheetId, docValue.bindings ?? {}, configuredExpansions)
  ];
  // 数字格式区域与日期系统：与设计器共用工作簿快照上的配置（未设置时按 zh-CN / 1900 系统）
  const numberLocale = getNumfmtLocaleTag(docValue.workbook?.locale ?? "zhCN");
  const numberDateSystem: DateSystem =
    docValue.workbook?.dateSystem === DateSystem.Date1904 ? DateSystem.Date1904 : DEFAULT_DATE_SYSTEM;

  // 扩展计划：补齐方向 / 行范围 / 列组数的缺省值，存量模板（只写 templateRow）行为不变
  const plans: ExpansionPlan[] = expansions.map(expansion => {
    const cols = Object.keys(expansion.columns ?? {})
      .map(Number)
      .filter(value => Number.isFinite(value));
    const minCol = cols.length ? Math.min(...cols) : 0;
    const maxCol = cols.length ? Math.max(...cols) : minCol;
    const templateRow = Math.max(0, toNumber(expansion.templateRow, 0));
    const rawStart = toNumber(expansion.startRow, templateRow);
    const rawEnd = toNumber(expansion.endRow, templateRow);
    const startRow = Math.max(0, Math.min(rawStart, rawEnd));
    const endRow = Math.max(startRow, rawStart, rawEnd);
    const direction: "vertical" | "horizontal" = expansion.direction === "horizontal" ? "horizontal" : "vertical";
    // 父格分组只在纵向扩展生效，且分组字段必须绑定在明细列上（否则定位不到父格列，分组自动失效）
    const groupByRaw = direction === "vertical" ? String(expansion.groupBy ?? "").trim() : "";
    const groupColumnKey = groupByRaw
      ? Object.entries(expansion.columns ?? {}).find(([, key]) => key === groupByRaw)?.[0]
      : undefined;
    const groupColumn = groupColumnKey === undefined ? -1 : Number(groupColumnKey);
    return {
      expansion,
      direction,
      startRow,
      endRow,
      minCol,
      maxCol,
      colSpan: Math.max(1, maxCol - minCol + 1),
      columnsPerRow: Math.max(1, Math.floor(toNumber(expansion.columnsPerRow, 1))),
      groupBy: groupColumn >= 0 ? groupByRaw : "",
      groupColumn,
      groupDisplay: expansion.groupDisplay === "header" ? "header" : "merge",
      groupSubtotal: Boolean(expansion.groupSubtotal)
    };
  });

  // 设计器自动着色的格子（字段绑定格、明细表头/模板行、公式格）：打印一律不出背景色。
  // 绑定与明细区按模板元数据登记；公式格在下面按单元格原文识别（用户手动设色的普通格不受影响）。
  const autoDecorated = new Set<string>();
  Object.keys(docValue.bindings ?? {}).forEach(key => {
    const [bindingSheetId, coord] = key.split("!");
    if (bindingSheetId === sheetId && coord) autoDecorated.add(coord);
  });
  plans.forEach(plan => {
    const headerRow = toNumber(plan.expansion.headerRow, -1);
    Object.keys(plan.expansion.columns ?? {}).forEach(colKey => {
      if (headerRow >= 0) autoDecorated.add(`${headerRow},${colKey}`);
      for (let r = plan.startRow; r <= plan.endRow; r++) autoDecorated.add(`${r},${colKey}`);
    });
  });

  let maxRow = 0;
  let maxCol = 0;
  Object.keys(cellData).forEach(r => {
    const row = Number(r);
    maxRow = Math.max(maxRow, row);
    Object.keys(cellData[r] ?? {}).forEach(c => (maxCol = Math.max(maxCol, Number(c))));
  });
  merges.forEach(m => {
    maxRow = Math.max(maxRow, toNumber(m.endRow, 0));
    maxCol = Math.max(maxCol, toNumber(m.endColumn, 0));
  });
  plans.forEach(plan => {
    maxRow = Math.max(maxRow, plan.endRow, toNumber(plan.expansion.headerRow, 0));
    maxCol = Math.max(maxCol, plan.maxCol);
  });
  // 图片锚在空白行/末尾行时，这些行列不在 cellData/merge/plans 里；不计入范围会导致
  // 锚点行不生成、renderPageImages 找不到落点而整张丢图
  const drawingExtent = measureDrawingExtent(images);
  maxRow = Math.max(maxRow, drawingExtent.maxRow);
  maxCol = Math.max(maxCol, drawingExtent.maxCol);

  const baseCols = maxCol + 1;
  let totalCols = baseCols;
  plans.forEach(plan => {
    if (plan.direction !== "horizontal") return;
    // 横向：列组 0 占 minCol..maxCol，其后每个列组整体右移 colSpan 列
    totalCols = Math.max(totalCols, plan.maxCol + 1 + (plan.columnsPerRow - 1) * plan.colSpan);
  });

  const baseWidths: number[] = [];
  for (let c = 0; c < baseCols; c++) {
    baseWidths.push(Number(columnData[c]?.w ?? sheet.defaultColumnWidth ?? DEFAULT_COLUMN_WIDTH));
  }
  const columnWidths: number[] = [];
  for (let c = 0; c < totalCols; c++) {
    if (c < baseCols) {
      columnWidths.push(baseWidths[c]);
      continue;
    }
    // 新增列沿用源列组的列宽，保证横向复制后每列视觉宽度与原列一致
    const horizontalPlan = plans.find(
      plan =>
        plan.direction === "horizontal" && c > plan.maxCol && c <= plan.maxCol + (plan.columnsPerRow - 1) * plan.colSpan
    );
    const sourceCol = horizontalPlan ? horizontalPlan.minCol + ((c - horizontalPlan.minCol) % horizontalPlan.colSpan) : c;
    columnWidths.push(baseWidths[sourceCol] ?? Number(sheet.defaultColumnWidth ?? DEFAULT_COLUMN_WIDTH));
  }

  /** 查找覆盖指定源坐标的原始合并区 */
  const findMerge = (row: number, col: number) =>
    merges.find(
      m =>
        row >= toNumber(m.startRow, -1) &&
        row <= toNumber(m.endRow, -1) &&
        col >= toNumber(m.startColumn, -1) &&
        col <= toNumber(m.endColumn, -1)
    );

  /**
   * 计算单元格生效的合并区：裁剪到所属扩展区内，避免复制的行组被跨区合并吞掉
   * @param row 源行号
   * @param col 源列号
   * @param plan 当前行所属的扩展计划（静态行不传）
   * @returns 裁剪后的合并区；无合并或裁剪后为空返回 null
   */
  const effectiveMerge = (row: number, col: number, plan?: ExpansionPlan) => {
    const raw = findMerge(row, col);
    if (!raw) return null;
    let startRow = toNumber(raw.startRow, row);
    let endRow = toNumber(raw.endRow, row);
    let startColumn = toNumber(raw.startColumn, col);
    let endColumn = toNumber(raw.endColumn, col);
    if (plan) {
      // 行裁剪只在行组范围内生效（横向重复的表头行可能位于行组之外）
      if (row >= plan.startRow && row <= plan.endRow) {
        startRow = Math.max(startRow, plan.startRow);
        endRow = Math.min(endRow, plan.endRow);
      }
      if (plan.direction === "horizontal") {
        startColumn = Math.max(startColumn, plan.minCol);
        endColumn = Math.min(endColumn, plan.maxCol);
      }
    } else {
      // 静态行：合并区不得跨入后续扩展区（否则扩展出来的副本会被上层合并覆盖）
      plans.forEach(item => {
        if (item.startRow > row && endRow >= item.startRow) endRow = Math.min(endRow, item.startRow - 1);
      });
    }
    if (endRow < startRow || endColumn < startColumn) return null;
    return { startRow, endRow, startColumn, endColumn };
  };

  /**
   * 判断邻格是否可被文本覆盖（Univer isCellCoverable：无值与富文本、未禁止覆盖、不在合并区内）
   * @param row 源行号
   * @param col 源列号
   * @returns 可覆盖返回 true
   */
  const isCoverableCell = (row: number, col: number): boolean => {
    if (col < 0 || col >= baseCols) return false;
    // 明细区绑定了字段的列会在打印时填入数据，不能被当作空白
    if (
      plans.some(
        plan =>
          row >= plan.startRow &&
          row <= plan.endRow &&
          plan.direction !== "horizontal" &&
          plan.expansion.columns[String(col)] !== undefined
      )
    ) {
      return false;
    }
    if (findMerge(row, col)) return false;
    const target = cellData[String(row)]?.[String(col)];
    if (!target) return true;
    if (typeof target !== "object") return String(target ?? "").length === 0;
    const value = target.v;
    const hasValue = value !== null && value !== undefined && String(value).length > 0;
    if (hasValue || target.p) return false;
    return target.coverable !== false;
  };

  /**
   * 计算文本可溢出宽度（Univer OVERFLOW 语义）
   * <p>只有「未指定/溢出」换行策略下的文本才会延伸：左对齐向右、右对齐向左、居中向两侧，
   * 且只能延伸到相邻空白格，遇到有内容/合并/扩展区的格子立即截断。
   * 数字与布尔值不溢出；两端/分散对齐铺满整格不溢出；合并单元格不溢出；含手动换行的单元格不溢出。</p>
   * @param row 源行号
   * @param col 源列号
   * @param plan 该行所属扩展计划
   * @param text 单元格文本
   * @param style 单元格样式对象
   * @param valueType 单元格值类型
   * @returns 左右可溢出宽度（px）；不适用返回 null
   */
  const resolveOverflow = (
    row: number,
    col: number,
    plan: ExpansionPlan | undefined,
    text: string,
    style: any,
    valueType?: number
  ): { left: number; right: number } | null => {
    // 横向扩展的列组整体右移，邻格语义已重排，不做溢出以免内容错位
    if (plan?.direction === "horizontal") return null;
    if (!text || text.includes("\n")) return null;
    if (style.tr?.v === 1 || style.tr?.a) return null;
    const wrap = Number(style.tb ?? 0);
    if (wrap === WRAP_WRAP || wrap === WRAP_CLIP) return null;
    if (valueType === CELL_VALUE_TYPE_NUMBER || valueType === CELL_VALUE_TYPE_BOOLEAN) return null;
    const align = Number(style.ht ?? 0);
    if (FULL_WIDTH_ALIGNMENTS.has(align)) return null;
    if (findMerge(row, col)) return null;
    let left = 0;
    let right = 0;
    if (align === 2 || align === 3) {
      for (let cc = col - 1; cc >= 0; cc--) {
        if (!isCoverableCell(row, cc)) break;
        left += columnWidths[cc] ?? DEFAULT_COLUMN_WIDTH;
      }
    }
    if (align !== 3) {
      for (let cc = col + 1; cc < baseCols; cc++) {
        if (!isCoverableCell(row, cc)) break;
        right += columnWidths[cc] ?? DEFAULT_COLUMN_WIDTH;
      }
    }
    return left || right ? { left, right } : null;
  };

  /**
   * 创建单元格显示文本取值器（供公式内的单元格引用使用）
   * <p>引用按「设计期模板坐标」解析：明细行复制出来的行引用同一模板坐标，不做相对偏移；
   * 合并单元格取左上角的值；公式格递归求值，带结果缓存与循环引用检测。</p>
   * @param docValue 模板文档
   * @param data 当前报告数据
   * @param record 当前明细行（静态行 / 无明细时为 undefined）
   * @returns A1 坐标 → 单元格显示文本（坐标非法返回 null）
   */
  const createCellReader = (
    docValue: PrintTemplateDoc,
    data: Record<string, any>,
    record?: Record<string, any>
  ): ((ref: string) => string | null) => {
    /** 当前行上下文下的单元格文本缓存（同一坐标只求值一次） */
    const cache = new Map<string, string>();
    /** 正在求值的模板坐标栈（循环引用检测） */
    const stack: string[] = [];
    let circularWarned = false;
    const read = (ref: string): string | null => {
      const position = parseCellRef(ref);
      if (!position) return null;
      const merge = findMerge(position.row, position.col);
      const row = merge ? toNumber(merge.startRow, position.row) : position.row;
      const col = merge ? toNumber(merge.startColumn, position.col) : position.col;
      const key = toCellRef(row, col);
      if (cache.has(key)) return cache.get(key) ?? "";
      if (stack.includes(key)) {
        if (!circularWarned) {
          circularWarned = true;
          console.warn(`[print-template] 检测到循环引用：${stack.join(" → ")} → ${key}，按 #CIRCULAR 输出`);
        }
        return "#CIRCULAR";
      }
      stack.push(key);
      try {
        const cell = cellData[String(row)]?.[String(col)] ?? {};
        const text = cellText(sheetId, row, col, cell, docValue, record, data, read);
        cache.set(key, text);
        return text;
      } finally {
        stack.pop();
      }
    };
    return read;
  };

  /**
   * 按源行生成一行输出（横向列组按块整体右移，合并区随列偏移重排）
   * @param options 行构造参数
   * @returns 渲染行
   */
  const buildOutputRow = (options: OutputRowOptions): RenderRow => {
    const { sourceRow, plan, records, keepStatic, section, scopedData, groupKey, hideGroupValue } = options;
    // 分组小计行把子表数组换成当前组：公式聚合（=SUM(items.amount)）只作用于本组
    const scope = scopedData ?? data;
    const cells: RenderCell[] = [];
    // 同行共享单元格取值器（同一明细行上下文下缓存引用结果）；横向列组按块各用一个
    const readers = new Map<number, (ref: string) => string | null>();
    const readerFor = (blockIndex: number): ((ref: string) => string | null) => {
      const cached = readers.get(blockIndex);
      if (cached) return cached;
      const record = keepStatic ? undefined : records?.[blockIndex];
      const reader = createCellReader(docValue, scope, record);
      readers.set(blockIndex, reader);
      return reader;
    };
    for (let c = 0; c < totalCols; c++) {
      let sourceCol = c;
      let blockIndex = 0;
      if (plan?.direction === "horizontal" && c >= plan.minCol) {
        blockIndex = Math.floor((c - plan.minCol) / plan.colSpan);
        sourceCol = plan.minCol + ((c - plan.minCol) % plan.colSpan);
      }
      const cell = cellData[String(sourceRow)]?.[String(sourceCol)] ?? {};
      const merge = effectiveMerge(sourceRow, sourceCol, plan);
      // 合并区只在左上角输出单元格，其余位置留占位
      if (merge && (merge.startRow !== sourceRow || merge.startColumn !== sourceCol)) {
        cells.push({ text: "", html: "", rowspan: 1, colspan: 1, style: {}, skip: true });
        continue;
      }
      const cellRecord = keepStatic ? undefined : records?.[plan?.direction === "horizontal" ? blockIndex : 0];
      const fieldKey = plan ? plan.expansion.columns[String(sourceCol)] : undefined;
      // 自动生成的格（字段占位符、打印公式、明细区格）忽略背景色，避免设计器的标记底色进打印
      const rawValue = typeof cell === "object" && cell !== null ? (cell.f ?? cell.v) : cell;
      const rawText = typeof rawValue === "string" ? rawValue.trim() : "";
      const autoText = /^\[[^\]]+\]$/.test(rawText) || isPrintFormula(rawText);
      const ignoreBackground = autoText || autoDecorated.has(`${sourceRow},${sourceCol}`);
      const cellStyle = resolveStyleObject(cell.s, styleTable);
      const numberFormat = resolveNumberFormat(cell.s, styleTable, numberLocale, numberDateSystem);
      const valueType = typeof cell.t === "number" ? cell.t : undefined;
      // 业务字段图片：整格声明 [IMG:字段] 时把字段里的文件 ID 换成同源图片地址，忽略文本与富文本
      const imageFieldRef = parseImagePlaceholder(rawText);
      const imageValue = imageFieldRef ? resolveValue(imageFieldRef, cellRecord, scope) : undefined;
      const imageUrls = imageFieldRef
        ? buildImageUrls(imageValue, { dataId: scope?.id, modelId })
        : undefined;
      let text: string;
      if (!keepStatic && plan && fieldKey !== undefined && sourceCol >= plan.minCol && sourceCol <= plan.maxCol) {
        // 明细列同样套用单元格数字格式（金额/百分比列在打印时与设计期显示一致）
        text = formatBoundValue(cellRecord?.[fieldKey], numberFormat);
      } else if (imageFieldRef && !imageUrls?.length) {
        // 图片字段没有可用图片地址（值不是文件 ID 或为空）时回退实际值，避免整格空白
        text = formatBoundValue(imageValue, numberFormat);
      } else {
        // 公式内的单元格引用按设计期模板坐标解析（复制行不做相对偏移）；
        // 明细行上下文取当前列组对应的明细行 record
        text = cellText(
          sheetId,
          sourceRow,
          sourceCol,
          cell,
          docValue,
          cellRecord,
          scope,
          readerFor(blockIndex),
          numberFormat
        );
      }
      // 富文本单元格保留 run 级样式；其余按纯文本转义（手动换行转 <br/>）
      const richHtml = cellHtml(cell, text);
      const style = styleToCss(cell.s, styleTable, { ignoreBackground, cellValueType: cell.t });
      const overflow = imageUrls ? null : resolveOverflow(sourceRow, sourceCol, plan, text, cellStyle, valueType);
      let contentWidth: number | undefined;
      if (overflow) {
        const pd = { ...DEFAULT_PADDING, ...(cellStyle.pd ?? {}) };
        const inner = Math.max(1, (columnWidths[c] ?? DEFAULT_COLUMN_WIDTH) - pd.l - pd.r);
        contentWidth = Math.round(inner + overflow.left + overflow.right);
        style.overflow = "visible";
      }
      // header 模式：明细行的父格列留空，分组值只由组头行显示
      const hideCell = Boolean(hideGroupValue && plan && sourceCol === plan.groupColumn);
      cells.push({
        text: hideCell ? "" : text,
        html: hideCell ? "" : richHtml,
        rowspan: merge ? merge.endRow - merge.startRow + 1 : 1,
        colspan: merge ? merge.endColumn - merge.startColumn + 1 : 1,
        style,
        contentStyle: textRotationToCss(cell.s, styleTable) ?? undefined,
        contentWidth: hideCell ? undefined : contentWidth,
        imageUrls: hideCell ? undefined : imageUrls
      });
    }
    // 行高与设计器画布同口径：优先行级 h，其次工作表缺省行高，最后回退 Univer 默认行高
    const rawHeight = Number(rowData[String(sourceRow)]?.h ?? sheet.defaultRowHeight ?? DEFAULT_ROW_HEIGHT);
    const height = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : DEFAULT_ROW_HEIGHT;
    return {
      originRow: sourceRow,
      height,
      cells,
      section,
      groupKey,
      groupColumn: groupKey && plan && plan.groupColumn >= 0 ? plan.groupColumn : undefined,
      groupDisplay: groupKey && plan ? plan.groupDisplay : undefined
    };
  };

  // 表头重复区：取第一个明细区的表头行，其及之前的内容作为 thead（每页重复打印）；
  // 合并单元格跨过表头行时无法拆分 thead/tbody（HTML 表格的跨行合并不能跨越分区），退回整表 body。
  const firstHeaderRow = plans.length ? Math.min(...plans.map(plan => toNumber(plan.expansion.headerRow, 0))) : -1;
  const headerSpanMerge = merges.some(
    m => toNumber(m.startRow, 0) <= firstHeaderRow && toNumber(m.endRow, 0) > firstHeaderRow
  );
  const repeatHeader = firstHeaderRow >= 0 && !headerSpanMerge;
  const sectionOf = (row: number): "head" | "body" => (repeatHeader && row <= firstHeaderRow ? "head" : "body");

  const rows: RenderRow[] = [];

  /** 父格列展示格式化：与单元格数字格式一致，避免 1 与 1.00 被分成两组 */
  const groupValueFormat = (plan: ExpansionPlan, value: unknown): string => {
    const cell = cellData[String(plan.startRow)]?.[String(plan.groupColumn)] ?? {};
    const format = resolveNumberFormat(cell.s, styleTable, numberLocale, numberDateSystem);
    return formatBoundValue(value, format);
  };

  /** 组头行（header 模式）：只在父格列写分组值，其余单元格留空，不参与模板行纵向合并 */
  const buildGroupHeaderRow = (plan: ExpansionPlan, group: RowGroup, groupKey: string): RenderRow => {
    const base = buildOutputRow({ sourceRow: plan.startRow, plan, keepStatic: true, section: "body" });
    // 父格列落在合并区内时取合并区左上角作为显示位置
    const merge = findMerge(plan.startRow, plan.groupColumn);
    const displayCol = merge ? toNumber(merge.startColumn, plan.groupColumn) : plan.groupColumn;
    const cells = base.cells.map((cell, index) => ({
      ...cell,
      text: index === displayCol ? group.label : "",
      html: index === displayCol ? textToHtml(group.label) : "",
      imageUrls: undefined,
      contentWidth: undefined,
      rowspan: 1
    }));
    return { ...base, cells, groupKey, groupColumn: plan.groupColumn, groupDisplay: plan.groupDisplay, groupHeader: true };
  };

  /**
   * 组尾小计行
   * <p>首列写「小计」，明细数值列按组求和（套用该列数字格式），公式列保留按组作用域求出的结果，
   * 其余静态文本留空。小计行不画图片、不参与合并。</p>
   */
  const buildSubtotalRow = (
    plan: ExpansionPlan,
    group: RowGroup,
    scopedData: Record<string, any>,
    groupKey: string
  ): RenderRow => {
    const lastRecord = group.rows[group.rows.length - 1];
    const base = buildOutputRow({ sourceRow: plan.startRow, plan, records: [lastRecord], section: "body", scopedData });
    // 分组列本身就是首列时，把小计标签放到右侧一列，避免覆盖父格列
    const labelCol = plan.minCol === plan.groupColumn && plan.groupColumn < plan.maxCol ? plan.minCol + 1 : plan.minCol;
    const cells = base.cells.map((cell, index) => {
      const sourceCell = cellData[String(plan.startRow)]?.[String(index)] ?? {};
      const rawValue = typeof sourceCell === "object" && sourceCell !== null ? (sourceCell.f ?? sourceCell.v) : sourceCell;
      const rawText = typeof rawValue === "string" ? rawValue.trim() : "";
      const fieldKey = plan.expansion.columns[String(index)];
      let text = "";
      if (index === labelCol) {
        text = "小计";
      } else if (fieldKey !== undefined) {
        const values = group.rows
          .map(row => row?.[fieldKey])
          .filter(value => value !== null && value !== undefined && value !== "")
          .map(value => Number(value))
          .filter(value => Number.isFinite(value));
        if (values.length) {
          const format = resolveNumberFormat(sourceCell.s, styleTable, numberLocale, numberDateSystem);
          text = formatBoundValue(values.reduce((sum, value) => sum + value, 0), format);
        }
      } else if (isPrintFormula(rawText)) {
        text = cell.text;
      }
      return {
        ...cell,
        text,
        html: textToHtml(text),
        imageUrls: undefined,
        contentWidth: undefined,
        rowspan: 1,
        colspan: 1,
        skip: false
      };
    });
    return { ...base, cells, groupKey, groupColumn: plan.groupColumn, groupDisplay: plan.groupDisplay, subtotal: true };
  };

  /** 纵向扩展：每个明细行复制整段模板行组，缺数据时保留一组空模板行（与历史行为一致） */
  const emitVerticalPlan = (plan: ExpansionPlan) => {
    const subRows: Record<string, any>[] = Array.isArray(data?.[plan.expansion.subCode])
      ? data[plan.expansion.subCode]
      : [];
    // 未设父格分组或没有数据：保持历史行为（逐条复制，空数据留一组空模板行）
    if (!plan.groupBy || !subRows.length) {
      const records: (Record<string, any> | undefined)[] = subRows.length ? subRows : [undefined];
      records.forEach(record => {
        for (let r = plan.startRow; r <= plan.endRow; r++) {
          rows.push(buildOutputRow({ sourceRow: r, plan, records: [record], section: sectionOf(r) }));
        }
      });
      return;
    }
    // 分组父格：同字段值的明细连续成组，组内公式与汇总只作用于本组
    const groups = groupRows(subRows, plan.groupBy, value => groupValueFormat(plan, value));
    groups.forEach(group => {
      // 分组键带上扩展区标识：同表多个明细区按同一字段分组时不会互相连成一段
      const groupKey = `${plan.expansion.id}::${group.key}`;
      const scopedData = { ...data, [plan.expansion.subCode]: group.rows };
      if (plan.groupDisplay === "header") rows.push(buildGroupHeaderRow(plan, group, groupKey));
      group.rows.forEach(record => {
        for (let r = plan.startRow; r <= plan.endRow; r++) {
          rows.push(
            buildOutputRow({
              sourceRow: r,
              plan,
              records: [record],
              section: sectionOf(r),
              scopedData,
              groupKey,
              // 组头已显示分组值，明细行的父格列留空，避免同组内重复
              hideGroupValue: plan.groupDisplay === "header"
            })
          );
        }
      });
      if (plan.groupSubtotal) rows.push(buildSubtotalRow(plan, group, scopedData, groupKey));
    });
  };

  /** 横向扩展：每个行组横向铺 columnsPerRow 个列组，行组之间重复锚点表头 */
  const emitHorizontalPlan = (plan: ExpansionPlan) => {
    const subRows: Record<string, any>[] = Array.isArray(data?.[plan.expansion.subCode])
      ? data[plan.expansion.subCode]
      : [];
    const perRow = plan.columnsPerRow;
    const headerRow = toNumber(plan.expansion.headerRow, -1);
    const repeatHeaderInGroup = headerRow >= 0 && headerRow < plan.startRow && headerRow !== toNumber(plan.expansion.templateRow, -1);
    const groupCount = subRows.length ? Math.ceil(subRows.length / perRow) : 1;
    for (let group = 0; group < groupCount; group++) {
      if (repeatHeaderInGroup) {
        // 表头按列组复制，原位置的静态表头行不再输出（见 movedHeaderRows）
        rows.push(buildOutputRow({ sourceRow: headerRow, plan, keepStatic: true, section: "body" }));
      }
      const blockRecords = Array.from({ length: perRow }, (_item, index) => subRows[group * perRow + index]);
      for (let r = plan.startRow; r <= plan.endRow; r++) {
        rows.push(buildOutputRow({ sourceRow: r, plan, records: blockRecords, section: sectionOf(r) }));
      }
    }
  };

  const plansByStart = new Map<number, ExpansionPlan[]>();
  plans.forEach(plan => {
    const list = plansByStart.get(plan.startRow) ?? [];
    list.push(plan);
    plansByStart.set(plan.startRow, list);
  });
  // 横向扩展会把锚点表头搬到每个行组上方，原位置的静态表头行不再单独输出
  const movedHeaderRows = new Set<number>();
  plans.forEach(plan => {
    const headerRow = toNumber(plan.expansion.headerRow, -1);
    if (
      plan.direction === "horizontal" &&
      headerRow >= 0 &&
      headerRow < plan.startRow &&
      headerRow !== toNumber(plan.expansion.templateRow, -1)
    ) {
      movedHeaderRows.add(headerRow);
    }
  });

  for (let r = 0; r <= maxRow; r++) {
    const startPlans = plansByStart.get(r);
    if (startPlans?.length) {
      startPlans.forEach(plan => {
        if (plan.direction === "horizontal") emitHorizontalPlan(plan);
        else emitVerticalPlan(plan);
      });
      r = Math.max(...startPlans.map(plan => plan.endRow));
      continue;
    }
    if (movedHeaderRows.has(r)) continue;
    rows.push(buildOutputRow({ sourceRow: r, section: sectionOf(r) }));
  }

  return {
    sheetId,
    headRows: rows.filter(row => row.section === "head"),
    bodyRows: rows.filter(row => row.section !== "head"),
    columnWidths
  };
};

/** 按报告拆分的渲染页（批量打印时每个数据各渲染一套工作表） */
const pageGroups = computed<RenderPage[][]>(() =>
  docs.value.map((docValue, reportIndex) => {
    if (!docValue?.workbook?.sheets) return [];
    const order: string[] = docValue.workbook.sheetOrder?.length
      ? docValue.workbook.sheetOrder
      : Object.keys(docValue.workbook.sheets);
    const reportData = reportList.value[reportIndex];
    const data = reportData?.data ?? {};
    return order
      .filter(id => docValue.workbook.sheets[id])
      .map(id => buildSheet(id, docValue, data, reportData?.modelId, drawings.value[reportIndex]?.[id] ?? []));
  })
);

/** HTML 转义（业务数据直接拼接进打印文档，必须转义） */
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] ?? ch));

/**
 * 文本 → 展示 HTML（转义后把单元格内的手动换行渲染成 <br/>）
 * <p>Univer 单元格内 Alt+Enter 写入的是 \n（富文本为 \r\n），设计器会换行显示，打印必须一致。</p>
 * @param text 纯文本
 * @returns 已转义的 HTML
 */
const textToHtml = (text: string) => escapeHtml(text).replace(/\r\n?|\n/g, "<br/>");

/**
 * 富文本片段样式（Univer ITextStyle）→ 内联 CSS
 * @param ts 文本片段样式
 * @returns 内联 CSS 声明串（无样式为空串）
 */
const richTextRunCss = (ts: any): string => {
  if (!ts) return "";
  const css: Record<string, string> = {};
  if (ts.bl) css["font-weight"] = "bold";
  if (ts.it) css["font-style"] = "italic";
  const decorations: string[] = [];
  if (ts.ul?.s) decorations.push("underline");
  if (ts.st?.s) decorations.push("line-through");
  if (decorations.length) css["text-decoration"] = decorations.join(" ");
  if (ts.cl?.rgb) css.color = ts.cl.rgb;
  if (ts.fs) css["font-size"] = `${ts.fs}pt`;
  if (ts.ff) css["font-family"] = ts.ff;
  if (ts.bg?.rgb) css["background-color"] = ts.bg.rgb;
  return Object.entries(css)
    .map(([key, value]) => `${key}:${value}`)
    .join(";");
};

/**
 * 富文本单元格（Univer ICellData.p）→ 展示 HTML
 * <p>按 textRuns 的字符区间切分段落，逐段套用片段样式；段落结束的 \r\n 转为换行。</p>
 * @param documentData 富文本文档（IDocumentData）
 * @returns 展示 HTML
 */
const richTextToHtml = (documentData: any): string => {
  const stream = documentData?.body?.dataStream;
  if (typeof stream !== "string" || !stream) return "";
  const defaultStyle = documentData?.documentStyle?.textStyle ?? {};
  const runs = (Array.isArray(documentData?.body?.textRuns) ? documentData.body.textRuns : [])
    .map((run: any) => ({
      st: Math.max(0, toNumber(run?.st, 0)),
      ed: Math.max(0, toNumber(run?.ed, 0)),
      ts: run?.ts ?? defaultStyle
    }))
    .filter((run: any) => run.ed > run.st)
    .sort((a: any, b: any) => a.st - b.st);
  const segments: { text: string; style: any }[] = [];
  let cursor = 0;
  runs.forEach((run: any) => {
    const st = Math.min(run.st, stream.length);
    const ed = Math.min(run.ed, stream.length);
    if (ed <= st) return;
    if (st > cursor) segments.push({ text: stream.slice(cursor, st), style: defaultStyle });
    if (ed > Math.max(st, cursor)) segments.push({ text: stream.slice(Math.max(st, cursor), ed), style: run.ts });
    cursor = Math.max(cursor, ed);
  });
  if (cursor < stream.length) segments.push({ text: stream.slice(cursor), style: defaultStyle });
  return segments
    .map(segment => {
      const html = textToHtml(segment.text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/\r\n$/, ""));
      if (!html) return "";
      const css = richTextRunCss(segment.style);
      return css ? `<span style="${css}">${html}</span>` : html;
    })
    .join("");
};

/**
 * 单元格展示 HTML：富文本保留片段样式，其余按纯文本渲染
 * @param cell 单元格原始数据
 * @param text 单元格展示文本（可能已被绑定/公式替换）
 * @returns 展示 HTML
 */
const cellHtml = (cell: any, text: string): string => {
  if (cell && typeof cell === "object" && cell.p) {
    // 文本未被绑定/公式替换时才使用富文本片段样式
    if (richPlainText(cell.p) === text) {
      const html = richTextToHtml(cell.p);
      if (html) return html;
    }
  }
  return textToHtml(text);
};

/** 渲染行 → <tr> */
const renderTr = (row: RenderRow) => {
  const tds = row.cells
    .filter(cell => !cell.skip)
    .map(cell => {
      const style = Object.entries(cell.style)
        .map(([k, v]) => `${k}:${v}`)
        .join(";");
      const span =
        `${cell.rowspan > 1 ? ` rowspan="${cell.rowspan}"` : ""}` +
        `${cell.colspan > 1 ? ` colspan="${cell.colspan}"` : ""}`;
      // 内容包装层：文字旋转/竖排样式；溢出格再补固定宽度与裁切，实现「延伸到相邻空格后被截断」
      const contentCss: Record<string, string> = { ...(cell.contentStyle ?? {}) };
      if (cell.contentWidth != null) {
        contentCss.display = contentCss.display ?? "inline-block";
        contentCss.width = `${cell.contentWidth}px`;
        contentCss["max-width"] = `${cell.contentWidth}px`;
        contentCss.overflow = "hidden";
        contentCss["white-space"] = "nowrap";
      }
      let content = cell.html;
      if (cell.imageUrls?.length) {
        // 业务字段图片：按单元格宽度等比撑开，行高随之增长（测量阶段会读到真实行高）
        content = cell.imageUrls
          .map(url => `<img class="cell-image" alt="" src="${escapeHtml(url)}" />`)
          .join("");
      } else if (Object.keys(contentCss).length) {
        const contentStyle = Object.entries(contentCss)
          .map(([k, v]) => `${k}:${v}`)
          .join(";");
        content = `<span style="${contentStyle}">${content}</span>`;
      }
      return `<td${span} style="${style}">${content}</td>`;
    })
    .join("");
  return `<tr${row.height ? ` style="height:${row.height}px"` : ""}>${tds}</tr>`;
};

/** 页眉页脚配置（缺省关闭） */
const headerCfg = computed<PrintHeaderFooter>(() => doc.value?.header ?? { enabled: false });
const footerCfg = computed<PrintHeaderFooter>(() => doc.value?.footer ?? { enabled: false });

/** 页眉页脚变量替换：{page} 当前页、{pages} 总页数、{date} 日期、{time} 时间、{fieldKey} 主表字段（批量时取第一条数据） */
const resolveTemplateText = (text: string, page: number, total: number) => {
  if (!text) return "";
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${date} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return text.replace(/\{([^}]+)\}/g, (_match, key) => {
    const name = String(key).trim();
    if (name === "page") return String(page);
    if (name === "pages") return String(total);
    if (name === "date") return date;
    if (name === "time") return time;
    const value = reportList.value[0]?.data?.[name];
    return value === null || value === undefined ? "" : formatValue(value);
  });
};

/** 表格 HTML（分页模式下每页独立成表，表头随之重复） */
const renderTable = (headRows: RenderRow[], bodyRows: RenderRow[], columnWidths: number[]) => {
  const colgroup = `<colgroup>${columnWidths.map(w => `<col style="width:${w}px" />`).join("")}</colgroup>`;
  const thead = headRows.length ? `<thead>${headRows.map(renderTr).join("")}</thead>` : "";
  const tbody = `<tbody>${bodyRows.map(renderTr).join("")}</tbody>`;
  return `<table class="print-table">${colgroup}${thead}${tbody}</table>`;
};

/** 表体基础样式（测量文档与分页文档共用，保证行高一致） */
const TABLE_CSS = `
  .print-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .print-table td { overflow: hidden; color: #000; font-family: Arial, sans-serif; font-size: 11pt; vertical-align: bottom; padding: 0 2px 2px 2px; }
  .print-table tr { break-inside: avoid; page-break-inside: avoid; }
  .print-table thead { display: table-header-group; }
  .print-table .cell-image { display: block; max-width: 100%; height: auto; margin: 0 auto; }
  .print-table .cell-image + .cell-image { margin-top: 2px; }
`;

/** 页眉/页脚单页 HTML */
const renderHeaderFooter = (cfg: PrintHeaderFooter, kind: "header" | "footer", page: number, total: number) => {
  if (!cfg?.enabled) return "";
  const cell = (position: "left" | "center" | "right") =>
    `<div class="hf-${position}">${escapeHtml(resolveTemplateText(cfg[position] ?? "", page, total))}</div>`;
  const border = cfg.border ? " hf-border" : "";
  return `<div class="page-${kind}${border}" style="height:${cfg.height ?? 8}mm">${cell("left")}${cell("center")}${cell("right")}</div>`;
};

/**
 * 整页等比缩放参数
 * <p>设计器列宽是 Univer px，纸张正文宽度是 mm 换算的 CSS px。两者不一致时整页按同一比例缩放：
 * 表格、文字、行高、图片一起缩到纸宽（只缩不放），预览与设计器的相对位置和比例完全一致——
 * 即 Excel/帆软「缩放到一页宽」口径。设计宽度不超过纸宽时保持 100%，不做放大。</p>
 * @param columnWidths 设计列宽（px）
 * @returns 设计宽度与缩放比例
 */
const resolvePageScale = (columnWidths: number[]) => {
  const designWidth = columnWidths.reduce((sum, width) => sum + width, 0) || 1;
  const available = Math.max(
    1,
    (paper.value.width - margins.value.left - margins.value.right) * MM_TO_PX
  );
  return { designWidth, scale: Math.min(1, available / designWidth) };
};

/**
 * 单页浮层图片 HTML
 * <p>坐标全部取设计器口径（Univer px）：列宽累计 + 格内横向偏移、行高累计（测量得到的实际行高）
 * + 格内纵向偏移、图片原始宽高。图片与表格同处 `.page-scale` 缩放层内，由外层统一同比缩放，
 * 因此位置与大小与设计器保持一致；越出纸面的部分由 .page-body 的 overflow 裁掉。</p>
 * @param page 分页结果
 * @returns 绝对定位的 img 串
 */
const renderPageImages = (page: PagedSheet) => {
  if (!page.images.length) return "";
  const headTops: number[] = [];
  let headTop = 0;
  page.headHeights.forEach(height => {
    headTops.push(headTop);
    headTop += height;
  });
  const bodyTops: number[] = [];
  let bodyTop = headTop;
  page.rowHeights.forEach(height => {
    bodyTops.push(bodyTop);
    bodyTop += height;
  });
  return page.images
    .map(image => {
      const headIndex = page.headRows.findIndex(row => row.originRow === image.anchor.row);
      // 合成组头行与小计行沿用模板行号，图片只定位到真实明细行
      const bodyIndex =
        headIndex >= 0
          ? -1
          : page.rows.findIndex(row => !row.groupHeader && !row.subtotal && row.originRow === image.anchor.row);
      if (headIndex < 0 && bodyIndex < 0) return "";
      const top =
        (headIndex >= 0 ? headTops[headIndex] : bodyTops[bodyIndex]) + image.anchor.rowOffset;
      const left =
        page.columnWidths.slice(0, image.anchor.column).reduce((sum, width) => sum + width, 0) +
        image.anchor.columnOffset;
      // Univer 的 transform.angle 用弧度，CSS 用角度
      const rotate = Math.abs(image.angle) > 1e-6 ? `transform:rotate(${((image.angle * 180) / Math.PI).toFixed(2)}deg);` : "";
      return `<img class="page-image" alt="" src="${escapeHtml(image.source)}" style="left:${left.toFixed(2)}px;top:${top.toFixed(2)}px;width:${image.width.toFixed(2)}px;height:${image.height.toFixed(2)}px;${rotate}" />`;
    })
    .join("");
};

/** 测量文档：每个工作表按设计列宽（不压缩）铺开，读取与设计器一致的真实行高 */
const buildMeasureHtml = () => {
  const style = `
    @page { size: ${paper.value.width}mm ${paper.value.height}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; }
    ${TABLE_CSS}
  `;
  const body = pageGroups.value
    .map((pages, reportIndex) =>
      pages
        .map((page, sheetIndex) => {
          const { designWidth } = resolvePageScale(page.columnWidths);
          return `<div class="measure" data-key="${reportIndex}-${sheetIndex}" style="width:${designWidth}px">${renderTable(
            page.headRows,
            page.bodyRows,
            page.columnWidths
          )}</div>`;
        })
        .join("")
    )
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>${style}</style></head><body>${body}</body></html>`;
};

/** 按真实行高切页：合并单元格视为不可拆分块，页眉页脚与页码逐页输出（批量数据逐条顺序拼接） */
const buildPagedHtml = () => {
  const measuredDoc = previewFrame.value?.contentDocument;
  const headerHeight = headerCfg.value.enabled ? headerCfg.value.height ?? 8 : 0;
  const footerHeight = footerCfg.value.enabled ? footerCfg.value.height ?? 8 : 0;
  const availablePx = Math.max(
    40,
    (paper.value.height - margins.value.top - margins.value.bottom - headerHeight - footerHeight) * MM_TO_PX
  );
  const paged: PagedSheet[] = [];

  pageGroups.value.forEach((pages, reportIndex) => {
    // 明细行复制时同一张模板行会出现多次：图片只画在首次出现的位置（与 Excel 插入行不复制图片一致）
    const emittedBodyImages = new Set<string>();
    pages.forEach((page, sheetIndex) => {
      const measure = measuredDoc?.querySelector(`.measure[data-key="${reportIndex}-${sheetIndex}"]`);
      const headNodes = measure ? Array.from(measure.querySelectorAll("thead tr")) : [];
      const headHeights = page.headRows.map((row, index) => {
        const measured = headNodes[index]?.getBoundingClientRect().height ?? 0;
        return measured > 0 ? measured : row.height ?? DEFAULT_ROW_HEIGHT;
      });
      const headHeight = measure?.querySelector("thead")?.getBoundingClientRect().height ??
        headHeights.reduce((sum, value) => sum + value, 0);
      const trNodes = measure ? Array.from(measure.querySelectorAll("tbody tr")) : [];
      const heights = page.bodyRows.map((row, index) => {
        const measured = trNodes[index]?.getBoundingClientRect().height ?? 0;
        return measured > 0 ? measured : row.height ?? DEFAULT_ROW_HEIGHT;
      });

      // 合并单元格按块分组：rowspan 覆盖的行必须与起始行同页；
      // 分组场景下「组头 + 组内首行」「组内末行 + 小计行」也不可拆开
      const blocks: { rows: RenderRow[]; heights: number[]; height: number }[] = [];
      let index = 0;
      while (index < page.bodyRows.length) {
        let end = index;
        for (let cursor = index; cursor <= end && cursor < page.bodyRows.length; cursor++) {
          const row = page.bodyRows[cursor];
          const span = Math.max(1, ...row.cells.filter(cell => !cell.skip).map(cell => cell.rowspan));
          end = Math.max(end, cursor + span - 1);
          const nextRow = page.bodyRows[end + 1];
          if (!nextRow) continue;
          // 组头与其组内第一行同页；小计行与组内最后一行同页
          if (row.groupHeader && nextRow.groupKey === row.groupKey) end += 1;
          else if (nextRow.subtotal && nextRow.groupKey === row.groupKey) end += 1;
        }
        end = Math.min(end, page.bodyRows.length - 1);
        const blockHeights = heights.slice(index, end + 1);
        blocks.push({
          rows: page.bodyRows.slice(index, end + 1),
          heights: blockHeights,
          height: blockHeights.reduce((sum, value) => sum + value, 0)
        });
        index = end + 1;
      }

      /** 页内父格列合并：同页连续同组行只在首行显示分组值，其余行该列留空并合并 */
      const applyGroupMerges = (pageRows: RenderRow[]) => {
        let cursor = 0;
        while (cursor < pageRows.length) {
          const row = pageRows[cursor];
          if (row.groupKey === undefined || row.groupColumn === undefined || row.groupHeader || row.subtotal) {
            cursor += 1;
            continue;
          }
          // header 模式不做页内合并：分组值只出现在组头行
          if (row.groupDisplay !== "merge") {
            cursor += 1;
            continue;
          }
          let end = cursor + 1;
          while (
            end < pageRows.length &&
            pageRows[end].groupKey === row.groupKey &&
            pageRows[end].groupColumn === row.groupColumn &&
            !pageRows[end].groupHeader &&
            !pageRows[end].subtotal
          ) {
            end += 1;
          }
          const firstCell = row.cells[row.groupColumn];
          // 模板行本身已有纵向合并时不再叠加 rowspan，避免双重合并
          if (end - cursor > 1 && firstCell && !firstCell.skip && firstCell.rowspan <= 1) {
            firstCell.rowspan = end - cursor;
            for (let rest = cursor + 1; rest < end; rest++) {
              const cell = pageRows[rest].cells[row.groupColumn];
              if (!cell) continue;
              cell.text = "";
              cell.html = "";
              cell.imageUrls = undefined;
              cell.contentWidth = undefined;
              cell.skip = true;
            }
          }
          cursor = end;
        }
      };

      // 组头行索引（header 模式跨页时重发）
      const groupHeaders = new Map<string, { row: RenderRow; height: number }>();
      page.bodyRows.forEach((row, rowIndex) => {
        if (row.groupHeader && row.groupKey !== undefined) {
          groupHeaders.set(row.groupKey, {
            row,
            height: heights[rowIndex] ?? row.height ?? DEFAULT_ROW_HEIGHT
          });
        }
      });

      // 正文容量换算到设计坐标系：整页缩放后视觉高度 = 设计高度 × scale，
      // 可用高度要除以 scale 才能与设计行高相加比较；不再预留像素余量（同纸面提示框口径）
      const { scale: pageScaleValue } = resolvePageScale(page.columnWidths);
      const capacity = Math.max(30, availablePx / pageScaleValue - headHeight + 0.5);
      let current: RenderRow[] = [];
      let currentHeights: number[] = [];
      let used = 0;
      /** 当前页已出现过的分组（跨页时用于判断是否需要重发组头） */
      let seenGroups = new Set<string>();
      const sheetImages = drawings.value[reportIndex]?.[page.sheetId] ?? [];
      /** 结束当前页：合并父格列、汇总本页行高与需要绘制的图片 */
      const flush = () => {
        applyGroupMerges(current);
        const images = sheetImages.filter(image => {
          const inHead = page.headRows.some(row => row.originRow === image.anchor.row);
          if (inHead) return true;
          // 合成组头行与小计行沿用模板行号，不参与图片定位
          if (!current.some(row => !row.groupHeader && !row.subtotal && row.originRow === image.anchor.row)) return false;
          const key = `${reportIndex}:${page.sheetId}:${image.id}`;
          if (emittedBodyImages.has(key)) return false;
          emittedBodyImages.add(key);
          return true;
        });
        paged.push({
          sheetId: page.sheetId,
          columnWidths: page.columnWidths,
          headRows: page.headRows,
          rows: current,
          headHeights,
          rowHeights: currentHeights,
          images
        });
      };
      blocks.forEach(block => {
        if (current.length && used + block.height > capacity) {
          flush();
          current = [];
          currentHeights = [];
          used = 0;
          seenGroups = new Set<string>();
        }
        const first = block.rows[0];
        const groupKey = first?.groupKey;
        // header 模式跨页：新页若从组中间开始，补发该组组头，保证下一页仍能看出属于哪一组
        if (
          groupKey !== undefined &&
          !first.groupHeader &&
          !first.subtotal &&
          !seenGroups.has(groupKey) &&
          groupHeaders.has(groupKey)
        ) {
          const header = groupHeaders.get(groupKey)!;
          current.push(header.row);
          currentHeights.push(header.height);
          used += header.height;
        }
        if (groupKey !== undefined) seenGroups.add(groupKey);
        current.push(...block.rows);
        currentHeights.push(...block.heights);
        used += block.height;
      });
      flush();
    });
  });

  const total = paged.length;
  pageCount.value = total;
  const style = `
    @page { size: ${paper.value.width}mm ${paper.value.height}mm; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet {
      display: flex;
      flex-direction: column;
      width: ${paper.value.width}mm;
      height: ${paper.value.height}mm;
      padding: ${margins.value.top}mm ${margins.value.right}mm ${margins.value.bottom}mm ${margins.value.left}mm;
      overflow: hidden;
      break-after: page;
      page-break-after: always;
    }
    .sheet:last-child { break-after: auto; page-break-after: auto; }
    .page-header, .page-footer { display: flex; flex: none; align-items: center; font-size: 11px; color: #555; }
    .page-header.hf-border { border-bottom: 1px solid #bfbfbf; }
    .page-footer.hf-border { border-top: 1px solid #bfbfbf; }
    .hf-left { flex: 1; text-align: left; }
    .hf-center { flex: 1; text-align: center; }
    .hf-right { flex: 1; text-align: right; }
    .page-body { position: relative; flex: 1; min-height: 0; overflow: hidden; }
    /* 整页缩放层：宽度为设计列宽，变换把表格与图片一起同比缩到纸宽 */
    .page-scale { position: absolute; top: 0; left: 0; transform-origin: top left; }
    .page-image { position: absolute; z-index: 2; object-fit: fill; }
    ${TABLE_CSS}
    @media screen {
      html { background: #f0f2f5; }
      body { padding: 16px 0; }
      .sheet { margin: 0 auto 16px; background: #fff; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12); }
    }
  `;
  const body = paged
    .map((page, index) => {
      const header = renderHeaderFooter(headerCfg.value, "header", index + 1, total);
      const footer = renderHeaderFooter(footerCfg.value, "footer", index + 1, total);
      const table = renderTable(page.headRows, page.rows, page.columnWidths);
      const { designWidth, scale } = resolvePageScale(page.columnWidths);
      return `<div class="sheet">${header}<div class="page-body"><div class="page-scale" style="width:${designWidth}px;transform:scale(${scale.toFixed(6)})">${table}${renderPageImages(page)}</div></div>${footer}</div>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>打印预览</title><style>${style}</style></head><body>${body}</body></html>`;
};

/**
 * 不分页兜底文档的图片层
 * <p>该路径没有实测行高，按设计行高近似定位；坐标与表格同为设计 px，随 `.page-scale` 层一起缩放。</p>
 * @param page 渲染页
 * @param reportIndex 报告序号（批量打印时每份模板取各自的图片）
 * @returns 图片层 HTML；无图片时为空串
 */
const buildPlainImageLayer = (page: RenderPage, reportIndex: number) => {
  const images = drawings.value[reportIndex]?.[page.sheetId] ?? [];
  if (!images.length) return "";
  return `<div class="page-image-layer">${renderPageImages({
    sheetId: page.sheetId,
    columnWidths: page.columnWidths,
    headRows: page.headRows,
    rows: page.bodyRows,
    headHeights: page.headRows.map(row => row.height ?? DEFAULT_ROW_HEIGHT),
    rowHeights: page.bodyRows.map(row => row.height ?? DEFAULT_ROW_HEIGHT),
    images
  })}</div>`;
};

/**
 * 不分页文档（仅作为分页测量失败时的打印兜底）：
 * - 打印：@page 提供每页边距与纸张尺寸，浏览器自然分页，tr 不跨页劈开，thead 每页重复
 * - 屏幕：@media screen 下用白纸卡片 + 相同内边距模拟页面，内容宽度与打印一致
 */
const buildPlainHtml = () => {
  const m = margins.value;
  const pageSize = `${paper.value.width}mm ${paper.value.height}mm`;
  const style = `
    @page { size: ${pageSize}; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet { position: relative; break-after: page; page-break-after: always; }
    .sheet:last-child { break-after: auto; page-break-after: auto; }
    .page-scale { position: relative; }
    .page-image-layer { position: absolute; top: 0; left: 0; z-index: 2; }
    .page-image { position: absolute; object-fit: fill; }
    ${TABLE_CSS}
    @media screen {
      html { background: #f0f2f5; }
      body { padding: 16px 0; }
      .sheet {
        width: ${paper.value.width}mm;
        min-height: ${paper.value.height}mm;
        margin: 0 auto 16px;
        padding: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
        background: #fff;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
      }
    }
  `;
  const body = pageGroups.value
    .map((pages, reportIndex) =>
      pages
        .map(page => {
          const table = renderTable(page.headRows, page.bodyRows, page.columnWidths);
          const { designWidth, scale } = resolvePageScale(page.columnWidths);
          // 兜底路径用 zoom 而不是 transform：zoom 参与布局与打印分页计算，
          // transform 不改变布局高度，会让浏览器按未缩放高度分页、页尾多出空白
          return `<div class="sheet"><div class="page-scale" style="width:${designWidth}px;zoom:${scale.toFixed(6)}">${table}${buildPlainImageLayer(page, reportIndex)}</div></div>`;
        })
        .join("")
    )
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>打印预览</title><style>${style}</style></head><body>${body}</body></html>`;
};

/** 是否处于"先测量再分页"的第一阶段 */
let measuring = false;
let measureRetry = 0;

/**
 * 读取分页文档的页面几何：记录页数、每页顶部偏移与文档高度
 * <p>iframe 高度会被设为文档高度（内部不再滚动），页面偏移按未缩放坐标记录，
 * 翻页与缩放换算都以该基准为准。</p>
 */
const measurePreview = () => {
  const frame = previewFrame.value;
  const frameDoc = frame?.contentDocument;
  if (!frame || !frameDoc) return;
  const sheets = Array.from(frameDoc.querySelectorAll<HTMLElement>(".sheet"));
  pageCount.value = sheets.length;
  pageTops.value = sheets.map(sheet => sheet.offsetTop);
  contentHeight.value =
    Math.max(frameDoc.documentElement.scrollHeight, frameDoc.body?.scrollHeight ?? 0, 1) + 2;
  currentPage.value = 1;
  scrollContainer.value?.scrollTo({ top: 0 });
  // 高度变化会消除 iframe 内部滚动条，尺寸可能再变一次，下一帧复测
  requestAnimationFrame(() => {
    const retryDoc = previewFrame.value?.contentDocument;
    if (!retryDoc) return;
    const height = Math.max(retryDoc.documentElement.scrollHeight, retryDoc.body?.scrollHeight ?? 0, 1) + 2;
    if (Math.abs(height - contentHeight.value) > 1) contentHeight.value = height;
  });
};

/**
 * 等待文档里的图片加载完成
 * <p>iframe 的 load 事件只代表 HTML 解析完成，业务字段图片与设计器插入的图片可能仍在下载；
 * 此时测量行高会偏小、直接打印会出现空白格，故等到全部 settle 或超时再继续。</p>
 * @param doc 预览 iframe 文档
 * @param timeout 最长等待毫秒数（超时后按已加载部分继续，不阻塞预览）
 * @returns 等待完成的 Promise（不会 reject）
 */
const waitDocumentImages = (doc: Document | null | undefined, timeout = 3000): Promise<void> => {
  const pending = Array.from(doc?.images ?? []).filter(image => !image.complete);
  if (!pending.length) return Promise.resolve();
  return new Promise(resolve => {
    let remaining = pending.length;
    let timer = 0;
    const finish = () => {
      window.clearTimeout(timer);
      resolve();
    };
    timer = window.setTimeout(finish, timeout);
    pending.forEach(image => {
      const done = () => {
        image.removeEventListener("load", done);
        image.removeEventListener("error", done);
        remaining -= 1;
        if (remaining <= 0) finish();
      };
      image.addEventListener("load", done);
      image.addEventListener("error", done);
    });
  });
};

const onFrameLoad = async () => {
  const frame = previewFrame.value;
  if (!frame) return;
  if (!measuring) {
    await waitDocumentImages(frame.contentDocument);
    // 等待期间文档可能已被下一次渲染替换
    if (previewFrame.value !== frame) return;
    measurePreview();
    ready.value = true;
    return;
  }
  // 忽略 about:blank 的空白 load：文档尚未就绪时短延时重试
  if (!frame.contentDocument?.querySelector(".measure")) {
    if (measureRetry++ < 20) {
      window.setTimeout(onFrameLoad, 50);
      return;
    }
    // 重试耗尽说明模板没有可测量的工作表（或加载异常）：直接进入分页阶段，避免预览一直 loading
  }
  // 图片未解码完时行高不可信：先等图片 settle 再量（业务字段图片会撑高所在行）
  await waitDocumentImages(frame.contentDocument);
  if (previewFrame.value !== frame) return;
  measureRetry = 0;
  measuring = false;
  try {
    currentHtml.value = buildPagedHtml();
  } catch (error) {
    console.warn("[print-renderer] 分页测量失败，退回整页渲染", error);
    currentHtml.value = buildPlainHtml();
  }
  frame.srcdoc = currentHtml.value;
};

/** 重新渲染预览（report 变化或纸张配置变化时）：预览统一走"测量 → 分页"两阶段 */
const renderPreview = () => {
  const frame = previewFrame.value;
  if (!frame) return;
  ready.value = false;
  pageCount.value = 0;
  pageTops.value = [];
  // 测量阶段先给一页高度，避免 iframe 高度为 0 时内部滚动条干扰首次尺寸测量
  contentHeight.value = Math.round(paper.value.height * MM_TO_PX);
  measuring = true;
  measureRetry = 0;
  frame.srcdoc = buildMeasureHtml();
};

watch([() => props.report, () => props.reports], renderPreview, { deep: false });

/** 首次挂载时 iframe 尚未就绪，挂载后补渲染（打开预览时 report 已存在，watch 不会触发） */
onMounted(renderPreview);

/** 等待预览文档（含分页二阶段）就绪 */
const waitReady = () =>
  new Promise<void>(resolve => {
    if (ready.value) {
      resolve();
      return;
    }
    const stop = watch(ready, value => {
      if (!value) return;
      stop();
      resolve();
    });
    window.setTimeout(() => {
      stop();
      resolve();
    }, 8000);
  });

/** 缩放范围收敛（50%~200%，按 1% 取整） */
const applyZoom = (next: number) => {
  const page = currentPage.value;
  const clamped = Math.min(ZOOM_MAX / 100, Math.max(ZOOM_MIN / 100, Math.round(next * 100) / 100));
  if (clamped === zoom.value) return;
  zoom.value = clamped;
  // 缩放后页面位置改变：保持当前页对齐
  nextTick(() => gotoPage(page, false));
};

const stepZoom = (delta: number) => applyZoom((zoomPercent.value + delta) / 100);

const resetZoom = () => applyZoom(1);

/** 适应宽度：按滚动容器宽度计算缩放比例（结果收敛到 50%~200%） */
const fitWidth = () => {
  const container = scrollContainer.value;
  if (!container || !frameWidth.value) return;
  const available = container.clientWidth - 24;
  if (available <= 0) return;
  applyZoom(available / frameWidth.value);
};

/**
 * 滚动到指定页顶部（滚动目标按缩放系数换算）
 * @param page 目标页码（1 起，自动收敛到有效范围）
 * @param smooth 是否平滑滚动（缩放时同步对齐用 false）
 */
const gotoPage = (page: number, smooth = true) => {
  const target = Math.min(Math.max(1, page), totalPages.value);
  currentPage.value = target;
  const container = scrollContainer.value;
  const offset = pageTops.value[target - 1];
  if (!container || offset === undefined) return;
  container.scrollTo({ top: Math.max(0, SCROLL_PADDING + offset * zoom.value - 1), behavior: smooth ? "smooth" : "auto" });
};

/** 滚动驱动页码高亮：取最后一个顶部已越过视口上沿的页 */
const onScroll = () => {
  const container = scrollContainer.value;
  if (!container || !pageTops.value.length) return;
  const top = container.scrollTop;
  let page = 1;
  pageTops.value.forEach((offset, index) => {
    if (top >= SCROLL_PADDING + offset * zoom.value - 4) page = index + 1;
  });
  currentPage.value = page;
};

/** 触发浏览器打印（直接打印预览 iframe：同一份文档，所见即所印） */
const print = async () => {
  const frame = previewFrame.value;
  if (!frame) return;
  await waitReady();
  // 图片未加载完就打印会出现空白格：先等图片 settle（最长 3 秒）
  await waitDocumentImages(frame.contentDocument);
  const win = frame.contentWindow;
  if (!win) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      win.focus();
      win.print();
    });
  });
};

/**
 * 导出 PDF
 *
 * 浏览器不提供把页面静默落成 PDF 文件的 API，服务端也不装浏览器内核，
 * 因此保真的唯一出口是系统打印对话框里的「另存为 PDF」：打印的正是当前预览这份文档，
 * 排版、字体、分页与预览完全一致。
 */
const exportPdf = async () => {
  ElMessage.info("在打印对话框中选择“另存为 PDF”即可导出，效果与预览一致");
  await print();
};

onBeforeUnmount(() => {
  previewFrame.value = undefined;
});

/** 对外仅暴露 print，保持既有调用方不变 */
defineExpose({ print });
</script>

<style lang="scss" scoped>
.print-renderer {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 320px;
}

.preview-toolbar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color-lighter);

  .toolbar-spacer {
    flex: 1;
  }

  .zoom-value {
    min-width: 52px;
    font-variant-numeric: tabular-nums;
  }

  .page-indicator {
    min-width: 92px;
    font-size: 12px;
    text-align: center;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
  }
}

.preview-scroll {
  flex: 1;
  min-height: 320px;
  padding: 12px;
  overflow: auto;
  background: #f0f2f5;
}

/* 缩放层不参与布局，由 sizer 显式撑开缩放后的滚动区域 */
.zoom-sizer {
  position: relative;
  margin: 0 auto;
}

.zoom-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  transform: scale(var(--zoom, 1));
  transform-origin: top left;
}

.preview-frame {
  display: block;
  border: 0;
  background: #f0f2f5;
}
</style>
