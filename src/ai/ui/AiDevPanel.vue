<template>
  <el-drawer
    :model-value="visible"
    :title="drawerTitle"
    size="640px"
    :close-on-click-modal="false"
    destroy-on-close
    @update:model-value="onVisibleChange"
  >
    <div class="ai-dev">
      <div class="ai-dev__toolbar">
        <span class="ai-dev__scene">{{ sceneTitle }}</span>
        <span class="ai-dev__spacer" />
        <span class="ai-dev__toolbar-label">模型</span>
        <AiModelSelect v-model="modelId" :disabled="running" />
        <el-tooltip content="新对话" placement="bottom" :enterable="false">
          <el-button
            class="ai-dev__history-btn"
            text
            circle
            :disabled="running || replaying"
            @click="startNewConversation"
          >
            <el-icon><Plus /></el-icon>
          </el-button>
        </el-tooltip>
        <el-tooltip content="历史记录" placement="bottom" :enterable="false">
          <el-button
            class="ai-dev__history-btn"
            text
            circle
            :disabled="running || !bizId"
            @click="openHistory"
          >
            <el-icon><Clock /></el-icon>
          </el-button>
        </el-tooltip>
      </div>

      <el-alert
        v-if="sceneUnregistered"
        type="error"
        :closable="false"
        show-icon
        title="场景未在前端注册"
      >
        <div class="ai-dev__scene-missing">
          <span>场景「{{ sceneKey }}」尚未在代码中注册，无法发起生成。</span>
        </div>
      </el-alert>
      <el-alert
        v-else-if="sceneMissing"
        type="warning"
        :closable="false"
        show-icon
        title="未找到场景配置"
      >
        <div class="ai-dev__scene-missing">
          <span>该场景尚未配置默认模型，无法开始生成；也可以在「AI 场景管理」中新建该场景的配置。</span>
          <el-button size="small" type="primary" plain :disabled="!modelId" @click="initScene">用当前模型初始化</el-button>
        </div>
      </el-alert>
      <el-alert
        v-else-if="sceneDisabled"
        type="warning"
        :closable="false"
        show-icon
        title="场景已停用"
      >
        <div class="ai-dev__scene-missing">
          <span>该场景已在「AI 场景管理」中停用，无法发起生成；启用后重新打开面板即可。</span>
        </div>
      </el-alert>

      <el-alert
        v-if="policyWarnings.length"
        type="warning"
        :closable="false"
        show-icon
        title="场景策略已降级"
      >
        <ul class="ai-dev__policy-warnings">
          <li v-for="(warning, index) in policyWarnings" :key="index">{{ warning }}</li>
        </ul>
      </el-alert>

      <div v-if="lastInterrupted && !steps.length" class="ai-dev__resume">
        <el-icon><Clock /></el-icon>
        <span>{{ resumeText(lastInterrupted) }}</span>
        <el-button link type="primary" @click="loadInterrupted">查看步骤</el-button>
        <el-button link type="primary" @click="continueRun(lastInterrupted)">继续</el-button>
        <el-button v-if="lastInterrupted.status === 'RUNNING'" link type="danger" @click="terminateRun(lastInterrupted)">
          终止
        </el-button>
      </div>

      <AiBudgetMeter
        :steps="steps.length"
        :max-steps="budgetMaxSteps"
        :exact-input="exactInput"
        :exact-output="exactOutput"
        :max-tokens="budgetMaxTokens"
        :estimated-context="contextTokens"
        :context-window="contextWindow"
        :context-ratio="contextRatio"
        :breakdown="contextBreakdown"
      />

      <div ref="streamRef" class="ai-dev__stream">
        <div v-if="currentPrompt" class="ai-dev__prompt">
          <div class="ai-dev__prompt-label">需求</div>
          <div class="ai-dev__prompt-text">{{ currentPrompt }}</div>
        </div>
        <AiStepTimeline
          :steps="steps"
          :rounds="rounds"
          :running="running"
          :run-titles="runTitles"
          @locate="locateIssue"
          @repair="repairFromValidate"
          @retry="retryStep"
        />
        <div v-if="errorText" class="ai-dev__error">
          <el-icon><WarningFilled /></el-icon>
          <span>{{ errorText }}</span>
        </div>
      </div>

      <div class="ai-dev__input">
        <div v-if="sceneScope" class="ai-dev__scope">
          <span class="ai-dev__scope-label">{{ sceneScope.label }}</span>
          <el-select
            v-model="scopeValue"
            class="ai-dev__scope-select"
            size="small"
            clearable
            filterable
            :loading="scopeLoading"
            :disabled="running || replaying"
            placeholder="不预选（由 AI 现场查询）"
          >
            <el-option v-for="item in scopeOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div v-if="props.quickActions?.length" class="ai-dev__quick">
          <span class="ai-dev__quick-label">快捷操作</span>
          <el-button
            v-for="action in props.quickActions"
            :key="action.label"
            size="small"
            plain
            :disabled="running || replaying"
            @click="applyQuickAction(action)"
          >
            {{ action.label }}
          </el-button>
        </div>
        <el-input
          v-model="requirement"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 6 }"
          resize="none"
          :disabled="running"
          placeholder="描述希望生成或修改的内容（Enter 发送，Shift+Enter 换行）"
          @keydown="onKeydown"
        />
        <div class="ai-dev__actions">
          <span class="ai-dev__status" :class="`is-${phase.toLowerCase()}`">
            {{ statusText }}
            <span v-if="linkHint" class="ai-dev__link" :class="{ 'is-error': linkState === 'closed' }">{{ linkHint }}</span>
          </span>
          <el-tooltip
            v-if="hasApplyable && !running && applyBlockedReason"
            :content="applyBlockedReason"
            placement="top"
            :enterable="false"
          >
            <span class="ai-dev__apply-blocked">
              <el-button type="success" plain disabled>应用改动到草稿</el-button>
            </span>
          </el-tooltip>
          <el-button
            v-else-if="hasApplyable && !running"
            type="success"
            plain
            :disabled="applied || applying"
            :loading="applying"
            @click="onApply"
          >
            {{ applied ? `已应用到${applyTargetText}` : `应用改动到${applyTargetText}` }}
          </el-button>
          <el-button v-if="running" type="danger" plain @click="stop">停止</el-button>
          <el-button v-else type="primary" :disabled="!requirement.trim()" @click="send">生成</el-button>
        </div>
      </div>
    </div>

    <el-dialog v-model="historyVisible" title="生成记录" width="880px" append-to-body>
      <ProTable
        v-loading="historyLoading"
        class="ai-dev__history-table"
        :columns="historyColumns"
        :data="historyRuns"
        :pagination="false"
        :tool-button="false"
        :show-search="false"
        size="small"
        height="360"
      >
        <template #status="{ row }">
          <div class="ai-dev__run-status">
            <el-tag size="small" :type="runStatusType(row.status)">{{ runStatusLabel(row.status) }}</el-tag>
            <el-tooltip
              v-if="row.status === 'RUNNING' && row.stale"
              content="长时间无活动，任务可能已失效"
              placement="top"
              :enterable="false"
            >
              <el-tag size="small" type="info" effect="plain">疑似失效</el-tag>
            </el-tooltip>
          </div>
        </template>
        <template #token="{ row }">{{ (row.inputTokens ?? 0) + (row.outputTokens ?? 0) }}</template>
        <template #startedAt="{ row }">{{ formatTime(row.startedAt) }}</template>
        <template #operation="{ row }">
          <el-tooltip content="查看步骤" placement="top" :enterable="false">
            <el-button text circle @click="viewRun(row)">
              <el-icon><View /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip content="继续修改" placement="top" :enterable="false">
            <el-button text circle @click="continueRun(row)">
              <el-icon><EditPen /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip v-if="row.status === 'RUNNING'" content="终止运行" placement="top" :enterable="false">
            <el-button text circle @click="terminateRun(row)">
              <el-icon><CircleClose /></el-icon>
            </el-button>
          </el-tooltip>
        </template>
        <template #pagination>
          <div class="ai-dev__history-foot">
            <el-pagination
              v-model:current-page="historyPage"
              :page-size="historyPageSize"
              :total="historyTotal"
              layout="total, prev, pager, next"
              small
              background
              @current-change="loadHistory"
            />
            <span class="ai-dev__spacer" />
            <el-button type="danger" plain :disabled="!historyRuns.length" @click="clearHistory">清空记录</el-button>
          </div>
        </template>
      </ProTable>
    </el-dialog>
  </el-drawer>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus } from "@element-plus/icons-vue";
