/**
 * 业务视图「表单数据加载完成」触发器单测。
 *
 * 钉住三条时序约定：渲染器就绪后才触发、移动端加载期渲染器缺席时等待其出现、
 * 快速切换记录时旧回调被丢弃（否则会出现 A 的数据配 B 的 id）。
 */
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { createBizDataLoadedTrigger, type BizDataLoadedSnapshot } from "../bizDataLoadedEvent";

const baseSnapshot: BizDataLoadedSnapshot = {
  data: { a: 1 },
  pageMode: "detail",
  businessId: "biz-1",
  dataId: "data-1",
  instanceId: "",
  taskId: "",
  device: "pc"
};

describe("createBizDataLoadedTrigger", () => {
  it("渲染器就绪时在 nextTick 后触发一次，实参按固定顺序构造", async () => {
    const triggerPageEvent = vi.fn();
    const trigger = createBizDataLoadedTrigger({
      getRenderer: () => ({ triggerPageEvent }),
      getSnapshot: () => baseSnapshot
    });

    trigger({ a: 1 });
    expect(triggerPageEvent).not.toHaveBeenCalled();

    await nextTick();
    expect(triggerPageEvent).toHaveBeenCalledTimes(1);
    expect(triggerPageEvent).toHaveBeenCalledWith("dataLoaded", [{ a: 1 }, "detail", "biz-1", "data-1", "", "", "pc"]);
  });

  it("渲染器延迟挂载时等待其出现，仍只触发一次", async () => {
    const triggerPageEvent = vi.fn();
    let renderer: { triggerPageEvent: typeof triggerPageEvent } | null = null;
    const trigger = createBizDataLoadedTrigger({
      getRenderer: () => renderer,
      getSnapshot: () => baseSnapshot
    });

    trigger();
    await nextTick();
    expect(triggerPageEvent).not.toHaveBeenCalled();

    renderer = { triggerPageEvent };
    await nextTick();
    expect(triggerPageEvent).toHaveBeenCalledTimes(1);
  });

  it("快速连续触发只保留最后一次快照", async () => {
    const triggerPageEvent = vi.fn();
    const trigger = createBizDataLoadedTrigger({
      getRenderer: () => ({ triggerPageEvent }),
      getSnapshot: source => ({ ...baseSnapshot, data: source ?? {} })
    });

    trigger({ n: 1 });
    trigger({ n: 2 });
    await nextTick();

    expect(triggerPageEvent).toHaveBeenCalledTimes(1);
    expect(triggerPageEvent.mock.calls[0][1][0]).toEqual({ n: 2 });
  });

  it("渲染器始终缺席时静默放弃，不取快照", async () => {
    const getSnapshot = vi.fn(() => baseSnapshot);
    const trigger = createBizDataLoadedTrigger({ getRenderer: () => null, getSnapshot });

    trigger();
    await nextTick();
    await nextTick();
    await nextTick();
    await nextTick();

    expect(getSnapshot).not.toHaveBeenCalled();
  });
});
