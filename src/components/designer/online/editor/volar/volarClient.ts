/**
 * 在线组件 Volar 语言能力接入
 * <p>主线程只负责把 Monaco 的 model 同步给 worker 并注册语言特性：
 * 补全、悬停、跳转、语义高亮、诊断与自动补全全部由 worker 内的 Vue 官方语言服务提供。</p>
 */

import * as volar from "@volar/monaco";
import type { WorkerLanguageService } from "@volar/monaco/worker";
import * as monaco from "@/components/MonacoEditor/monaco";
import { ONLINE_VUE_LANGUAGE_ID, VUE_SFC_LANGUAGE_ID } from "../vueSfcLanguage";
import { registerTemplateExpressionCompletion } from "./templateExpressionCompletion";

/** 在线组件源码使用的 Monaco 语言 id（与 vue-sfc 共用词法，语言特性独立） */
export const ONLINE_VOLAR_LANGUAGE_ID = ONLINE_VUE_LANGUAGE_ID;
/** worker label，由业务仓 MonacoEnvironment.getWorker 分发 */
export const ONLINE_VOLAR_WORKER_LABEL = "openloom-online-vue";
/** 诊断归属方名，便于与编译期诊断区分 */
export const ONLINE_VOLAR_MARKER_OWNER = "openloom-online-vue";
/** 在线组件 model 的虚拟目录，Volar 要求 file:// 协议才能解析 node_modules */
const MODEL_DIR = "openloom-online";
/** 启动超时（毫秒）：worker 脚本加载失败时 monaco 侧不一定 reject，超时后主动标记失败 */
const ACTIVATION_TIMEOUT = 20000;

/** 语言服务状态：idle 未触发、starting 启动中、ready 已接管、failed 已回退静态提示 */
export type OnlineVolarStatus = "idle" | "starting" | "ready" | "failed";

let worker: monaco.editor.MonacoWebWorker<WorkerLanguageService> | null = null;
let activation: Promise<void> | null = null;
let ready = false;
let status: OnlineVolarStatus = "idle";
let failureMessage = "";
const statusListeners = new Set<(status: OnlineVolarStatus, message: string) => void>();
const disposables: monaco.IDisposable[] = [];
const syncedModels = new Set<monaco.editor.ITextModel>();
let expressionCompletion: monaco.IDisposable | null = null;

function setStatus(next: OnlineVolarStatus, message = ""): void {
  status = next;
  failureMessage = message;
  for (const listener of statusListeners) listener(status, failureMessage);
}

/** 当前语言服务状态，供状态栏展示 */
export function getOnlineVolarStatus(): OnlineVolarStatus {
  return status;
}

/** 失败原因（仅 failed 时有值） */
export function getOnlineVolarFailure(): string {
  return failureMessage;
}

/** 订阅状态变化，返回取消订阅函数 */
export function onOnlineVolarStatusChange(
  listener: (status: OnlineVolarStatus, message: string) => void
): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/**
 * Volar 语言特性是否已接管编辑器
 * <p>旧静态补全/悬浮/跳转通道据此自动让位；启动失败时保持 false，由旧通道兜底。</p>
 */
export function isOnlineVolarReady(): boolean {
  return ready;
}

/**
 * 懒创建 worker：首次打开在线组件编辑器才加载 TypeScript 与 Vue 语言服务
 * <p>monaco 0.57 的 createWebWorker 直接接收 Worker 实例，worker 由业务仓的
 * MonacoEnvironment.getWorker 按 label 装配。</p>
 */
function ensureWorker(): monaco.editor.MonacoWebWorker<WorkerLanguageService> {
  if (!worker) {
    const environment = (globalThis as any).MonacoEnvironment;
    const created = environment?.getWorker?.("", ONLINE_VOLAR_WORKER_LABEL);
    if (!created) {
      throw new Error(`MonacoEnvironment.getWorker 未提供 label="${ONLINE_VOLAR_WORKER_LABEL}" 的 worker`);
    }
    worker = monaco.editor.createWebWorker<WorkerLanguageService>({
      worker: created,
      host: { onFetchCdnFile: () => undefined }
    });
  }
  return worker;
}