import { getEnv } from "@/config/env";
import { getAppVersionNumber } from "@/config/appInfo";
import { fingerprintId } from "@/utils/fingerprintUtil";
import {
  aiGenApi,
  type AiRunItem,
  type AiRunStepItem,
  type AiRunStepSave,
  type AiSceneConfig
} from "@/ai/api";
import { aiModelApi } from "@/api/modules/system/ai";
import { buildContinuationContext, buildContinuationPrompt, buildRepairPrompt, buildRetryPrompt } from "@/ai/core/diagnosis";
import { FAILURE_LABELS } from "@/ai/core/failure";
import { getScene } from "@/ai/core/registry";
import { runAiLoop } from "@/ai/core/loop";
import { DEFAULT_TIMEOUTS } from "@/ai/core/timeouts";
import { parseScenePolicy, resolveScenePolicy } from "@/ai/core/policy";
import type {
  AiActivityState,
  AiContextBreakdown,
  AiLoopResult,
  AiRunStatus,
  AiStep,
  AiValidateItem,
  AiWorkspace
} from "@/ai/core/types";
import { proxyModelClient } from "@/ai/transport/proxyClient";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import AiBudgetMeter from "./AiBudgetMeter.vue";
import AiModelSelect from "./AiModelSelect.vue";
import AiStepTimeline from "./AiStepTimeline.vue";
import { type AiRoundView, bindRoundIndexes, createRound, roundsFromSteps } from "./roundView";

defineOptions({ name: "AiDevPanel" });

const props = defineProps<{
  /** 是否显示面板 */
  visible: boolean;
  /** 场景键（须与后端 sys_ai_scene.sceneKey 一致） */
  sceneKey: string;
  /** 业务类型（与业务对象 id 配合定位生成对象） */
  bizType: string;
  /** 业务对象 id */
  bizId: string;
  /** 面板标题 */
  title?: string;
  /** 场景自定义参数（如读取源码/元数据的 getter） */
  params?: Record<string, unknown>;
  /** 输入区上方的快捷动作：点击后把 prompt 填入输入框，由用户确认后再发送 */
  quickActions?: Array<{ label: string; prompt: string }>;
  /** 应用按钮文案的目标词：草稿（默认）/ 画布 等 */
  applyTarget?: string;
}>();

const emit = defineEmits<{
  "update:visible": [value: boolean];
  finished: [result: AiLoopResult];
  /** 将生成结果应用到业务对象（挂载方负责写入与即时落库）：载荷是回调，挂载方完成后调用它告知成败 */
  apply: [(ok: boolean) => void];
}>();

/** 应用目标词：业务视图等没有草稿概念的场景传「画布」 */
const applyTargetText = computed(() => props.applyTarget || "草稿");

/** 运行阶段 */
type RunPhase = AiRunStatus | "IDLE";

const phase = ref<RunPhase>("IDLE");
/** 是否只读回放历史记录：回放不进入本地运行态，避免停止与卸载上报作用到历史记录 */
const replaying = ref(false);
const linkState = ref<"idle" | "open" | "closed">("idle");
const lastFrameAt = ref(0);
const nowTick = ref(Date.now());
const modelId = ref("");
const requirement = ref("");
const currentPrompt = ref("");
const steps = ref<AiStep[]>([]);
/**
 * 模型输出轮次：text/reasoning 为流式缓冲，renderText/reasoningRender 为节流后的渲染文本。
 * 通过 MODEL 步骤的 roundIndex 与之对应，正文与思考随步骤位置渲染；回放时由步骤载荷重建。
 */
