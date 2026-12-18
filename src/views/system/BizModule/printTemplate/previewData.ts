/**
 * 打印模板设计期预览的模拟数据
 * <p>按字段树的数据类型生成可辨识的示例值，供设计器「预览」直接渲染模板，不依赖真实业务数据；
 * 子表节点固定生成 3 行且行间取值有区分，便于核对明细扩展（纵向/横向）的复制与分页效果。</p>
 */

import type { DataModel } from "@/components/WorkflowEditor/types";
import { dictItems } from "@/components/ConditionGroupEditor/dictOptions";

/** 字典字段取不到字典项时的占位文本 */
const CODE_FALLBACK = "选项一";

/** 主表整数示例值（按同类型字段出现顺序轮换，让多个整数字段取值有区分） */
const INTEGER_SAMPLES = [12, 23, 34];

/** 主表小数示例值（按同类型字段出现顺序轮换） */
const DECIMAL_SAMPLES = [1288.5, 96, 240];

/** 明细固定生成的数据行数 */
const DETAIL_ROW_COUNT = 3;

/** 配置了父格分组时生成的组数 */
const GROUP_COUNT = 3;

/** 配置了父格分组时每组的明细行数 */
const GROUP_ROW_COUNT = 2;

/** 分组示例取值（组内同值、组间不同，保证预览能看出合并或组头效果） */
const GROUP_SAMPLES = ["分组一", "分组二", "分组三"];

/**
 * 分组字段的示例取值
 * <p>不按字段类型生成：分组列的首要目的是让预览能分辨「同组连续、跨组断开」，
 * 若沿用字典/单据号等类型示例，三组可能取到同一值而看不出分组。</p>
 * @param groupIndex 组序号（0 起）
 * @returns 示例取值
 */
function groupSample(groupIndex: number): string {
  return GROUP_SAMPLES[groupIndex % GROUP_SAMPLES.length];
}

/** 模拟数据生成上下文 */
interface MockContext {
  /** 各类型字段已生成的序号（用于同类字段取值轮换） */
  counter: Record<string, number>;
  /** 主表字段元数据（按 fieldKey 索引，用于字典字段取标签） */
  fieldMap: Map<string, BizDataModelField>;
}

/**
 * 创建生成上下文
 * @param fields 字段元数据（可空，缺失时字典字段使用占位文本）
 * @returns 生成上下文
 */
function createContext(fields?: BizDataModelField[]): MockContext {
  const fieldMap = new Map<string, BizDataModelField>();
  (fields ?? []).forEach(field => fieldMap.set(field.fieldKey, field));
  return { counter: {}, fieldMap };
}

/**
 * 取同类型字段的下一个序号
 * @param context 生成上下文
 * @param type 字段类型
 * @returns 序号（0 起，按类型独立计数）
 */
function nextIndex(context: MockContext, type: string): number {
  const index = context.counter[type] ?? 0;
  context.counter[type] = index + 1;
  return index;
}

/**
 * 取字典字段的示例标签
 * <p>字段元数据带 dictId 且字典项已加载时取字典项名称（多行按序轮换），
 * 否则统一使用「选项一」占位，不发起网络请求。</p>
 * @param context 生成上下文
 * @param field 字段节点
 * @param rowIndex 明细行序号（主表为 0）
 * @returns 示例标签
 */
function codeSample(context: MockContext, field: DataModel, rowIndex: number): string {
  const dictId = context.fieldMap.get(field.fieldKey)?.dictId;
  if (dictId) {
    const items = dictItems(dictId).filter(item => item.enable !== false);
    if (items.length) return items[rowIndex % items.length].name;
  }
  return CODE_FALLBACK;
}

/**
 * 按字段类型生成示例值
 * @param context 生成上下文
 * @param field 字段节点
 * @param rowIndex 明细行序号（主表传 0）
 * @param inDetail 是否位于明细行（为 true 时值带行号区分）
 * @returns 示例值
 */