const getSyncUris = () => [...syncedModels].map(model => model.uri);

/**
 * 注册模板表达式兜底补全（全局一次）
 * <p>v-if / v-for / v-on / v-bind / v-slot 的值与非空插值在补全链路上没有
 * completion 映射，Volar 不会回调任何插件，只能由主线程补；class/style 值
 * 与空插值仍由语言服务出候选。</p>
 */
function ensureExpressionCompletion(): void {
  if (expressionCompletion) return;
  expressionCompletion = registerTemplateExpressionCompletion(monaco, [
    ONLINE_VOLAR_LANGUAGE_ID,
    VUE_SFC_LANGUAGE_ID
  ]);
}

/** 全局只注册一次语言特性，多平台编辑器共用同一个 worker */
async function activateProviders(): Promise<void> {
  setStatus("starting");
  // 只改状态、不改模型语言：静态补全通道按 isOnlineVolarReady() 自动兜底，
  // 服务若在超时后仍加载成功，就绪状态可以正常覆盖回来
  const timeoutId = setTimeout(() => {
    if (status === "starting") {
      setStatus("failed", `语言服务启动超时（${ACTIVATION_TIMEOUT / 1000} 秒）`);
    }
  }, ACTIVATION_TIMEOUT);
  try {
    const instance = ensureWorker();
    // @volar/monaco 的类型来自 monaco-types，与业务实际使用的 monaco-editor 声明是两套，运行期结构一致
    const workerProxy = instance as any;
    // 只接管 file:// 的在线组件模型，避免影响版本对比等其它编辑器
    const selector = { language: ONLINE_VOLAR_LANGUAGE_ID, scheme: "file" } as any;
    const provider = await volar.registerProviders(workerProxy, selector, getSyncUris, monaco.languages as any);
    disposables.push(provider);
    disposables.push(
      volar.activateMarkers(
        workerProxy,
        [ONLINE_VOLAR_LANGUAGE_ID],
        ONLINE_VOLAR_MARKER_OWNER,
        getSyncUris,
        monaco.editor as any
      )
    );
    disposables.push(
      volar.activateAutoInsertion(workerProxy, [ONLINE_VOLAR_LANGUAGE_ID], getSyncUris, monaco.editor as any)
    );
    ready = true;
    setStatus("ready");
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * 把编辑器切到 file:// 虚拟 model 并纳入同步范围
 * <p>Volar 的类型服务靠 file:// 路径做模块解析，inmemory:// 无法定位 node_modules。</p>
 * @param editor 源码编辑器
 * @param key 平台标识，决定虚拟文件名
 */
export function attachVolarModel(
  editor: monaco.editor.IStandaloneCodeEditor,
  key: string
): monaco.editor.ITextModel | null {
  ensureExpressionCompletion();
  const previous = editor.getModel();
  const value = editor.getValue();
  const uri = monaco.Uri.parse(`file:///${MODEL_DIR}/${key}.vue`);
  const existing = monaco.editor.getModel(uri);
  const model = existing ?? monaco.editor.createModel(value, ONLINE_VOLAR_LANGUAGE_ID, uri);
  if (existing && existing.getValue() !== value) existing.setValue(value);
  if (previous !== model) {
    syncedModels.add(model);
    editor.setModel(model);
    if (previous && !syncedModels.has(previous)) previous.dispose();
  }
  if (!activation) {
    activation = activateProviders().catch(error => {
      // worker 装配缺失时把模型退回 vue-sfc，由既有静态补全/悬浮通道兜底
      console.warn("[online-volar] 语言服务启动失败，已退回静态提示", error);
      setStatus("failed", error instanceof Error ? error.message : String(error));
      for (const model of syncedModels) {
        if (!model.isDisposed()) monaco.editor.setModelLanguage(model, VUE_SFC_LANGUAGE_ID);
      }
    });
  }
  return model;
}

/** 编辑器销毁时把 model 移出同步范围（model 本身由调用方释放） */
export function detachVolarModel(model: monaco.editor.ITextModel | null): void {
  if (model) syncedModels.delete(model);
}
