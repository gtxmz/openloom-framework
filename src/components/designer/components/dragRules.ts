/**
 * 拖拽放置规则
 * 定义子组件与父容器的约束关系：某些子组件只能拖入特定父容器
 * 例如：标签页(tabPane)只能拖入标签面板(tabs)，折叠项(collapseItem)只能拖入折叠面板(collapse)，宫格项(gridItem)只能拖入宫格(gridNav)
 */
import { ElMessage } from "element-plus";
import { componentRegistry } from "./registry";

/**
 * 父子容器约束表
 * key   : 受限子组件 type
 * value : { parent: 允许拖入的父容器 type 列表, label: 子组件中文名, parentLabel: 父容器中文名 }
 */
const PARENT_CONSTRAINTS: Record<string, { parent: string[]; label: string; parentLabel: string }> = {
  tabPane: { parent: ["tabs"], label: "标签页", parentLabel: "标签面板" },
  collapseItem: { parent: ["collapse"], label: "折叠项", parentLabel: "折叠面板" },
  // 宫格项：默认拖入宫格；也可拖入循环容器作为循环模板（循环渲染宫格项外观）
  gridItem: { parent: ["gridNav", "loopContainer"], label: "宫格项", parentLabel: "宫格或循环容器" },
  header: { parent: ["container"], label: "顶栏容器", parentLabel: "外层容器" },
  aside: { parent: ["container"], label: "侧边栏容器", parentLabel: "外层容器" },
  main: { parent: ["container"], label: "主区域容器", parentLabel: "外层容器" },
  footer: { parent: ["container"], label: "底栏容器", parentLabel: "外层容器" }
};

/**
 * 允许拖入表单组件标签区域的组件类型（展示组件）
 */
const LABEL_ZONE_ALLOWED_TYPES = new Set(["elText", "link", "icon", "image", "alert", "tag", "avatar", "statistic"]);

/**
 * 不允许拖入动态行列区域的组件类型（仅容器/结构性组件）
 * 表单输入组件和展示组件均允许拖入
 * 同时作为「业务列表列展示组件」的候选排除清单（结构类组件不适合单元格渲染）
 */
export const COLUMN_BLOCKED_TYPES = new Set([
  "form",
  "tabs",
  "tabPane",
  "collapse",
  "collapseItem",
  "gridNav",
  "gridItem",
  "container",
  "header",
  "aside",
  "main",
  "footer",
  "grid",
  "dynamicRows",
  "cardList",
  "dialog",
  "mobileDialog",
  "floatingContainer",
  "table",
  "tableHeader",
  "card",
  "tooltip",
  "excelSheet"
]);

/**
 * 不允许拖入动态行工具栏区域的组件类型（结构性组件）
 * 表单组件、展示组件和基础容器组件均允许拖入
 */
const TOOLBAR_BLOCKED_TYPES = new Set([
  "form",
  "tabs",
  "tabPane",
  "collapse",
  "collapseItem",
  "gridNav",
  "gridItem",
  "header",
  "aside",
  "main",
  "footer",
  "dynamicRows",
  "cardList",
  "mobileDialog",
  "floatingContainer",
  "tableHeader"
]);

/**
 * 允许拖入表格头部区域的组件类型（按钮、文本、链接、图标、标签等操作/展示组件）
 */
const TABLE_HEADER_ALLOWED_TYPES = new Set(["button", "elText", "link", "icon", "tag", "alert"]);

/**
 * 模块级标志：记录本次拖拽过程中最近一次校验是否被父子容器约束阻止，
 * 以及被阻止的组件类型。松手时（end/node-drag-end）据此决定是否提示。
 *
 * 设计要点：
 * - move / allowDrop 回调只负责"阻止"（返回 false），不再直接弹窗
 * - 当校验不通过（父子约束）时记录标志；当校验通过时清除标志
 * - 松手回调检查标志：若仍为阻止态，说明最终落点不被允许，才显示提示
 */
let blockedDraggedType: string | null = null;
/** 记录被阻止的拖拽是否目标是标签区域 */
let blockedForLabelZone = false;

/** 记录被阻止的拖拽是否目标是动态行容器 */
let blockedForDynamicRows = false;

/** 记录被阻止的拖拽是否目标是卡片列表字段区域 */
let blockedForCardList = false;

/** 记录被阻止的拖拽是否目标是对话框区域 */
let blockedForDialog = false;