function sampleValue(context: MockContext, field: DataModel, rowIndex: number, inDetail: boolean): any {
  const suffix = inDetail ? String(rowIndex + 1) : "";
  switch (field.type) {
    case "TEXT":
    case "LONG_TEXT":
      return `示例文本${suffix}`;
    case "CODE":
      return codeSample(context, field, rowIndex);
    case "BILL_NO":
      return inDetail ? `PZ2026000${rowIndex + 1}` : "PZ20260001";
    case "INTEGER":
      return inDetail ? rowIndex + 1 : INTEGER_SAMPLES[nextIndex(context, field.type) % INTEGER_SAMPLES.length];
    case "DECIMAL":
      return inDetail ? (rowIndex + 1) * 100.5 : DECIMAL_SAMPLES[nextIndex(context, field.type) % DECIMAL_SAMPLES.length];
    case "DATE":
      return inDetail ? `2026-10-0${rowIndex + 1}` : "2026-10-01";
    case "TIME":
      return inDetail ? `0${9 + rowIndex}:30:00` : "09:30:00";
    case "DATETIME":
      return inDetail ? `2026-10-0${rowIndex + 1} 09:30:00` : "2026-10-01 09:30:00";
    case "BOOLEAN":
      return inDetail ? rowIndex % 2 === 1 : nextIndex(context, field.type) % 2 === 1;
    case "ID":
      return inDetail ? `10000000000000000${rowIndex + 1}` : "100000000000000001";
    case "OBJECT":
      return inDetail ? `关联示例${rowIndex + 1}` : "关联示例";
    case "ARRAY_MAX":
    case "ARRAY_1000":
      return inDetail
        ? [String.fromCharCode(65 + rowIndex * 2), String.fromCharCode(66 + rowIndex * 2)]
        : ["A", "B"];
    default:
      return `示例文本${suffix}`;
  }
}

/**
 * 生成子表明细行
 * <p>行键为子表字段 key；名称/数量等按行号递增，金额与数组按行序取不同值。
 * 配置了父格分组字段时改按「3 组 × 2 行」生成，分组列组内同值、组间不同。</p>
 * @param node 子表节点（subTable=true）
 * @param context 生成上下文
 * @param groupBy 父格分组字段 key（可空）
 * @returns 明细行数组（无分组时固定 3 行）
 */
function buildDetailRows(node: DataModel, context: MockContext, groupBy?: string): Record<string, any>[] {
  const children = (node.children ?? []) as DataModel[];
  if (groupBy && children.some(child => child.fieldKey === groupBy)) {
    const rows: Record<string, any>[] = [];
    for (let groupIndex = 0; groupIndex < GROUP_COUNT; groupIndex++) {
      for (let indexInGroup = 0; indexInGroup < GROUP_ROW_COUNT; indexInGroup++) {
        const rowIndex = groupIndex * GROUP_ROW_COUNT + indexInGroup;
        const row: Record<string, any> = {};
        children.forEach(child => {
          row[child.fieldKey] =
            child.fieldKey === groupBy ? groupSample(groupIndex) : sampleValue(context, child, rowIndex, true);
        });
        rows.push(row);
      }
    }
    return rows;
  }
  return Array.from({ length: DETAIL_ROW_COUNT }, (_item, rowIndex) => {
    const row: Record<string, any> = {};
    children.forEach(child => {
      row[child.fieldKey] = sampleValue(context, child, rowIndex, true);
    });
    return row;
  });
}

/**
 * 模板中已配置的明细区（预览兜底用）
 * <p>字段树里可能取不到与扩展区 subCode 对应的子表节点（节点嵌套、编码不一致、旧模板），
 * 此时按扩展区已绑定的列 key 生成示例行，保证预览至少有 2 组明细可看。</p>
 */
export interface MockDetailSource {
  /** 子表编码（= 明细扩展区的 subCode，也是渲染取数键） */
  subCode: string;
  /** 该明细区已绑定的字段 key（扩展区 columns 的值） */
  columnKeys: string[];
  /** 父格分组字段 key（可空）：有值时生成 3 组 × 2 行，便于预览核对分组效果 */
  groupBy?: string;
}

/**
 * 深度查找子表节点
 * @param nodes 字段树节点
 * @param subCode 子表编码
 * @returns 匹配的子表节点（未找到返回 undefined）
 */