const rounds = ref<AiRoundView[]>([]);
/** 当前生成轮次序号（多轮增量：同一面板内每次发起 +1，用于时间线分组） */
const activeRunNo = ref(0);
/** 本面板会话的各轮需求（时间线分隔条展示需求摘要） */
const sessionRounds = ref<{ runNo: number; prompt: string }[]>([]);
/** 最近一轮运行：未手动指定续跑时自动作为父任务并补充上下文 */
const lastRunId = ref<string | null>(null);
const lastPrompt = ref("");
const lastRunSteps = ref<AiStep[]>([]);
const errorText = ref("");
const runId = ref("");
const exactInput = ref(0);
const exactOutput = ref(0);
const contextTokens = ref(0);
/** 上下文分段构成（内核最近一次测量结果，估算值） */
const contextBreakdown = ref<AiContextBreakdown | null>(null);
const sceneConfig = ref<AiSceneConfig | null>(null);
const lastInterrupted = ref<AiRunItem | null>(null);
/** 续跑时作为父任务的运行记录 id（下一次生成带上，形成轮次链） */
const continuationParentId = ref<string | null>(null);
const sceneMissing = ref(false);
const sceneDisabled = ref(false);
/** 疑似卡住阈值：连接正常且连续三个心跳周期无任何事件（心跳周期随策略覆盖） */
const stuckMs = ref(DEFAULT_TIMEOUTS.heartbeatMs * 3);
/** 场景策略解析告警（非法键已降级为默认值，不阻断运行） */
const policyWarnings = ref<string[]>([]);
const budgetMaxSteps = ref(1000);
const budgetMaxTokens = ref<number | null>(null);
const contextWindow = ref<number | null>(null);
const streamRef = ref<HTMLElement>();
const applied = ref(false);
/** 应用进行中：挂载方保存失败时要能恢复按钮 */
const applying = ref(false);
const pendingSteps = new Map<number, AiRunStepSave>();
const historyVisible = ref(false);
const historyLoading = ref(false);
const historyRuns = ref<AiRunItem[]>([]);
const historyPage = ref(1);
const historyPageSize = 10;
const historyTotal = ref(0);

/** 生成记录列配置：状态列留出「疑似失效」标签、操作列留足三个图标按钮的宽度，避免换行 */
const historyColumns: ColumnProps<AiRunItem>[] = [
  { prop: "prompt", label: "需求", minWidth: 160 },
  { prop: "modelName", label: "模型", width: 100 },
  { prop: "status", label: "状态", width: 120, align: "center" },
  { prop: "stepCount", label: "步数", width: 60, align: "right" },
  { prop: "token", label: "Token", width: 84, align: "right" },
  { prop: "startedAt", label: "开始时间", width: 140 },
  { prop: "operation", label: "操作", width: 150, fixed: "right", align: "center" }
];

/** 运行状态展示口径 */
const RUN_STATUS_META: Record<AiRunStatus, { label: string; type: "success" | "info" | "warning" | "danger" }> = {
  RUNNING: { label: "进行中", type: "info" },
  SUCCEEDED: { label: "已完成", type: "success" },
  FAILED: { label: "已失败", type: "danger" },
  INTERRUPTED: { label: "已中断", type: "warning" },
  TIMEOUT: { label: "已超时", type: "warning" }
};

let controller: AbortController | null = null;
/** 当前运行的场景工作副本：校验条目定位到源码/画布节点时使用 */
let workspaceRef: AiWorkspace | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let roundRenderTimer: ReturnType<typeof setTimeout> | null = null;
let finishReported = false;

const running = computed(() => phase.value === "RUNNING" && !replaying.value);
/** 场景未在前端注册（代码层缺失，配置无法补救） */
const sceneUnregistered = computed(() => !getScene(props.sceneKey));
/** 当前轮次步骤（应用门禁与产物判定都只看当前轮） */
const currentRoundSteps = computed(() =>
  steps.value.filter(step => (step.runNo ?? activeRunNo.value) === activeRunNo.value)
);
/** 是否有可应用到业务对象的产物（只看当前轮：历史轮次的产物已应用或已过期） */
const hasApplyable = computed(() =>
  currentRoundSteps.value.some(step => (step.payload as { applyable?: boolean } | null | undefined)?.applyable === true)
);
/** 最近一次校验步骤：应用前必须通过，且不能早于最后一次改动 */
const latestValidateStep = computed(() =>
  [...currentRoundSteps.value].reverse().find(step => step.kind === "VALIDATE")
);
/** 最近一次可应用的改动步骤 */
const latestApplyableStep = computed(() =>
  [...currentRoundSteps.value]
    .reverse()
    .find(step => (step.payload as { applyable?: boolean } | null | undefined)?.applyable === true)
);
/** 应用门禁原因（空串表示当前可应用）：改动后必须先跑一次通过的四档校验 */
const applyBlockedReason = computed(() => {
  if (!hasApplyable.value || running.value) return "";
  const validateStep = latestValidateStep.value;
  if (!validateStep) return "需先通过四档校验";
  if (validateStep.status !== "SUCCEEDED") return "最近一次校验未通过，请先修正后重新校验";
  const patchStep = latestApplyableStep.value;
  if (patchStep && patchStep.seq > validateStep.seq) return "校验之后又改动过内容，请重新校验";
  return "";
});
const canApply = computed(() => hasApplyable.value && !applyBlockedReason.value);
/** 轮次分隔条标题：各轮需求摘要（超长截断，完整需求由悬停提示展示） */
const runTitles = computed<Record<number, string>>(() => {
  const titles: Record<number, string> = {};
  sessionRounds.value.forEach(item => {
    const prompt = item.prompt.trim();
    if (prompt) {
      titles[item.runNo] = prompt.length > 40 ? `${prompt.slice(0, 40)}…` : prompt;
    }
  });
  return titles;
});
const idleMs = computed(() => (lastFrameAt.value ? Math.max(0, nowTick.value - lastFrameAt.value) : 0));
/** 工具/校验执行期间没有上游事件属正常，不参与疑似卡住判定 */
const toolRunning = computed(() => steps.value.some(step => step.status === "RUNNING" && step.kind !== "MODEL"));
const linkHint = computed(() => {
  if (!running.value) return "";
  if (linkState.value === "closed") return "连接中断";
  if (toolRunning.value) return "";
  if (idleMs.value >= stuckMs.value) return `疑似卡住：${Math.round(idleMs.value / 1000)} 秒无响应`;
  return "";
});
const drawerTitle = computed(() => (props.title ? `${props.title} · AI 生成` : "AI 生成"));
const sceneTitle = computed(() => sceneConfig.value?.name ?? props.sceneKey);
/** 场景声明的范围预选（如 dyPage 的目标业务）：仅声明了 scope 的场景才出现选择器 */
const sceneScope = computed(() => getScene(props.sceneKey)?.scope);
/** 预选值（空串表示不预选，由模型现场调用 queryOptions 查询） */
const scopeValue = ref("");
const scopeOptions = ref<Array<{ label: string; value: string }>>([]);
const scopeLoading = ref(false);
/** 已预选项的文案（注入系统提示词用） */
const scopeSelectedOption = computed(() => scopeOptions.value.find(item => item.value === scopeValue.value));

