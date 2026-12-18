/**
 * 业务视图页面级事件：表单数据加载完成（dataLoaded）
 *
 * 参数顺序是设计器 paramNames 与运行时实参的唯一约定：
 * 只允许在末尾追加新参数，禁止中间插入、删除或改名，否则已保存视图的脚本参数会整体错位。
 */
import type { EventParam } from "../types/component";

/** 事件 key（存放在 pageSchema.pageLifecycleEvents 下） */
export const DATA_LOADED_EVENT = "dataLoaded";

/** 事件显示名称 */
export const DATA_LOADED_LABEL = "表单数据加载完成";

/** 事件说明 */
export const DATA_LOADED_DESCRIPTION =
  "业务数据回填到表单后触发；新增、办理、详情、流程编辑与切换记录每次均触发。用回调参数 data 读取完整业务数据（formData 仅含视图已绑定字段）；可用 api 控制组件显隐/只读/禁用，用 callApi 调用接口";

/** 回调参数（顺序固定，只允许追加） */
export const DATA_LOADED_PARAMS: EventParam[] = [
  { name: "data", type: "object", description: "本次回填到表单的业务数据" },
  { name: "pageMode", type: "string", description: "页面模式：create/task/detail/flowEdit" },
  { name: "businessId", type: "string", description: "业务ID" },
  { name: "dataId", type: "string", description: "业务数据ID" },
  { name: "instanceId", type: "string", description: "流程实例ID（无实例为空）" },
  { name: "taskId", type: "string", description: "当前待办任务ID（非办理态为空）" },
  { name: "device", type: "string", description: "设备类型：pc/mobile" }
];

/** 回调参数名（与 DATA_LOADED_PARAMS 同序，供设计器写入 paramNames） */
export const DATA_LOADED_PARAM_NAMES = DATA_LOADED_PARAMS.map(param => param.name);

/**
 * 按固定顺序构造事件实参
 *
 * @param values 回调参数字典
 * @return 与 DATA_LOADED_PARAM_NAMES 同序的实参数组（空值统一为空串）
 */
export function buildDataLoadedArgs(values: Record<string, any>): any[] {
  return DATA_LOADED_PARAM_NAMES.map(name => values[name] ?? "");
}