function findDetailNode(nodes: DataModel[], subCode: string): DataModel | undefined {
  for (const node of nodes ?? []) {
    if (!node) continue;
    if (node.subTable && node.fieldKey === subCode) return node;
    const hit = node.children?.length ? findDetailNode(node.children, subCode) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

/**
 * 生成兜底明细行（字段树缺失时按扩展区列 key 造可辨识示例值）
 * @param columnKeys 明细区已绑定的字段 key
 * @param groupBy 父格分组字段 key（可空；有值时按 3 组 × 2 行生成）
 * @returns 明细行数组（无分组时固定 3 行）
 */
function buildFallbackRows(columnKeys: string[], groupBy?: string): Record<string, any>[] {
  if (groupBy && columnKeys.includes(groupBy)) {
    const rows: Record<string, any>[] = [];
    for (let groupIndex = 0; groupIndex < GROUP_COUNT; groupIndex++) {
      for (let indexInGroup = 0; indexInGroup < GROUP_ROW_COUNT; indexInGroup++) {
        const rowIndex = groupIndex * GROUP_ROW_COUNT + indexInGroup;
        const row: Record<string, any> = {};
        columnKeys.forEach(key => {
          row[key] = key === groupBy ? groupSample(groupIndex) : `示例${rowIndex + 1}`;
        });
        rows.push(row);
      }
    }
    return rows;
  }
  return Array.from({ length: DETAIL_ROW_COUNT }, (_item, rowIndex) => {
    const row: Record<string, any> = {};
    columnKeys.forEach(key => {
      row[key] = `示例${rowIndex + 1}`;
    });
    return row;
  });
}

/**
 * 构造打印预览用的模拟业务数据
 * <p>主表字段按类型生成单个示例值；子表节点（subTable=true）以子模型编码为键生成 3 行明细，
 * 行键为子表字段 key，与渲染器的取数口径（data[subCode][i][fieldKey]）一致。</p>
 * <p>额外传入模板里已配置的明细区时，会保证每个明细区都有 3 行数据：
 * 字段树能取到则按字段类型生成，取不到则按列 key 生成示例值——
 * 否则渲染器只能输出一组空模板行，预览看不出明细扩展效果。</p>
 * @param dataModel 设计器字段树（主表字段 + 子表节点）
 * @param fields 主表字段元数据（可空，用于字典字段取标签；缺失时按 type 生成）
 * @param detailSources 模板中已配置的明细区（可空，用于兜底补齐明细数据）
 * @returns 模拟数据对象
 */
export function buildMockPrintData(
  dataModel: DataModel[],
  fields?: BizDataModelField[],
  detailSources?: MockDetailSource[]
): Record<string, any> {
  const context = createContext(fields);
  const data: Record<string, any> = {};
  (dataModel ?? []).forEach(node => {
    if (!node?.fieldKey) return;
    if (node.subTable) {
      data[node.fieldKey] = buildDetailRows(node, context);
      return;
    }
    data[node.fieldKey] = sampleValue(context, node, 0, false);
  });
  // 模板里配置了明细区就必须有可复制的数据行，否则预览只显示一组空模板行
  (detailSources ?? []).forEach(source => {
    if (!source?.subCode) return;
    const groupBy = String(source.groupBy ?? "").trim();
    // 分组预览必须按组生成：字段树里普通明细只有 3 行同质数据，看不出分组与合并效果
    if (groupBy) {
      const node = findDetailNode(dataModel ?? [], source.subCode);
      data[source.subCode] = node
        ? buildDetailRows(node, context, groupBy)
        : buildFallbackRows(source.columnKeys ?? [], groupBy);
      return;
    }
    const current = data[source.subCode];
    if (Array.isArray(current) && current.length >= DETAIL_ROW_COUNT) return;
    const node = findDetailNode(dataModel ?? [], source.subCode);
    data[source.subCode] = node ? buildDetailRows(node, context) : buildFallbackRows(source.columnKeys ?? []);
  });
  return data;
}

/** 模拟图片的配色（按明细行序轮换，便于区分每一行的图片） */
const MOCK_IMAGE_COLORS = ["#4f8cff", "#28c76f", "#ff9f43"];

/**
 * 生成一张模拟图片（内联 SVG，不发起请求）
 * <p>预览用的是模拟数据，业务字段里没有真实文件 ID；这里用一张带序号的虚线卡片代替，
 * 让用户能看出图片落在哪一格、按单元格宽度缩放后占多大、明细逐行是否各有一张。</p>
 * @param index 序号（0 起，决定配色与文案）
 * @returns data URL
 */
export function buildMockImage(index: number): string {
  const color = MOCK_IMAGE_COLORS[index % MOCK_IMAGE_COLORS.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160">` +
    `<rect width="100%" height="100%" fill="${color}" opacity="0.14"/>` +
    `<rect x="1" y="1" width="238" height="158" fill="none" stroke="${color}" stroke-dasharray="6 4"/>` +
    `<text x="120" y="88" font-size="20" fill="${color}" text-anchor="middle" font-family="Arial, sans-serif">示例图片${index + 1}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * 给业务字段图片补上模拟值
 * <p>模板里用 `[IMG:字段]` 声明了图片的格子，模拟数据里该字段原本是文本示例；
 * 预览若原样渲染会得到空图。这里按字段引用覆盖成示例图片：明细字段逐行各一张，
 * 主表字段一张。</p>
 * @param data 模拟数据（原地修改）
 * @param imageRefs 模板中出现的图片字段引用（主表字段 key 或「子表.字段」）
 * @returns 同一个数据对象
 */
export function applyMockImages(data: Record<string, any>, imageRefs: string[]): Record<string, any> {
  (imageRefs ?? []).forEach(ref => {
    const dot = ref.indexOf(".");
    if (dot > 0) {
      const rows = data[ref.slice(0, dot)];
      const key = ref.slice(dot + 1);
      if (!Array.isArray(rows)) return;
      rows.forEach((row, index) => {
        if (row && typeof row === "object") row[key] = buildMockImage(index);
      });
      return;
    }
    data[ref] = buildMockImage(0);
  });
  return data;
}
