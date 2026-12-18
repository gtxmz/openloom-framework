import { ref, type Ref } from "vue";
import { fetchEventSource } from "@microsoft/fetch-event-source";
import { getEnv } from "@/config/env";
import { fingerprintId } from "@/utils/fingerprintUtil";

/** 对话流式回调（帧类型 meta/references/delta/reasoning/done/error 的消费入口） */
export interface AiChatStreamCallbacks {
  /** meta 帧：会话 id（新会话时由后端创建并下发） */
  onMeta?: (sessionId: string) => void;
  /** references 帧：检索命中的知识引用（含配图） */
  onReferences?: (references: AiChatReference[]) => void;
  /** delta 帧：回答增量文本 */
  onDelta?: (text: string) => void;
  /** reasoning 帧：思考过程增量文本（深度思考模型） */
  onReasoning?: (text: string) => void;
  /** done 帧：上游生成结束（usage=上游token用量；elapsedMs=生成窗口耗时毫秒，首个增量帧到本帧） */
  onDone?: (finishReason?: string, usage?: AiChatUsage, elapsedMs?: number) => void;
  /** 流关闭（done 后的正常关闭或异常断开，可作收尾兜底） */
  onClose?: () => void;
  /** 失败：权限校验 / 参数校验 / 网络异常 / 上游错误（error 帧） */
  onError?: (message: string) => void;
}

/** 对话发送入参 */
export interface AiChatStreamParams {
  /** 动态页面 id（后端权限校验用） */
  pageId: string;
  /** AI 应用 id */
  appId: string;
  /** 会话 id（为空时后端新建会话，经 meta 帧回传） */
  sessionId?: string | null;
  /** 用户提问内容 */
  content: string;
}

/** 单次流式会话的活动状态（按调用局部持有，防止新旧流收尾互相干扰） */
interface ActiveStream {
  controller: AbortController;
  aborted: boolean;
}

/** AI 对话流式请求组合式函数（管理 SSE 生命周期：发送 / 停止 / 流式状态） */
export function useAiChatStream(): {
  /** 是否正在流式接收 */
  streaming: Ref<boolean>;
  /** 发送消息（自动停止未完成的上一轮） */
  send: (params: AiChatStreamParams, callbacks: AiChatStreamCallbacks) => Promise<void>;
  /** 停止当前流（用户主动中断，后端落库为 INTERRUPTED） */
  stop: () => void;
} {
  let active: ActiveStream | null = null;
  const streaming = ref(false);

  /** 停止当前流 */
  function stop(): void {
    if (!active) return;
    active.aborted = true;
    active.controller.abort();
    active = null;
    streaming.value = false;
  }

  /** 发送消息并消费 SSE 帧 */
  async function send(params: AiChatStreamParams, callbacks: AiChatStreamCallbacks): Promise<void> {
    stop();
    const stream: ActiveStream = { controller: new AbortController(), aborted: false };
    active = stream;
    streaming.value = true;
    // 生成窗口计时：首个增量帧（delta/reasoning）到达时开始，done 帧结算
    let firstFrameAt = 0;
    try {
      await fetchEventSource(getEnv("VITE_API_URL") + "/aiChat/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", browserId: fingerprintId },
        body: JSON.stringify({
          pageId: params.pageId,
          appId: params.appId,
          sessionId: params.sessionId || null,
          content: params.content
        }),
        signal: stream.controller.signal,
        openWhenHidden: true,
        async onopen(response) {
          // 校验失败（无页面权限、应用未发布等）时后端同步返回 JSON 错误而非 SSE 流，读首块解析错误消息
          const cloned = response.clone();
          const reader = cloned.body?.getReader();
          if (!reader) return;
          const { value } = await reader.read();
          if (!value) return;
          const text = new TextDecoder().decode(value);
          if (!text.startsWith('{"code"')) return;
          let message = "对话请求失败";
          try {
            const json = JSON.parse(text);
            message = (json.title ? json.title + "：" : "") + (json.msg || message);
          } catch {
            // 解析失败保持默认消息
          }
          throw new Error(message);
        },
        onmessage(msg) {
          if (!msg.data) return;
          let frame: AiChatFrame;
          try {
            frame = JSON.parse(msg.data) as AiChatFrame;
          } catch {
            return;
          }
          if (firstFrameAt === 0 && frame.content && (frame.type === "delta" || frame.type === "reasoning")) {
            firstFrameAt = performance.now();
          }
          switch (frame.type) {
            case "meta":
              if (frame.sessionId != null) callbacks.onMeta?.(String(frame.sessionId));
              break;
            case "references":
              callbacks.onReferences?.(frame.references || []);
              break;
            case "delta":
              if (frame.content) callbacks.onDelta?.(frame.content);
              break;
            case "reasoning":
              if (frame.content) callbacks.onReasoning?.(frame.content);
              break;
            case "done":
              callbacks.onDone?.(frame.finishReason, frame.usage, firstFrameAt ? Math.round(performance.now() - firstFrameAt) : undefined);
              break;
            case "error":
              callbacks.onError?.(frame.content || "AI 服务调用失败");
              break;
          }
        },
        onclose() {
          callbacks.onClose?.();
        },
        onerror(err) {
          // 抛出以阻止库自动重试（对话请求不应自动重放）
          throw err;
        }
      });
    } catch (e) {
      // 用户主动中断不报错（后端落库 INTERRUPTED，界面标记已停止）
      if (!stream.aborted) {
        callbacks.onError?.(e instanceof Error ? e.message : "对话请求失败");
      }
    } finally {
      if (!stream.aborted) streaming.value = false;
      if (active === stream) active = null;
    }
  }

  return { streaming, send, stop };
}
