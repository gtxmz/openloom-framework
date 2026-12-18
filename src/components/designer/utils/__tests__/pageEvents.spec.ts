/**
 * 业务视图「表单数据加载完成」事件单测。
 *
 * 参数顺序是设计器 paramNames 与运行时实参的唯一约定，这里钉住顺序与兜底口径：
 * 中间插入/改名会让已保存视图的脚本参数整体错位。
 */
import { describe, expect, it } from "vitest";
import {
  DATA_LOADED_EVENT,
  DATA_LOADED_PARAM_NAMES,
  DATA_LOADED_PARAMS,
  buildDataLoadedArgs
} from "../pageEvents";

describe("业务视图表单数据加载完成事件", () => {
  it("事件 key 与参数顺序固定", () => {
    expect(DATA_LOADED_EVENT).toBe("dataLoaded");
    expect(DATA_LOADED_PARAM_NAMES).toEqual([
      "data",
      "pageMode",
      "businessId",
      "dataId",
      "instanceId",
      "taskId",
      "device"
    ]);
    expect(DATA_LOADED_PARAMS.map(param => param.name)).toEqual(DATA_LOADED_PARAM_NAMES);
  });

  it("按参数名取实参，缺省与 null 统一兜底为空串", () => {
    const args = buildDataLoadedArgs({
      data: { a: 1 },
      pageMode: "detail",
      businessId: undefined,
      dataId: null,
      instanceId: "ins-1",
      device: "pc"
    });

    expect(args).toEqual([{ a: 1 }, "detail", "", "", "ins-1", "", "pc"]);
  });

  it("字典中的多余键被忽略，输出长度与参数表一致", () => {
    const args = buildDataLoadedArgs({ extra: "x" });

    expect(args).toHaveLength(DATA_LOADED_PARAM_NAMES.length);
    expect(args.every(value => value === "")).toBe(true);
  });
});