/** 加载范围候选：失败静默降级为空清单，不阻断生成 */
async function loadScopeOptions() {
  const scope = sceneScope.value;
  if (!scope) return;
  scopeLoading.value = true;
  try {
    scopeOptions.value = await scope.options();
  } catch {
    scopeOptions.value = [];
  } finally {
    scopeLoading.value = false;
  }
}
const contextRatio = computed(() =>
  contextWindow.value ? Math.min(1, contextTokens.value / contextWindow.value) : null
);
const statusText = computed(() => {
  switch (phase.value) {
    case "RUNNING":
      return "生成中…";
    case "SUCCEEDED":
      return "已完成";
    case "INTERRUPTED":
      return "已中断";
    case "TIMEOUT":
      return "已超时";
    case "FAILED":
      return "已失败";
    default:
      return "待开始";
  }
});

watch(
  () => props.visible,
  async visible => {
    if (!visible) return;
    await loadScene();
    await loadScopeOptions();
    // 生成中重开面板不查上次中断，避免步骤尚未落盘时误显示续接条
    if (!running.value) {
      await loadLastInterrupted();
    }
    await nextTick();
    await scrollToBottom();
  }
);

/** 页面卸载类事件：多次触发由 finishReported 保证只上报一次 */
function handlePageLeave() {
  void reportInterrupted();
}

onMounted(() => {
  window.addEventListener("pagehide", handlePageLeave);
  window.addEventListener("beforeunload", handlePageLeave);
});

onBeforeUnmount(() => {
  window.removeEventListener("pagehide", handlePageLeave);
  window.removeEventListener("beforeunload", handlePageLeave);
  stopTick();
  if (roundRenderTimer) {
    clearTimeout(roundRenderTimer);
    roundRenderTimer = null;
  }
  if (running.value) {
    controller?.abort();
    void reportInterrupted();
  }
});

/** 抽屉显隐：关闭时生成继续在后台运行，仅提示用户可重新打开查看 */
function onVisibleChange(value: boolean) {
  if (!value && running.value) {
    ElMessage.info("生成已在后台继续，重新打开面板可查看进度");
  }
  emit("update:visible", value);
}

/** 加载场景配置（默认模型、预算、系统提示词） */
async function loadScene() {
  try {
    const { data } = await aiGenApi().sceneList({ pageNum: 1, pageSize: 100, sceneKey: props.sceneKey });
    const matched = (data?.data ?? []).find(item => item.sceneKey === props.sceneKey) ?? null;
    sceneConfig.value = matched;
    sceneMissing.value = !matched;
    sceneDisabled.value = matched?.enabled === false;
    if (matched) {
      if (!modelId.value) {
        modelId.value = matched.modelId;
      }
      budgetMaxSteps.value = matched.maxSteps ?? 1000;
      budgetMaxTokens.value = matched.maxTokensPerRun ?? null;
      if (!sceneDisabled.value) {
        await syncScenePrompt(matched);
      }
    } else {
      await ensureDefaultModel();
    }
  } catch {
    sceneMissing.value = true;
    sceneDisabled.value = false;
    await ensureDefaultModel();
  }
}

/**
 * 库中提示词落后于场景声明版本时自动刷新。
 * 只处理带【key@n】标记的提示词（空提示词也刷新）；用户完全自定义、不含标记的提示词不覆盖。
 */
async function syncScenePrompt(matched: AiSceneConfig) {
  const scene = getScene(props.sceneKey);
  if (!scene?.describe || !scene.promptVersion || !matched.id) return;
  // 用详情整份配置回写，避免列表项缺字段在更新时被清空
  let full = matched;
  try {
    const { data } = await aiGenApi().sceneGet(matched.id);
    const detail = data as AiSceneConfig | undefined;
    if (detail) full = { ...matched, ...detail };
  } catch {
    return;
  }
  if (full.systemPrompt === undefined) return;
  const current = full.systemPrompt ?? "";
  const marker = `【${props.sceneKey}@`;
  const expected = `【${props.sceneKey}@${scene.promptVersion}】`;
  if (current && !current.includes(marker)) return;
  if (current.includes(expected)) return;
  const prompt = scene.describe();
  try {
    await aiGenApi().sceneUpdate({ ...full, systemPrompt: prompt });
  } catch {
    // 刷新失败不阻断场景加载，沿用库中现有提示词
    return;
  }
  full.systemPrompt = prompt;
  ElMessage.success("场景提示词已更新到最新版本");
}

/** 场景缺失时预选一个可用模型，避免「一键初始化」因模型为空而无法点击 */
async function ensureDefaultModel() {
  if (modelId.value) return;
  try {
    const { data } = await aiModelApi().getList({ pageNum: 1, pageSize: 50, type: "DIALOG", enabled: true });
    const first = (data?.data ?? []).find(model => model.supportTools === true);
    if (first?.id) {
      modelId.value = first.id;
    }
  } catch {
    // 全局拦截器已提示
  }
}

/** 场景缺失时的最小初始化（M1 调试通道；场景管理页上线后移除） */
async function initScene() {
  if (!modelId.value) {
    ElMessage.warning("请先选择模型");
    return;
  }
  const scene = getScene(props.sceneKey);
  try {
    await aiGenApi().sceneAdd({
      sceneKey: props.sceneKey,
      name: scene?.title ?? props.sceneKey,
      modelId: modelId.value,
      maxSteps: 1000,
      enabled: true,
      ...(scene?.describe?.() ? { systemPrompt: scene.describe() } : {})
    });
    ElMessage.success("场景已初始化");
    await loadScene();
  } catch {
    // 全局拦截器已提示
  }
}

/** 查询该业务对象最近一次未正常结束的运行（含仍在运行中的记录，便于终止与续跑） */
async function loadLastInterrupted() {
  if (!props.bizId) return;
  try {
    const { data } = await aiGenApi().lastInterrupted({
      sceneKey: props.sceneKey,
      bizType: props.bizType,
      bizId: props.bizId,
      includeRunning: true
    });
    lastInterrupted.value = data ?? null;
  } catch {
    lastInterrupted.value = null;
  }
}

/** 加载上次中断运行的步骤（只读回放） */
async function loadInterrupted() {
  if (!lastInterrupted.value) return;
  await replayRun(lastInterrupted.value.id);
}

