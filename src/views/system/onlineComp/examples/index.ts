/**
 * 在线组件示例索引
 * 元信息静态导出（首屏只加载这一份），完整源码通过 `loadOnlineCompExample` 按需动态加载。
 * 仅保留手写「场景示例」。
 */
import type { OnlineCompExample, OnlineCompExampleMeta, ExamplePlatform } from "./types";

export type { OnlineCompExample, OnlineCompExampleMeta, ExamplePlatform } from "./types";

/** 示例全集元信息：顺序即下拉与弹窗展示顺序 */
export const ONLINE_COMP_EXAMPLE_META: OnlineCompExampleMeta[] = [
  { key: "tree-filter-tabs", name: "树筛选页签", code: "tree-filter-tabs", platform: "pc", description: "左树右内容 + 顶部页签 + 操作区，三具名插槽；可作为 TreeFilterTabs 的在线组件等价实现。" },
  { key: "slot-card", name: "插槽卡片容器", code: "slot-card", platform: "all", description: "header / default / footer 三插槽的基础容器，演示多具名插槽与设计态拖放。" },
  { key: "form-linkage", name: "表单联动字段", code: "form-linkage", platform: "all", description: "表单字段型在线组件：双向绑定、required 由平台包装器消费、disabled/readonly/loading 全响应。" },
  { key: "stat-cards", name: "指标卡片", code: "stat-cards", platform: "all", description: "双端指标卡：number / color / select / switch 控件、icon 图标值、事件与方法。" },
  { key: "query-table", name: "查询表格", code: "query-table", platform: "pc", description: "PC 明细列表：sdk.http 取数、column-config 列配置、data-field 接口绑定；工具栏优先渲染宿主 headerChildren / headerRightChildren。" },
  { key: "echarts-trend", name: "趋势图表", code: "echarts-trend", platform: "pc", description: "PC 图表：全局 ECharts 组件 + series-config / y-axis-limit / json / color 控件。" },
  { key: "biz-dept-select", name: "部门选择字段", code: "biz-dept-select", platform: "pc", description: "PC 表单字段：复用全局 SelectDept，v-model 双向绑定并响应 disabled/readonly。" },
  { key: "control-gallery", name: "属性控件矩阵", code: "control-gallery", platform: "pc", description: "36 种内置属性控件全矩阵：基础标量、结构类、业务上下文、列表配置、图表配置，参数完整可对照。" },
  { key: "code-lab", name: "代码编辑器参数全览", code: "code-lab", platform: "pc", description: "code 控件全参数：body/expression 预检、参数说明、多段示例、可插入片段、api/formData/组件树补全、诊断 owner。" },
  { key: "data-config-lab", name: "数据配置参数全览", code: "data-config-lab", platform: "pc", description: "data-field 四参两种模式、column-config 全列属性、list-items 全子字段、string-list 双形态、toolbar-buttons、tabbar-items。" },
  { key: "chart-lab", name: "图表参数全览", code: "chart-lab", platform: "pc", description: "series-config 多系列/柱线混排/面积/双轴，y-axis-limit 自动-固定值-函数三模式，json 结构化数据。" },
  { key: "style-config-lab", name: "样式配置全览", code: "style-config-lab", platform: "all", description: "styleConfigs 全类型：数字带单位、颜色、下拉、单选、滑块、批量样式对象；根元素自动注入 + designerStyle 内部注入两条通道。" },
  { key: "platform-pair-lab", name: "双端差异化实现", code: "platform-pair-lab", platform: "all", description: "同一组件 PC 与移动端各写一份源码（Element Plus / Vant），共用属性与事件；演示 platform 限定属性的按端过滤。" },
  { key: "mobile-card-list", name: "移动端卡片列表", code: "mobile-card-list", platform: "mobile", description: "移动端专用：Vant List / PullRefresh / Tag / Empty，触底加载与下拉刷新。" },
  { key: "mobile-gallery", name: "移动端组件全览", code: "mobile-gallery", platform: "mobile", description: "仅移动端：Vant 公告栏 / 搜索 / 指标卡 / 进度 / 单元格 / 步进器 / 标签 / 按钮 / 空状态，含图标库限定。" },
  { key: "detail-grid", name: "明细表格容器", code: "detail-grid", platform: "pc", description: "ownedTable 明细容器：columns 列定义 + props.__rowPerm / __columnPerms 行列权限。" },
  { key: "perm-demo", name: "权限与接口演示", code: "perm-demo", platform: "all", description: "双端演示 sdk.perm 行权限与四档列权限，配合 sdk.http 拉取详情。" },
  { key: "file-attachment", name: "附件上传与回显", code: "file-attachment", platform: "all", description: "sdk.file 上传 / 反查文件名 / 删除，配合表单级附件登记（本会话新上传的移除即清理），双端实现。" },
  { key: "dict-area-select", name: "字典与区划选择", code: "dict-area-select", platform: "all", description: "sdk.meta.dict / dictByCode 取字典启用项，areaList 按需加载三级地区（PC 级联树、移动端 van-area）。" },
  { key: "ai-session", name: "AI 历史会话", code: "ai-session", platform: "all", description: "sdk.ai.sessions / messages / deleteSession 回显与删除历史会话，chatStream 流式续聊。" },
  { key: "biz-data-reader", name: "业务数据读写", code: "biz-data-reader", platform: "all", description: "sdk.biz.query / detail / options：分页查询、详情弹窗与字段候选，双端实现。" },
  { key: "flow-todo", name: "工作流待办", code: "flow-todo", platform: "all", description: "sdk.flow 待办分页、任务表单、进度时间线与批准 / 退回二次确认，双端实现。" }
];

const loaders: Record<string, () => Promise<{ default: OnlineCompExample }>> = {
  "tree-filter-tabs": () => import("./treeFilterTabs"),
  "slot-card": () => import("./slotCard"),
  "form-linkage": () => import("./formLinkage"),
  "stat-cards": () => import("./statCards"),
  "query-table": () => import("./queryTable"),
  "echarts-trend": () => import("./echartsTrend"),
  "biz-dept-select": () => import("./bizDeptSelect"),
  "control-gallery": () => import("./controlGallery"),
  "code-lab": () => import("./codeLab"),
  "data-config-lab": () => import("./dataConfigLab"),
  "chart-lab": () => import("./chartLab"),
  "style-config-lab": () => import("./styleConfigLab"),
  "platform-pair-lab": () => import("./platformPairLab"),
  "mobile-card-list": () => import("./mobileCardList"),
  "mobile-gallery": () => import("./mobileGallery"),
  "detail-grid": () => import("./detailGrid"),
  "perm-demo": () => import("./permDemo"),
  "file-attachment": () => import("./fileAttachment"),
  "dict-area-select": () => import("./dictAreaSelect"),
  "ai-session": () => import("./aiSession"),
  "biz-data-reader": () => import("./bizDataReader"),
  "flow-todo": () => import("./flowTodo")
};

/** 平台的中文显示文案 */
export function examplePlatformText(platform: ExamplePlatform): string {
  if (platform === "pc") return "仅 PC";
  if (platform === "mobile") return "仅移动端";
  return "双端";
}

/** 按 key 懒加载完整示例（含源码与元数据） */
export async function loadOnlineCompExample(key: string): Promise<OnlineCompExample | undefined> {
  const loader = loaders[key];
  return loader ? (await loader()).default : undefined;
}
