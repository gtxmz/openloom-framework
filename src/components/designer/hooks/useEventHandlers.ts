import { computed } from "vue";
import type { ComponentSchema, EventAction } from "../types";
import { activateExecution, deactivateExecution } from "./useComponentAPI";
import { resolveContextArgs, type EventContext } from "./eventContext";
import { Message } from "@/utils/message.ts";
import errorHandler from "@/utils/errorHandler";

/** AsyncFunction 构造器，用于创建支持 await 的异步用户函数 */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/**
 * 执行事件动作
 * 根据 EventAction 配置执行对应的动作逻辑
 * @param action 事件动作配置
 * @param args 事件回调参数（由 Element Plus 组件传入）
 * @param context 事件执行上下文
 */
export async function executeEventAction(action: EventAction, args: any[], context: EventContext): Promise<any> {
  switch (action.type) {
    case "message": {
      const content = action.params?.content || "事件已触发";
      const msgType = action.params?.messageType || "info";
      (Message as any)[msgType](content);
      break;
    }
    case "navigation": {
      if (action.url) {
        window.location.href = action.url;
      }
      break;
    }
    case "function": {
      if (action.params?.code) {
        // 从事件配置中读取参数名（paramNames），按位置映射事件回调参数
        // 当 paramNames 为空但有事件参数时，自动使用默认参数名 ["params"]（兼容旧数据）
        const eventParamNames: string[] = action.params?.paramNames?.length
          ? action.params.paramNames
          : args.length > 0
            ? ["params"]
            : [];
        const eventParamValues: any[] = eventParamNames.map((_: string, i: number) => args[i]);

        // 上下文参数由 eventContext 统一解析，与编辑器说明/代码补全同源
        const { names: contextParamNames, values: contextParamValues } = resolveContextArgs(context);

        // 合并参数：上下文在前，事件参数在后。
        // 当事件参数名与上下文参数名冲突时（如 DynamicRows 的 change 事件参数 row/rows），
        // 事件参数的值优先（去重保留最后出现的），避免上下文 undefined 覆盖实际数据。
        const allParamNames = [...contextParamNames, ...eventParamNames];
        const allParamValues = [...contextParamValues, ...eventParamValues];
        const seen = new Set<string>();
        for (let i = allParamNames.length - 1; i >= 0; i--) {
          if (seen.has(allParamNames[i])) {
            allParamNames.splice(i, 1);
            allParamValues.splice(i, 1);
          } else {
            seen.add(allParamNames[i]);
          }
        }

        const fn = new AsyncFunction(...allParamNames, action.params.code);
        const token = activateExecution();
        try {
          return await fn(...allParamValues);
        } catch (e) {
          // async 事件错误不会进入 Vue 全局 errorHandler（只捕获同步错误），手动调用保证界面提示
          errorHandler(e);
          throw e; // 保留 unhandled rejection 控制台日志（与 Vue 同步时代行为一致）
        } finally {
          deactivateExecution(token);
        }
      }
      break;
    }
  }
}

/**
 * 执行生命周期事件
 * 生命周期事件固定为 function 类型；业务视图的 dataLoaded 事件可带回调参数
 * @param action 事件动作配置
 * @param context 事件执行上下文
 * @param args 事件回调参数（无参数事件传空数组）
 */
export async function executeLifecycleEvent(
  action: EventAction,
  context: EventContext,
  args: any[] = []
): Promise<void> {
  if (action.type === "function" && action.params?.code) {
    await executeEventAction(action, args, context);
  }
}

/**
 * 组件事件处理器 composable
 * 根据 schema.events 配置生成事件处理函数对象，
 * 供渲染器绑定到 Element Plus 组件上
 *
 * @param schemaGetter 返回当前组件 Schema 的函数
 * @param modeGetter 返回当前渲染模式的函数
 * @param contextGetter 返回事件上下文的函数
 */
export function useEventHandlers(
  schemaGetter: () => ComponentSchema,
  modeGetter: () => string | undefined,
  contextGetter: () => EventContext
) {
  /**
   * 事件处理器映射
   * key 为事件名（如 change、click），value 为对应的处理函数
   * 仅在预览/渲染模式下生成，设计模式不触发事件
   */
  const eventHandlers = computed(() => {
    const schema = schemaGetter();
    const mode = modeGetter();
    const events = schema.events;
    if (!events || mode === "design") {
      return {} as Record<string, any>;
    }

    const handlers: Record<string, any> = {};

    for (const [eventName, action] of Object.entries(events)) {
      if (action && action.type) {
        handlers[eventName] = (...args: any[]) => {
          return executeEventAction(action, args, contextGetter());
        };
      }
    }

    return handlers;
  });

  return { eventHandlers };
}