/** 只读回放历史任务（正文与思考由步骤载荷重建，与实时渲染同构） */
async function replayRun(id: string) {
  const { data } = await aiGenApi().getRun(id);
  if (!data) return;
  resetRun();
  replaying.value = true;
  steps.value = (data.steps ?? []).map(step => ({ ...toUiStep(step), runNo: 1 }));
  bindRoundIndexes(steps.value);
  rounds.value = roundsFromSteps(steps.value);
  activeRunNo.value = steps.value.length ? 1 : 0;
  sessionRounds.value = steps.value.length ? [{ runNo: 1, prompt: data.prompt ?? "" }] : [];
  currentPrompt.value = data.prompt ?? "";
  exactInput.value = data.inputTokens ?? 0;
  exactOutput.value = data.outputTokens ?? 0;
  phase.value = data.status;
  await scrollToBottom();
}

/** 打开历史记录并加载当前业务对象的全部生成任务 */
function openHistory() {
  historyVisible.value = true;
  historyPage.value = 1;
  void loadHistory();
}

async function loadHistory() {
  if (!props.bizId) return;
  historyLoading.value = true;
  try {
    const { data } = await aiGenApi().listRuns({
      pageNum: historyPage.value,
      pageSize: historyPageSize,
      sceneKey: props.sceneKey,
      bizType: props.bizType,
      bizId: props.bizId,
      sortParam: { prop: "startedAt", asc: false }
    });
    historyRuns.value = data?.data ?? [];
    historyTotal.value = data?.total ?? 0;
  } finally {
    historyLoading.value = false;
  }
}

function runStatusLabel(status: AiRunStatus) {
  return RUN_STATUS_META[status]?.label ?? status;
}

function runStatusType(status: AiRunStatus) {
  return RUN_STATUS_META[status]?.type ?? "info";
}

function formatTime(value?: string) {
  return value ? value.replace("T", " ").slice(0, 19) : "";
}

/** 查看历史任务步骤（关闭对话框后回放到主时间线） */
async function viewRun(row: unknown) {
  historyVisible.value = false;
  await replayRun((row as AiRunItem).id);
}

/** 带回该次任务的需求与已落库步骤，在当前工作副本上继续修改（不自动重跑） */
async function continueRun(row: unknown) {
  const run = row as AiRunItem;
  let uiSteps: AiStep[] = [];
  try {
    const { data } = await aiGenApi().getRun(run.id);
    uiSteps = (data?.steps ?? []).map(toUiStep);
  } catch {
    //详情取不到时只回填需求原文，仍可续跑
  }
  requirement.value = buildContinuationPrompt(run.prompt ?? "", uiSteps);
  continuationParentId.value = run.id;
  historyVisible.value = false;
  ElMessage.success("已填入续跑需求，确认后点「生成」发起");
}

/** 未正常结束记录的提示文案：运行中被刷新与疑似失效分别说明 */
function resumeText(row: AiRunItem): string {
  const count = row.stepCount ?? 0;
  if (row.status !== "RUNNING") {
    return `上次生成于第 ${count} 步被中断`;
  }
  return row.stale ? `上次运行长时间无活动，疑似已失效，已保留 ${count} 步` : `上次运行未正常结束，已保留 ${count} 步`;
}

