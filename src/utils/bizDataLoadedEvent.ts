import { nextTick } from "vue";
import { buildDataLoadedArgs, DATA_LOADED_EVENT } from "@/components/designer/utils/pageEvents";

/** 业务视图数据就绪事件的参数快照 */
export interface BizDataLoadedSnapshot {
  /** 本次回填到表单的业务数据 */
  data: Record<string, any>;
  /** 页面模式：create/task/detail/flowEdit */
  pageMode: string;
  businessId?: string | number | null;
  dataId?: string | number | null;
  instanceId?: string | number | null;
  taskId?: string | number | null;
  device: string;
}

/** 具备页面事件触发能力的渲染器（PageRenderer 暴露 triggerPageEvent） */
export interface BizDataLoadedRenderer {
  triggerPageEvent?: (name: string, args?: any[]) => void;
}

export interface BizDataLoadedTriggerOptions {
  /** 取当前页面渲染器；无视图/自动表单回退时为空，直接跳过 */
  getRenderer: () => BizDataLoadedRenderer | null | undefined;
  /** 触发前取当前记录的快照；source 为本次回填的源数据 */
  getSnapshot: (source?: Record<string, any> | null) => BizDataLoadedSnapshot;
}

/**
 * 渲染器缺席时的重试轮数。
 *
 * 移动端加载期用 v-if 切换 loading 与表单，数据回填时 PageRenderer 尚未渲染，
 * 首次 nextTick 取不到实例；等页面渲染完成后（下一轮 microtask 队列）即可取到。
 */
const RENDERER_WAIT_TICKS = 3;

/**
 * 创建「表单数据加载完成」触发器（PC 与移动端业务视图共用）
 *
 * 每次调用递增序号并在 nextTick 后校验：切换记录过快时旧回调直接丢弃；
 * 参数在触发前才取当前上下文，避免把上一条记录的数据带给新记录。
 *
 * @param options 渲染器与快照取值
 * @return 触发函数（入参为本次回填的源数据）
 */
export function createBizDataLoadedTrigger(options: BizDataLoadedTriggerOptions) {
  let seq = 0;
  return (source?: Record<string, any> | null) => {
    const token = ++seq;
    const attempt = (remaining: number) => {
      void nextTick().then(() => {
        if (token !== seq) {
          return;
        }
        const renderer = options.getRenderer();
        if (!renderer?.triggerPageEvent) {
          if (remaining > 0) {
            attempt(remaining - 1);
          }
          return;
        }
        renderer.triggerPageEvent(DATA_LOADED_EVENT, buildDataLoadedArgs({ ...options.getSnapshot(source) }));
      });
    };
    attempt(RENDERER_WAIT_TICKS);
  };
}
