import { fetchEventSource } from '@microsoft/fetch-event-source'
import { getEnv } from '@/config/env'
import { fingerprintId } from '@/utils/fingerprintUtil'
import type {
  AiChatMessage,
  AiModelClient,
  AiModelRequest,
  AiModelStreamHandlers,
  AiModelStreamResult,
  AiToolCall,
  AiUsage
} from '@/ai/core/types'

/** 代理端点帧（与后端 AiProxyService 的帧协议一致） */
interface AiProxyFrame {
  type: 'meta' | 'chunk' | 'error' | 'done' | 'ping'
  data?: unknown
  message?: string
  modelId?: string
  modelName?: string
  contextWindow?: number | null
  supportTools?: boolean
  supportStream?: boolean
}

/** 上游分片（只声明内核用到的字段，其余原样忽略） */
interface UpstreamChunk {
  usage?: AiUsage
  choices?: Array<{
    finish_reason?: string | null
    delta?: {
      content?: string | null
      reasoning_content?: string | null
      tool_calls?: Array<{
        index?: number
        id?: string
        function?: { name?: string; arguments?: string }
      }>
    }
  }>
}

/** 工具调用参数聚合器（上游按 index 分片下发） */
interface ToolCallAccumulator {
  id: string
  name: string
  args: string
}

/**
 * 模型代理流客户端
 * 走 fetch-event-source（可携带 body 与请求头），解析后端 meta/chunk/error/done/ping 帧协议，
 * 把上游 OpenAI 兼容分片聚合成一次完整结果；与业务对话通道 useAiChatStream 并存，互不影响
 */
export class AiProxyClient implements AiModelClient {
  constructor(private readonly path = '/aiProxy/stream') {}

  stream(request: AiModelRequest, handlers: AiModelStreamHandlers = {}): Promise<AiModelStreamResult> {
    return new Promise<AiModelStreamResult>((resolve, reject) => {
      let settled = false
      let content = ''
      let reasoning = ''
      let usage: AiUsage | undefined
      let finishReason: string | undefined
      const calls = new Map<number, ToolCallAccumulator>()

      const resolveResult = () => {
        if (settled) return
        settled = true
        resolve({
          content,
          ...(reasoning ? { reasoning } : {}),
          toolCalls: collectToolCalls(calls),
          usage,
          finishReason
        })
      }
      const rejectResult = (message: string) => {
        if (settled) return
        settled = true
        reject(new Error(message))
      }

      const applyChunk = (raw: unknown) => {
        const chunk = normalizeChunk(raw)
        if (!chunk) return
        if (chunk.usage) {
          usage = chunk.usage
        }
        const choice = chunk.choices?.[0]
        if (!choice) return
        if (choice.finish_reason) {
          finishReason = choice.finish_reason
        }
        const delta = choice.delta
        if (!delta) return
        if (delta.content) {
          content += delta.content
          handlers.onDelta?.(delta.content)
        }
        if (delta.reasoning_content) {
          reasoning += delta.reasoning_content
          handlers.onReasoning?.(delta.reasoning_content)
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const piece of delta.tool_calls) {
            const index = typeof piece.index === 'number' ? piece.index : 0
            const acc = calls.get(index) ?? { id: '', name: '', args: '' }
            if (piece.id) {
              acc.id = piece.id
            }
            if (piece.function?.name) {
              //上游只在首个分片给出完整名称，后续分片以覆盖保证不重复拼接
              acc.name = piece.function.name
            }
            if (piece.function?.arguments) {
              acc.args += piece.function.arguments
            }
            calls.set(index, acc)
          }
        }
      }

      fetchEventSource(getEnv('VITE_API_URL') + this.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', browserId: fingerprintId },
        body: JSON.stringify({
          modelId: request.modelId,
          messages: request.messages,
          ...(request.tools && request.tools.length ? { tools: request.tools } : {}),
          ...(request.temperature != null ? { temperature: request.temperature } : {}),
          ...(request.maxTokens != null ? { maxTokens: request.maxTokens } : {})
        } satisfies ProxyRequestBody),
        signal: request.signal,
        openWhenHidden: true,
        async onopen(response) {
          // 权限校验或参数校验失败时后端返回 JSON 而非事件流，读首块解析错误消息
          const reader = response.clone().body?.getReader()
          if (!reader) {
            handlers.onOpen?.()
            return
          }
          const { value } = await reader.read()
          if (!value) {
            handlers.onOpen?.()
            return
          }
          const text = new TextDecoder().decode(value)
          if (!text.startsWith('{"code"')) {
            handlers.onOpen?.()
            return
          }
          let message = '模型调用失败'
          try {
            const json = JSON.parse(text) as { title?: string; msg?: string }
            message = (json.title ? json.title + '：' : '') + (json.msg || message)
          } catch {
            // 解析失败保持默认消息
          }
          throw new Error(message)
        },
        onmessage(msg) {
          if (!msg.data) return
          let frame: AiProxyFrame
          try {
            frame = JSON.parse(msg.data) as AiProxyFrame
          } catch {
            return
          }
          handlers.onFrame?.()
          switch (frame.type) {
            case 'meta':
              handlers.onMeta?.({
                modelId: String(frame.modelId ?? request.modelId),
                modelName: frame.modelName,
                contextWindow: frame.contextWindow,
                supportTools: frame.supportTools,
                supportStream: frame.supportStream
              })
              break
            case 'ping':
              handlers.onPing?.()
              break
            case 'chunk':
              applyChunk(frame.data)
              break
            case 'error':
              rejectResult(frame.message || '模型调用失败')
              break
            case 'done':
              handlers.onDone?.()
              resolveResult()
              break
          }
        },
        onclose() {
          // 未收到 done 即关闭视为连接中断（不静默当作成功）
          if (!settled) {
            handlers.onDisconnect?.()
            rejectResult('连接中断，请重试')
          }
        },
        onerror(err) {
          handlers.onDisconnect?.()
          // 抛出以阻止库自动重试：生成任务不自动重放
          throw err
        }
      }).catch((error: unknown) => {
        rejectResult(error instanceof Error ? error.message : '模型调用失败')
      })
    })
  }
}

/** 代理请求体（字段名与后端 AiProxyRequestDTO 一致） */
interface ProxyRequestBody {
  modelId: string
  messages: AiChatMessage[]
  tools?: unknown
  temperature?: number
  maxTokens?: number
}

/** 多行分片帧会以字符串承载，这里统一归一为对象 */
function normalizeChunk(raw: unknown): UpstreamChunk | null {
  if (raw == null) return null
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as UpstreamChunk
    } catch {
      return null
    }
  }
  return raw as UpstreamChunk
}

/** 汇总聚合后的工具调用（按上游 index 顺序） */
function collectToolCalls(calls: Map<number, ToolCallAccumulator>): AiToolCall[] {
  return [...calls.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([, acc]) => acc.name)
    .map(([index, acc]) => ({
      id: acc.id || `call_${index}`,
      type: 'function' as const,
      function: { name: acc.name, arguments: acc.args || '{}' }
    }))
}

/** 默认代理客户端（单例，避免每个面板重复创建） */
export const proxyModelClient = new AiProxyClient()