/** 终止遗留的运行中记录（历史记录与续跑提示条共用） */
async function terminateRun(row: unknown) {
  const run = row as AiRunItem;
  try {
    await ElMessageBox.confirm("将把该次运行标记为中断，已产生的步骤仍会保留。", "终止运行", {
      type: "warning",
      confirmButtonText: "终止",
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  try {
    await aiGenApi().finishRun({
      runId: run.id,
      status: "INTERRUPTED",
      stepCount: run.stepCount ?? 0,
      inputTokens: run.inputTokens ?? 0,
      outputTokens: run.outputTokens ?? 0,
      errorMessage: "用户手动终止"
    });
  } catch {
    return;
  }
  ElMessage.success("已终止该次运行");
  if (lastInterrupted.value?.id === run.id) {
    lastInterrupted.value = { ...lastInterrupted.value, status: "INTERRUPTED", stale: false };
  }
  if (historyVisible.value) {
    await loadHistory();
  }
}

/** 清空该业务对象的全部生成记录（含步骤） */
async function clearHistory() {
  try {
    await ElMessageBox.confirm(`将清空「${sceneTitle.value}」在该业务对象上的全部生成记录（含步骤），清空后不可恢复。`, "清空记录", {
      type: "warning",
      confirmButtonText: "清空",
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  const { data } = await aiGenApi().deleteRunsByBiz({
    sceneKey: props.sceneKey,
    bizType: props.bizType,
    bizId: props.bizId
  });
  ElMessage.success(`已清空 ${data ?? 0} 条生成记录`);
  lastInterrupted.value = null;
  historyPage.value = 1;
  await loadHistory();
}

/** 步骤入库项转时间线步骤 */
function toUiStep(item: AiRunStepItem): AiStep {
  return {
    seq: item.seq,
    kind: item.kind,
    title: item.title ?? "",
    status: item.status ?? "SUCCEEDED",
    ...(item.name ? { name: item.name } : {}),
    ...(item.summary ? { summary: item.summary } : {}),
    ...(item.payload ? { payload: parsePayload(item.payload) } : {}),
    ...(item.durationMs != null ? { durationMs: item.durationMs } : {}),
    ...(item.inputTokens != null ? { inputTokens: item.inputTokens } : {}),
    ...(item.outputTokens != null ? { outputTokens: item.outputTokens } : {}),
    ...(item.errorMessage ? { errorMessage: item.errorMessage } : {}),
    ...(item.content ? { content: item.content } : {}),
    ...(item.reasoning ? { reasoning: item.reasoning } : {}),
    ...(item.inputPayload !== undefined ? { input: parsePayload(item.inputPayload) } : {})
  };
}

function parsePayload(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return payload;
  }
}

/** 快捷动作只回填需求文本，避免误触直接发起生成 */
function applyQuickAction(action: { label: string; prompt: string }) {
  requirement.value = action.prompt;
}

/** 发起一次生成 */
async function send() {
  const prompt = requirement.value.trim();
  if (!prompt || running.value) return;
  if (!modelId.value) {
    ElMessage.warning("请先选择对话模型");
    return;
  }
  const scene = getScene(props.sceneKey);
  if (!scene) {
    ElMessage.error(`场景「${props.sceneKey}」未在前端注册`);
    return;
  }
  if (sceneMissing.value) {
    ElMessage.warning("请先配置并启用该场景");
    return;
  }
  if (sceneDisabled.value) {
    ElMessage.warning("该场景已停用，请先在「AI 场景管理」中启用");
    return;
  }

  // 续跑关系在重置运行态之前取出：手动续跑（历史记录）优先，其次自动续接本面板上一轮
  const manualParentId = continuationParentId.value;
  const autoContinue = !manualParentId && !!lastRunId.value && lastRunSteps.value.length > 0;
  const parentRunId = manualParentId ?? (autoContinue ? lastRunId.value : null);
  // 自动续接只补「上一轮需求要点 + 最终校验结论」，不重放全量消息（工作副本已是最新）
  const loopRequirement = autoContinue
    ? `${buildContinuationContext(lastPrompt.value, lastRunSteps.value)}\n${prompt}`
    : prompt;
  //范围预选：选中值进入场景参数（工具侧作为缺省 businessId），并把约束追加到系统提示词
  const loopParams: Record<string, unknown> = { ...(props.params ?? {}) };
  if (scopeValue.value) loopParams.scopeBusinessId = scopeValue.value;
  const scopeHint =
    scopeValue.value && sceneScope.value?.hint
      ? sceneScope.value.hint(scopeSelectedOption.value?.label ?? scopeValue.value, scopeValue.value)
      : "";
  let startedRunId = "";
  beginNewRound();
  currentPrompt.value = prompt;
  requirement.value = "";
  phase.value = "RUNNING";
  linkState.value = "idle";
  lastFrameAt.value = Date.now();
  startTick();
  controller = new AbortController();
  try {
    const { data: start } = await aiGenApi().createRun({
      sceneKey: props.sceneKey,
      bizType: props.bizType,
      bizId: props.bizId,
      prompt,
      modelId: modelId.value,
      ...(parentRunId ? { parentRunId } : {})
    });
    startedRunId = start.runId;
    runId.value = start.runId;
    continuationParentId.value = null;
    sessionRounds.value.push({ runNo: activeRunNo.value, prompt });
    const policy = resolveScenePolicy(start);
    // 压缩策略：全局默认 → 场景建议 → 库中显式配置（库配置永远最高优先级，不擅自覆盖）
    const sceneDefaults = getScene(props.sceneKey)?.defaultCompaction;
    const explicitCompaction = parseScenePolicy(start.policyJson).value.compaction ?? {};
    const compaction = { ...policy.compaction, ...(sceneDefaults ?? {}), ...explicitCompaction };
    budgetMaxSteps.value = policy.budget.maxSteps;
    budgetMaxTokens.value = policy.budget.maxTokens ?? null;
    contextWindow.value = policy.budget.contextWindow ?? null;
    policyWarnings.value = [...policy.warnings, ...buildCompactionWarnings(sceneDefaults, explicitCompaction)];
    stuckMs.value = policy.timeouts.heartbeatMs * policy.stuckFactor;

    const result = await runAiLoop({
      scene,
      model: proxyModelClient,
      modelId: modelId.value,
      runId: start.runId,
      bizId: props.bizId,
      requirement: loopRequirement,
      ...(scopeHint ? { systemPrompt: [start.systemPrompt, scopeHint].filter(Boolean).join("\n\n") } : start.systemPrompt ? { systemPrompt: start.systemPrompt } : {}),
      ...(start.toolWhitelist ? { toolWhitelist: start.toolWhitelist } : {}),
      budget: policy.budget,
      timeouts: policy.timeouts,
      compaction,
      ...(Object.keys(loopParams).length ? { params: loopParams } : {}),
      signal: controller.signal,
      onStep: handleStep,
      onDelta: handleDelta,
      onReasoning: handleReasoning,
      onActivity: handleActivity,
      onWorkspace: workspace => {
        workspaceRef = workspace;
      }
    });

    phase.value = result.status;
    if (result.status === "INTERRUPTED") {
      errorText.value = "已中断，已产生的步骤已保留";
    } else if (result.status !== "SUCCEEDED") {
      const label = result.failCategory ? FAILURE_LABELS[result.failCategory] : "";
      errorText.value = `${label ? `【${label}】` : ""}${result.errorMessage || "生成失败"}`;
    }

    await flushSteps();
    //页面卸载兜底可能已通过 keepalive 上报中断，这里避免重复结束同一任务
    if (!finishReported) {
      finishReported = true;
      await aiGenApi().finishRun({
        runId: start.runId,
        status: result.status === "RUNNING" ? "INTERRUPTED" : result.status,
        stepCount: result.stepCount,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        ...(result.failCategory ? { failCategory: result.failCategory } : {}),
        ...(result.errorMessage ? { errorMessage: result.errorMessage } : {})
      });
    }
    emit("finished", result);
  } catch (error) {
    phase.value = "FAILED";
    errorText.value = error instanceof Error ? error.message : "生成启动失败";
  } finally {
    controller = null;
    stopTick();
    flushRoundRender();
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    // 记录本面板最近一轮：下一次未手动续跑时自动作为父任务并补充上下文
    if (startedRunId) {
      lastRunId.value = startedRunId;
      lastPrompt.value = prompt;
      lastRunSteps.value = steps.value
        .filter(step => step.runNo === activeRunNo.value)
        .map(step => ({ ...step }));
    }
  }
}

/** 校验条目点击定位：场景实现 locate 时跳转源码/选中画布节点，未实现则忽略 */
function locateIssue(path: string) {
  workspaceRef?.locate?.(path);
}

/** 一键修复：把未通过的校验条目整理成需求直接发起新一轮 */
function repairFromValidate(items: AiValidateItem[]) {
  if (running.value) return;
  const prompt = buildRepairPrompt(items);
  if (!prompt) return;
  requirement.value = prompt;
  void send();
}

/** 单步重试：以失败步骤的入参与错误为上下文发起最小续跑 */
function retryStep(step: AiStep) {
  if (running.value) return;
  requirement.value = buildRetryPrompt(step);
  void send();
}

/** 连接状态与最后事件时间分开维护：断网只标记连接中断，不进疑似卡住 */
function handleActivity(state: AiActivityState) {
  if (state === "open" || state === "frame") {
    linkState.value = "open";
    lastFrameAt.value = Date.now();
  } else if (state === "done") {
    linkState.value = "idle";
  } else {
    linkState.value = "closed";
  }
}

function startTick() {
  stopTick();
  nowTick.value = Date.now();
  tickTimer = setInterval(() => {
    nowTick.value = Date.now();
  }, 1000);
}

function stopTick() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

/** 停止当前生成（内核返回 INTERRUPTED，已产生的步骤全部保留） */
function stop() {
  if (!running.value) return;
  controller?.abort();
}

/** 应用改动：只发事件，写入与落库由挂载方完成（避免通用层感知场景）；失败不置已应用，按钮可重试 */
async function onApply() {
  if (applied.value || running.value || applying.value || !canApply.value) return;
  applying.value = true;
  await new Promise<void>(resolve => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      applying.value = false;
      if (ok) applied.value = true;
      resolve();
    };
    emit("apply", finish);
    // 兜底：挂载方未回调时按成功收尾，避免按钮永久停在「应用中」
    setTimeout(() => finish(true), 10000);
  });
}

/**
 * 场景建议压缩策略与库中显式配置的差异提示
 * <p>库配置优先（不擅自改库）；低于建议值时提示用户到场景管理页调整，避免组件详情被过早折叠。</p>
 *
 * @param defaults 场景注册的建议值
 * @param explicit 库中 policyJson 的显式配置
 * @returns 提示文案（无差异时为空数组）
 */
function buildCompactionWarnings(
  defaults: { keepRecent?: number; headChars?: number } | undefined,
  explicit: { keepRecent?: number; headChars?: number }
): string[] {
  if (!defaults) return [];
  const lower: string[] = [];
  if (defaults.keepRecent !== undefined && explicit.keepRecent !== undefined && explicit.keepRecent < defaults.keepRecent) {
    lower.push(`keepRecent=${explicit.keepRecent}（建议 ≥ ${defaults.keepRecent}）`);
  }
  if (defaults.headChars !== undefined && explicit.headChars !== undefined && explicit.headChars < defaults.headChars) {
    lower.push(`headChars=${explicit.headChars}（建议 ≥ ${defaults.headChars}）`);
  }
  if (!lower.length) return [];
  return [`场景压缩策略低于建议值：${lower.join("、")}，组件详情可能被过早折叠；如需调整请到「AI 场景管理」修改 policyJson`];
}

function onKeydown(event: Event) {
  if (!(event instanceof KeyboardEvent) || event.key !== "Enter" || event.shiftKey) return;
  event.preventDefault();
  void send();
}

function handleStep(step: AiStep) {
  const next = { ...step, runNo: activeRunNo.value };
  // 跨轮步骤序号会重复，定位必须同时匹配轮次
  const index = steps.value.findIndex(item => item.runNo === activeRunNo.value && item.seq === step.seq);
  if (index >= 0) {
    //轮次下标只由面板绑定，步骤更新时须保留，否则正文与思考会脱钩
    const prev = steps.value[index];
    if (prev.roundIndex != null) {
      next.roundIndex = prev.roundIndex;
    }
    steps.value[index] = next;
  } else {
    if (step.kind === "MODEL") {
      next.roundIndex = rounds.value.length;
      rounds.value.push(createRound());
    }
    steps.value.push(next);
  }
  if (step.kind === "MODEL" && step.status === "SUCCEEDED") {
    exactInput.value += step.inputTokens ?? 0;
    exactOutput.value += step.outputTokens ?? 0;
  }
  refreshContextTokens();
  queuePersist(next);
  void scrollToBottom();
}

function handleDelta(text: string) {
  const last = rounds.value[rounds.value.length - 1];
  if (last) {
    last.text += text;
  } else {
    rounds.value.push({ ...createRound(), text, renderText: text });
  }
  scheduleRoundRender();
}

function handleReasoning(text: string) {
  const last = rounds.value[rounds.value.length - 1];
  if (last) {
    last.reasoning += text;
  } else {
    rounds.value.push({ ...createRound(), reasoning: text, reasoningRender: text });
  }
  scheduleRoundRender();
}

/** 流式增量按 80ms 合并渲染，避免逐 token 重跑 Markdown 与消毒 */
function scheduleRoundRender() {
  if (roundRenderTimer) return;
  roundRenderTimer = setTimeout(() => {
    roundRenderTimer = null;
    flushRoundRender();
  }, 80);
}

/** 立即把流式缓冲同步到渲染层（结束/中断/卸载时调用） */
function flushRoundRender() {
  if (roundRenderTimer) {
    clearTimeout(roundRenderTimer);
    roundRenderTimer = null;
  }
  rounds.value.forEach(round => {
    if (round.renderText !== round.text) {
      round.renderText = round.text;
    }
    if (round.reasoningRender !== round.reasoning) {
      round.reasoningRender = round.reasoning;
    }
  });
}

/** 上下文规模：取内核最近一次分段测量结果（估算值），与预算口径保持一致 */
function refreshContextTokens() {
  for (let i = steps.value.length - 1; i >= 0; i -= 1) {
    const payload = steps.value[i].payload as { context?: AiContextBreakdown } | null | undefined;
    if (typeof payload?.context?.total === "number") {
      contextTokens.value = payload.context.total;
      contextBreakdown.value = payload.context;
      return;
    }
  }
  contextTokens.value = 0;
  contextBreakdown.value = null;
}

/** 步骤入库节流：短间隔内的多次状态变更合并为一次批量写入 */
function queuePersist(step: AiStep) {
  pendingSteps.set(step.seq, toSaveStep(step));
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushSteps();
  }, 600);
}

async function flushSteps() {
  if (!runId.value || pendingSteps.size === 0) return;
  const batch = [...pendingSteps.values()];
  pendingSteps.clear();
  try {
    await aiGenApi().saveSteps(runId.value, batch);
  } catch {
    //全局拦截器已提示；步骤仍保留在本地时间线，下一次变更会再次尝试写入
  }
}

function toSaveStep(step: AiStep): AiRunStepSave {
  return {
    seq: step.seq,
    kind: step.kind,
    title: step.title,
    status: step.status,
    ...(step.name ? { name: step.name } : {}),
    ...(step.summary ? { summary: step.summary } : {}),
    ...(step.payload !== undefined ? { payload: JSON.stringify(step.payload) } : {}),
    ...(step.durationMs != null ? { durationMs: step.durationMs } : {}),
    ...(step.inputTokens != null ? { inputTokens: step.inputTokens } : {}),
    ...(step.outputTokens != null ? { outputTokens: step.outputTokens } : {}),
    ...(step.errorMessage ? { errorMessage: step.errorMessage } : {}),
    ...(step.content ? { content: step.content } : {}),
    ...(step.reasoning ? { reasoning: step.reasoning } : {}),
    ...(step.input !== undefined ? { input: JSON.stringify(step.input) } : {})
  };
}

/** 页面离开兜底：先补写未落库步骤，再把运行标记为已中断（多事件触发时只上报一次） */
function reportInterrupted() {
  if (finishReported || !runId.value || !running.value) return;
  finishReported = true;
  const base = getEnv("VITE_API_URL");
  //卸载后不再有重试机会，未落库的步骤随中断上报一并补写
  if (pendingSteps.size) {
    const batch = [...pendingSteps.values()];
    pendingSteps.clear();
    postKeepalive(`${base}/aiRun/saveSteps`, JSON.stringify({ runId: runId.value, steps: batch }));
  }
  postKeepalive(
    `${base}/aiRun/finish`,
    JSON.stringify({
      runId: runId.value,
      status: "INTERRUPTED",
      stepCount: steps.value.filter(step => step.runNo === activeRunNo.value).length,
      inputTokens: exactInput.value,
      outputTokens: exactOutput.value,
      errorMessage: "页面离开导致生成中断"
    })
  );
}

/** 页面卸载期间仍可完成的请求：keepalive fetch 为主，失败退回 sendBeacon */
function postKeepalive(url: string, body: string) {
  try {
    void fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        browserId: fingerprintId,
        codeVersion: String(getAppVersionNumber() ?? "")
      },
      body,
      keepalive: true,
      credentials: "include"
    }).catch(() => sendBeaconJson(url, body));
  } catch {
    sendBeaconJson(url, body);
  }
}