/** 记录被阻止的拖拽是否目标是宫格容器 */
let blockedForGridNav = false;

/** 记录被阻止的拖拽是否目标是 Excel 表格单元格 */
let blockedForExcelCell = false;

/**
 * 判断 draggedType 是否允许放入 targetContainerType 容器
 * @param draggedType 被拖拽组件的 type
 * @param targetContainerType 目标容器的 type（根画布传 null/undefined/"page"）
 * @returns 是否允许放置
 */
export function isDropAllowed(draggedType: string | undefined | null, targetContainerType: string | undefined | null): boolean {
  if (!draggedType) return true;
  // 标签区域只允许展示组件
  if (targetContainerType === "formLabel") {
    return LABEL_ZONE_ALLOWED_TYPES.has(draggedType);
  }
  // 表格头部区域只允许操作/展示组件
  if (targetContainerType === "tableHeader") {
    return TABLE_HEADER_ALLOWED_TYPES.has(draggedType);
  }
  // 动态行列区域禁止容器类组件
  if (targetContainerType === "dynamicRowsColumn") {
    return !COLUMN_BLOCKED_TYPES.has(draggedType!);
  }
  // 卡片列表字段区域禁止容器类组件（同动态行限制）
  if (targetContainerType === "cardListField") {
    return !COLUMN_BLOCKED_TYPES.has(draggedType!);
  }
  // 对话框标题/内容/按钮区域禁止容器类组件（同卡片列表限制）
  if (targetContainerType === "dialogHeader" || targetContainerType === "dialogBody" || targetContainerType === "dialogFooter") {
    return !COLUMN_BLOCKED_TYPES.has(draggedType!);
  }
  // 宫格容器：允许拖入宫格项，也允许拖入循环容器（作为动态宫格项区块，循环渲染宫格项模板）
  if (targetContainerType === "gridNav") {
    return draggedType === "gridItem" || draggedType === "loopContainer";
  }
  // Excel 表格单元格：仅允许非容器组件（结构类组件与受父容器约束的组件一律拒绝）
  if (targetContainerType === "excelCell") {
    if (COLUMN_BLOCKED_TYPES.has(draggedType) || PARENT_CONSTRAINTS[draggedType]) return false;
    const config = componentRegistry.get(draggedType);
    // 未知类型（如尚未注册的在线组件）沿用「无约束一律允许」
    if (!config) return true;
    return config.isContainer !== true;
  }
  // 动态行工具栏区域禁止结构性组件（但允许表单、展示和基础容器组件）
  if (targetContainerType === "dynamicRowsToolbar") {
    return !TOOLBAR_BLOCKED_TYPES.has(draggedType!);
  }
  const constraint = PARENT_CONSTRAINTS[draggedType];
  // 无约束的组件一律允许
  if (!constraint) return true;
  return constraint.parent.includes(targetContainerType ?? "");
}

/**
 * 提示用户该组件不允许放入当前容器
 * 仅在松手后调用一次，无需节流
 */
export function notifyDropNotAllowed(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  if (blockedForLabelZone) {
    ElMessage.warning("标签区域只能拖入展示组件（文本、链接、图标等）");
    return;
  }
  if (blockedForTableHeader) {
    ElMessage.warning("表格头部区域只能拖入按钮、文本、链接等组件");
    return;
  }
  if (blockedForDynamicRows) {
    ElMessage.warning("动态行列区域不支持拖入容器类组件");
    return;
  }
  if (blockedForCardList) {
    ElMessage.warning("卡片列表字段区域不支持拖入容器类组件");
    return;
  }
  if (blockedForDialog) {
    ElMessage.warning("对话框区域不支持拖入容器类组件");
    return;
  }
  if (blockedForGridNav) {
    ElMessage.warning("宫格中只能拖入宫格项组件");
    return;
  }
  if (blockedForExcelCell) {
    ElMessage.warning("Excel 表格单元格只能拖入非容器组件");
    return;
  }
  const constraint = PARENT_CONSTRAINTS[draggedType];
  if (!constraint) return;
  ElMessage.warning(`${constraint.label}组件只能拖入${constraint.parentLabel}中`);
}

/**
 * 记录本次拖拽因父子容器约束被阻止（在 move / allowDrop 返回 false 前调用）
 * 仅对存在容器约束的组件类型生效
 */