/** 最后兜底：sendBeacon 无法携带自定义请求头，仅在 keepalive fetch 不可用时使用 */
function sendBeaconJson(url: string, body: string) {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return;
  navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
}

/**
 * 清空会话：时间线与轮次正文一并丢弃（回放历史记录或切换业务对象时使用）。
 * 面板内连续生成走 beginNewRound，只清本轮瞬态、保留已完成的轮次。
 */
function resetRun() {
  steps.value = [];
  rounds.value = [];
  activeRunNo.value = 0;
  sessionRounds.value = [];
  lastRunId.value = null;
  lastPrompt.value = "";
  lastRunSteps.value = [];
  if (roundRenderTimer) {
    clearTimeout(roundRenderTimer);
    roundRenderTimer = null;
  }
  errorText.value = "";
  applied.value = false;
  policyWarnings.value = [];
  exactInput.value = 0;
  exactOutput.value = 0;
  contextTokens.value = 0;
  contextBreakdown.value = null;
  finishReported = false;
  replaying.value = false;
  runId.value = "";
  workspaceRef = null;
  pendingSteps.clear();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
}

/** 新对话：清空当前会话视图与中断续接提示，已保存的历史记录不受影响 */
function startNewConversation() {
  if (running.value || replaying.value) return;
  resetRun();
  requirement.value = "";
  currentPrompt.value = "";
  lastInterrupted.value = null;
  continuationParentId.value = null;
}

/**
 * 发起新一轮：保留已完成轮次的时间线与模型正文，只清本轮运行瞬态。
 * 轮次序号按已有步骤的最大轮次递增，供时间线插入「第 N 轮」分隔条。
 */
function beginNewRound() {
  errorText.value = "";
  applied.value = false;
  policyWarnings.value = [];
  exactInput.value = 0;
  exactOutput.value = 0;
  contextTokens.value = 0;
  contextBreakdown.value = null;
  finishReported = false;
  replaying.value = false;
  runId.value = "";
  workspaceRef = null;
  pendingSteps.clear();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  activeRunNo.value = steps.value.reduce((max, step) => Math.max(max, step.runNo ?? 0), 0) + 1;
}

async function scrollToBottom() {
  await nextTick();
  const el = streamRef.value;
  if (el) {
    el.scrollTop = el.scrollHeight;
  }
}

/** 供宿主页面在离开守卫中判断是否正在生成 */
defineExpose({ isRunning: running, stop });
</script>

<style lang="scss" scoped>
.ai-dev {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__scene {
    flex-shrink: 0;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  &__toolbar-label {
    flex-shrink: 0;
    white-space: nowrap;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__spacer {
    flex: 1;
  }

  &__scene-missing {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
    font-size: 12px;
    line-height: 18px;
  }

  &__policy-warnings {
    margin: 6px 0 0;
    padding-left: 16px;
    font-size: 12px;
    line-height: 18px;
  }

  &__resume {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 6px;
    background: var(--el-color-info-light-9);
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  /* 历史表格：无工具栏与查询栏，隐藏 ProTable 的空头部 */
  &__history-table {
    :deep(.table-header) {
      display: none;
    }
  }

  &__run-status {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px;
  }

  &__history-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }

  &__stream {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-right: 4px;
  }

  &__prompt {
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--el-color-primary-light-9);
  }

  &__prompt-label {
    font-size: 12px;
    color: var(--el-color-primary);
  }

  &__prompt-text {
    margin-top: 2px;
    font-size: 13px;
    line-height: 20px;
    color: var(--el-text-color-primary);
    word-break: break-all;
  }

  &__error {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--el-color-danger-light-9);
    font-size: 12px;
    color: var(--el-color-danger);
  }

  &__input {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  &__quick {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__scope {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__scope-label {
    flex-shrink: 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__scope-select {
    width: 220px;
  }

  &__quick-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /** 禁用态按钮的 tooltip 载体：原生 disabled 按钮不派发鼠标事件 */
  &__apply-blocked {
    display: inline-flex;
  }

  &__status {
    flex: 1;
    font-size: 12px;
    color: var(--el-text-color-secondary);

    &.is-running {
      color: var(--el-color-primary);
    }
    &.is-failed,
    &.is-timeout {
      color: var(--el-color-danger);
    }
    &.is-interrupted {
      color: var(--el-color-warning);
    }
    &.is-succeeded {
      color: var(--el-color-success);
    }
  }

  &__link {
    margin-left: 8px;
    color: var(--el-color-warning);

    &.is-error {
      color: var(--el-color-danger);
    }
  }
}
</style>