export function markDropBlocked(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  if (!PARENT_CONSTRAINTS[draggedType]) return;
  blockedDraggedType = draggedType;
}

/**
 * 记录本次拖拽因标签区域类型限制被阻止
 */
export function markDropBlockedForLabelZone(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForLabelZone = true;
}

/** 记录本次拖拽因表格头部区域类型限制被阻止 */
let blockedForTableHeader = false;

export function markDropBlockedForTableHeader(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForTableHeader = true;
}

/** 记录本次拖拽因动态行容器类型限制被阻止 */
export function markDropBlockedForDynamicRows(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForDynamicRows = true;
}

/** 记录本次拖拽因卡片列表字段区域类型限制被阻止 */
export function markDropBlockedForCardList(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForCardList = true;
}

/** 记录本次拖拽因对话框区域类型限制被阻止 */
export function markDropBlockedForDialog(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForDialog = true;
}

/** 记录本次拖拽因宫格容器类型限制被阻止 */
export function markDropBlockedForGridNav(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForGridNav = true;
}

/** 记录本次拖拽因 Excel 表格单元格类型限制被阻止 */
export function markDropBlockedForExcelCell(draggedType: string | undefined | null): void {
  if (!draggedType) return;
  blockedDraggedType = draggedType;
  blockedForExcelCell = true;
}

/**
 * 记录本次拖拽允许放置（清除阻止标志）
 * 在 move / allowDrop 校验通过时调用，避免拖拽过程中曾经过禁止区域、
 * 最终落在合法区域时仍误提示
 */
export function markDropAllowed(): void {
  blockedDraggedType = null;
  blockedForLabelZone = false;
  blockedForTableHeader = false;
  blockedForDynamicRows = false;
  blockedForCardList = false;
  blockedForDialog = false;
  blockedForGridNav = false;
  blockedForExcelCell = false;
}

/**
 * vue-draggable move 回调：在拖拽过程中实时校验是否允许放置
 * 仅用于阻止不允许的放置（返回 false），不在此处显示提示
 * 目标容器类型通过接收列表元素的 data-container-type 属性获取
 * （CanvasItem 容器标记为 schema.type，DesignCanvas 根画布标记为 "page"）
 *
 * @param evt vue-draggable move 事件对象
 * @returns 返回 false 阻止放置，true/undefined 允许
 */
export function handleDragMove(evt: any): boolean {
  const draggedType = evt?.draggedContext?.element?.type;
  // evt.to 为目标列表的根元素，读取其 data-container-type 标记
  const targetContainerType = evt?.to?.dataset?.containerType ?? null;
  if (!isDropAllowed(draggedType, targetContainerType)) {
    // 标签区域类型限制使用专用的 blocked 函数
    if (targetContainerType === "formLabel") {
      markDropBlockedForLabelZone(draggedType);
    } else if (targetContainerType === "tableHeader") {
      markDropBlockedForTableHeader(draggedType);
    } else if (targetContainerType === "dynamicRowsColumn") {
      markDropBlockedForDynamicRows(draggedType);
    } else if (targetContainerType === "cardListField") {
      markDropBlockedForCardList(draggedType);
    } else if (
      targetContainerType === "dialogHeader" ||
      targetContainerType === "dialogBody" ||
      targetContainerType === "dialogFooter"
    ) {
      markDropBlockedForDialog(draggedType);
    } else if (targetContainerType === "gridNav") {
      markDropBlockedForGridNav(draggedType);
    } else if (targetContainerType === "excelCell") {
      markDropBlockedForExcelCell(draggedType);
    } else if (targetContainerType === "dynamicRowsToolbar") {
      markDropBlocked(draggedType);
    } else {
      markDropBlocked(draggedType);
    }
    return false;
  }
  markDropAllowed();

  return true;
}

/**
 * 松手回调（vue-draggable @end / el-tree @node-drag-end）
 * 检查本次拖拽最终是否因父子容器约束被阻止，若是则显示提示
 * 检查后重置标志，准备下一次拖拽
 */
export function handleDragEnd(): void {
  if (blockedDraggedType) {
    notifyDropNotAllowed(blockedDraggedType);
    blockedDraggedType = null;
    blockedForLabelZone = false;
    blockedForTableHeader = false;
    blockedForDynamicRows = false;
    blockedForCardList = false;
    blockedForDialog = false;
    blockedForGridNav = false;
    blockedForExcelCell = false;
  }
}
