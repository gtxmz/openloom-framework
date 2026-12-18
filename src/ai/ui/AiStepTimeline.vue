<template>
  <div class="ai-timeline">
    <el-empty v-if="!steps.length" description="暂无步骤" :image-size="48" />
    <template v-for="(step, index) in steps" :key="stepKey(step)">
      <div v-if="showRunDivider(index)" class="ai-timeline__run-divider">
        <span class="ai-timeline__run-divider-line" />
        <span class="ai-timeline__run-divider-text">第 {{ step.runNo }} 轮</span>
        <span v-if="runTitle(step)" class="ai-timeline__run-divider-title" :title="runTitle(step)">
          {{ runTitle(step) }}
        </span>
        <span class="ai-timeline__run-divider-line" />
      </div>
      <div class="ai-timeline__item" :class="`is-${step.status.toLowerCase()}`">
      <div class="ai-timeline__rail">
        <el-icon v-if="step.status === 'RUNNING'" class="is-loading"><Loading /></el-icon>
        <el-icon v-else-if="step.status === 'SUCCEEDED'" class="is-ok"><CircleCheck /></el-icon>
        <el-icon v-else-if="step.status === 'FAILED'" class="is-fail"><CircleClose /></el-icon>
        <el-icon v-else class="is-skip"><Remove /></el-icon>
      </div>
      <div class="ai-timeline__body">
        <div class="ai-timeline__head">
          <span class="ai-timeline__seq">#{{ step.seq }}</span>
          <el-tag size="small" :type="kindTag(step.kind)" effect="plain">{{ KIND_LABELS[step.kind] }}</el-tag>
          <span class="ai-timeline__title">{{ step.title }}</span>
          <span v-if="step.durationMs != null" class="ai-timeline__meta">{{ formatDuration(step.durationMs) }}</span>
          <span v-if="step.inputTokens || step.outputTokens" class="ai-timeline__meta">
            ↑{{ step.inputTokens ?? 0 }} ↓{{ step.outputTokens ?? 0 }}
          </span>
        </div>
        <div v-if="step.summary" class="ai-timeline__summary">{{ step.summary }}</div>
        <div v-if="hasReasoning(step)" class="ai-timeline__reasoning">
          <div
            class="ai-timeline__reasoning-head"
            @click="toggleReasoning(step)"
          >
            <el-icon class="ai-timeline__reasoning-arrow" :class="{ 'is-collapsed': isReasoningCollapsed(step) }">
              <ArrowDown />
            </el-icon>
            <span>{{ reasoningTitle(step) }}</span>
          </div>
          <div v-show="!isReasoningCollapsed(step)" class="ai-timeline__reasoning-body">{{ reasoningText(step) }}</div>
        </div>
        <div v-if="hasRoundText(step)" class="ai-timeline__round">
          <div class="ai-timeline__round-head">模型输出</div>
          <div class="ai-timeline__round-body">
            <MarkdownView :content="roundText(step)" />
          </div>
        </div>
        <div v-if="step.errorMessage" class="ai-timeline__error">{{ step.errorMessage }}</div>
        <AiPlanCard v-if="step.kind === 'PLAN' && planOf(step)" class="ai-timeline__extra" :plan="planOf(step)!" />
        <div v-if="validateItems(step).length" class="ai-timeline__validate">
          <div
            v-for="item in validateItems(step)"
            :key="`${item.level}-${item.code ?? item.path ?? item.message ?? ''}`"
            class="ai-timeline__validate-item"
            :class="{ 'is-fail': !item.ok, 'is-warn': isWarnItem(item), 'is-locatable': (!item.ok || isWarnItem(item)) && !!item.path }"
            @click="onValidateItemClick(item)"
          >
            <span class="ai-timeline__validate-level">{{ item.level }}</span>
            <span class="ai-timeline__validate-title">{{ item.title ?? "" }}</span>
            <span class="ai-timeline__validate-ok">{{ isWarnItem(item) ? "提醒" : item.ok ? "通过" : "未通过" }}</span>
            <span v-if="item.path" class="ai-timeline__validate-path" :title="item.path">{{ item.path }}</span>
            <span v-if="item.message" class="ai-timeline__validate-msg">{{ item.message }}</span>
            <span v-if="item.hint && (!item.ok || isWarnItem(item))" class="ai-timeline__validate-hint">建议：{{ item.hint }}</span>
          </div>
        </div>
        <div v-if="diffOf(step).length" class="ai-timeline__extra">
          <el-button link type="primary" size="small" @click="toggleDiff(step.seq)">
            {{ expanded.has(step.seq) ? "收起改动" : "查看改动" }}
            <span class="ai-timeline__diff-stat">+{{ diffStat(step).added }} -{{ diffStat(step).removed }}</span>
          </el-button>
          <AiDiffView v-if="expanded.has(step.seq)" class="ai-timeline__diff" :hunks="diffOf(step)" />
        </div>
        <div v-if="failedItems(step).length" class="ai-timeline__actions">
          <el-button :disabled="running" plain size="small" type="primary" @click="onRepair(step)">让 AI 修复</el-button>
        </div>
        <div v-if="canRetry(step)" class="ai-timeline__actions">
          <el-button :disabled="running" plain size="small" type="warning" @click="onRetry(step)">重试此步</el-button>
        </div>
      </div>
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, reactive } from "vue";
import type { AiDiffHunk } from "@/ai/core/diff";
import type { AiPlan, AiStep, AiStepKind, AiValidateItem } from "@/ai/core/types";
import MarkdownView from "@/components/shared/MarkdownView.vue";
import { hasVisibleText } from "./visibleText";
import type { AiRoundView } from "./roundView";
import AiDiffView from "./AiDiffView.vue";
import AiPlanCard from "./AiPlanCard.vue";

defineOptions({ name: "AiStepTimeline" });

const props = defineProps<{
  steps: AiStep[];
  rounds?: AiRoundView[];
  running?: boolean;
  /** 生成轮次序号 → 该轮需求摘要（多轮分组分隔条展示用） */
  runTitles?: Record<number, string>;
}>();
const emit = defineEmits<{
  (e: "locate", path: string): void;
  (e: "repair", items: AiValidateItem[]): void;
  (e: "retry", step: AiStep): void;
}>();

/** 多轮分组：存在两个及以上生成轮次时才显示分隔条（回放单轮不显示） */
const showRunDividers = computed(() => {
  const runNos = new Set<number>();
  props.steps.forEach(step => {
    if (step.runNo != null) runNos.add(step.runNo);
  });
  return runNos.size > 1;
});

/** 步骤渲染 key：同一轮内 seq 唯一，跨轮需带上轮次序号 */
function stepKey(step: AiStep): string {
  return `${step.runNo ?? 0}-${step.seq}`;
}

/** 在该轮首个步骤前插入分隔条 */
function showRunDivider(index: number): boolean {
  if (!showRunDividers.value) return false;
  const step = props.steps[index];
  if (step.runNo == null) return false;
  return index === 0 || props.steps[index - 1].runNo !== step.runNo;
}

/** 该轮需求摘要（由面板提供，超长已截断） */
function runTitle(step: AiStep): string {
  return step.runNo == null ? "" : (props.runTitles?.[step.runNo] ?? "");
}

/** 模型步骤对应的轮次视图（轮次由面板按出现顺序绑定） */
function roundOf(step: AiStep): AiRoundView | undefined {
  if (step.kind !== "MODEL" || step.roundIndex == null) return undefined;
  return props.rounds?.[step.roundIndex];
}

function hasReasoning(step: AiStep): boolean {
  return hasVisibleText(reasoningText(step));
}

/** 思考文本：优先流式渲染缓冲，模型未下发增量时回落到步骤留痕 */
function reasoningText(step: AiStep): string {
  const round = roundOf(step);
  return round?.reasoningRender || round?.reasoning || step.reasoning || "";
}

function isReasoningCollapsed(step: AiStep): boolean {
  return roundOf(step)?.reasoningCollapsed === true;
}

function toggleReasoning(step: AiStep): void {
  const round = roundOf(step);
  if (round) {
    round.reasoningCollapsed = !round.reasoningCollapsed;
  }
}

/** 思考块标题：仅运行中的最后一轮显示「思考中」 */
function reasoningTitle(step: AiStep): string {
  return props.running && step.status === "RUNNING" ? "思考中…" : "思考过程";
}

function hasRoundText(step: AiStep): boolean {
  return hasVisibleText(roundText(step));
}

/** 正文：优先流式渲染缓冲，模型只回最终 content 时回落到步骤留痕 */
function roundText(step: AiStep): string {
  const round = roundOf(step);
  return round?.renderText || round?.text || step.content || "";
}

function onValidateItemClick(item: AiValidateItem): void {
  if (item.ok || !item.path) return;
  emit("locate", item.path);
}

/** 校验步骤中未通过的条目（供一键修复取用） */
function failedItems(step: AiStep): AiValidateItem[] {
  return validateItems(step).filter(item => !item.ok);
}

/** 提醒条目：ok=true 但需要展示说明（不阻断交付） */
function isWarnItem(item: AiValidateItem): boolean {
  return item.severity === "warn";
}

function onRepair(step: AiStep): void {
  const items = failedItems(step);
  if (!items.length || props.running) return;
  emit("repair", items);
}

/** 可重试的步骤：已失败的具名工具调用（参数/执行失败均有入参快照） */
function canRetry(step: AiStep): boolean {
  return step.kind === "TOOL" && step.status === "FAILED" && !!step.name;
}

function onRetry(step: AiStep): void {
  if (props.running) return;
  emit("retry", step);
}

/** 已展开差异的步骤序号 */
const expanded = reactive(new Set<number>());

const KIND_LABELS: Record<AiStepKind, string> = {
  MODEL: "模型",
  TOOL: "工具",
  VALIDATE: "校验",
  PLAN: "计划",
  NOTICE: "提示"
};

function kindTag(kind: AiStepKind): "primary" | "success" | "warning" | "info" | "danger" {
  switch (kind) {
    case "MODEL":
      return "primary";
    case "TOOL":
      return "info";
    case "VALIDATE":
      return "warning";
    case "PLAN":
      return "success";
    default:
      return "info";
  }
}

function formatDuration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

/** 计划步骤的载荷（结构由约定给出，缺失 title 时用默认标题） */
function planOf(step: AiStep): AiPlan | null {
  const payload = step.payload as { title?: string; items?: AiPlan["items"]; note?: string } | null | undefined;
  if (!Array.isArray(payload?.items) || !payload.items.length) return null;
  return { title: payload.title || "实施计划", items: payload.items, ...(payload.note ? { note: payload.note } : {}) };
}

/** 校验步骤的分档结论（场景在载荷 items 字段给出通用结构） */
function validateItems(step: AiStep): AiValidateItem[] {
  if (step.kind !== "VALIDATE") return [];
  const payload = step.payload as { items?: AiValidateItem[] } | null | undefined;
  return Array.isArray(payload?.items) ? payload.items : [];
}

/** 步骤携带的差异（场景在载荷 diff 字段给出通用结构） */
function diffOf(step: AiStep): AiDiffHunk[] {
  const payload = step.payload as { diff?: AiDiffHunk[] } | null | undefined;
  return Array.isArray(payload?.diff) ? payload.diff : [];
}

function diffStat(step: AiStep): { added: number; removed: number } {
  return diffOf(step).reduce(
    (sum, hunk) => ({ added: sum.added + (hunk.added ?? 0), removed: sum.removed + (hunk.removed ?? 0) }),
    { added: 0, removed: 0 }
  );
}

function toggleDiff(seq: number) {
  if (expanded.has(seq)) {
    expanded.delete(seq);
  } else {
    expanded.add(seq);
  }
}
</script>

<style lang="scss" scoped>
.ai-timeline {
  display: flex;
  flex-direction: column;
  gap: 6px;

  &__run-divider {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 4px 0 2px;
  }

  &__run-divider-line {
    flex: 1;
    height: 0;
    border-top: 1px dashed var(--el-border-color);
  }

  &__run-divider-text {
    flex: none;
    font-size: 12px;
    font-weight: 500;
    color: var(--el-color-info-dark-2);
  }

  &__run-divider-title {
    flex: 0 1 auto;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__item {
    display: flex;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
    background: var(--el-fill-color-lighter);

    &.is-running {
      background: var(--el-color-primary-light-9);
    }
    &.is-failed {
      background: var(--el-color-danger-light-9);
    }
  }

  &__rail {
    display: flex;
    align-items: flex-start;
    padding-top: 2px;
    font-size: 14px;

    .is-ok {
      color: var(--el-color-success);
    }
    .is-fail {
      color: var(--el-color-danger);
    }
    .is-skip {
      color: var(--el-text-color-disabled);
    }
  }

  &__body {
    flex: 1;
    min-width: 0;
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }

  &__seq {
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }

  &__title {
    color: var(--el-text-color-primary);
    font-weight: 500;
  }

  &__meta {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  &__summary {
    margin-top: 2px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-regular);
    word-break: break-all;
  }

  &__error {
    margin-top: 2px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-color-danger);
    word-break: break-all;
  }

  &__extra {
    margin-top: 6px;
  }

  &__actions {
    margin-top: 6px;
  }

  &__reasoning {
    margin-top: 6px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: var(--el-fill-color-lighter);
    overflow: hidden;
  }

  &__reasoning-head {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    user-select: none;
  }

  &__reasoning-arrow {
    font-size: 12px;
    transition: transform 0.2s;

    &.is-collapsed {
      transform: rotate(-90deg);
    }
  }

  &__reasoning-body {
    max-height: 200px;
    overflow-y: auto;
    padding: 0 10px 8px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-regular);
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__round {
    margin-top: 6px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: var(--el-bg-color);
  }

  &__round-head {
    padding: 4px 10px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 12px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);
  }

  &__round-body {
    padding: 8px 10px;
    font-size: 13px;
    line-height: 20px;
    color: var(--el-text-color-primary);
    word-break: break-word;

    /* 收敛 github-markdown 默认排版，适配 640px 抽屉 */
    :deep(.markdown-body) {
      font-size: 13px;
      line-height: 20px;
      color: inherit;
      background: transparent;
      word-break: break-word;

      > :first-child {
        margin-top: 0;
      }
      > :last-child {
        margin-bottom: 0;
      }

      p {
        margin: 6px 0;
      }

      h1,
      h2,
      h3,
      h4,
      h5,
      h6 {
        margin: 10px 0 6px;
        padding-bottom: 0;
        font-weight: 600;
        border-bottom: 0;
      }
      h1 {
        font-size: 16px;
      }
      h2 {
        font-size: 15px;
      }
      h3 {
        font-size: 14px;
      }
      h4,
      h5,
      h6 {
        font-size: 13px;
      }

      ul,
      ol {
        margin: 6px 0;
        padding-left: 20px;
      }
      li + li {
        margin-top: 2px;
      }

      code {
        padding: 1px 4px;
        font-size: 12px;
        border-radius: 3px;
      }
      pre {
        margin: 8px 0;
        padding: 8px 10px;
        overflow-x: auto;
        border-radius: 4px;

        code {
          padding: 0;
          background: transparent;
        }
      }

      table {
        display: block;
        max-width: 100%;
        margin: 8px 0;
        overflow-x: auto;
        font-size: 12px;

        th,
        td {
          padding: 4px 8px;
        }
      }

      blockquote {
        margin: 6px 0;
        padding: 0 10px;
        color: var(--el-text-color-secondary);
        border-left: 3px solid var(--el-border-color);
      }

      img {
        max-width: 100%;
      }

      hr {
        margin: 10px 0;
      }
    }
  }

  &__validate {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 4px;
  }

  &__validate-item {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-regular);

    &.is-fail {
      color: var(--el-color-danger);
    }

    &.is-warn {
      color: var(--el-color-warning);
    }

    &.is-locatable {
      cursor: pointer;
      text-decoration: underline dotted;

      &:hover {
        background: var(--el-color-danger-light-9);
      }

      &.is-warn:hover {
        background: var(--el-color-warning-light-9);
      }
    }
  }

  &__validate-path {
    flex: none;
    max-width: 100%;
    padding: 0 4px;
    border-radius: 3px;
    background: var(--el-fill-color);
    font-family: var(--el-font-family-mono, monospace);
    font-size: 11px;
    color: var(--el-text-color-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__validate-hint {
    flex-basis: 100%;
    color: var(--el-text-color-secondary);
  }

  &__validate-level {
    flex: none;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  &__validate-title,
  &__validate-ok {
    flex: none;
  }

  &__validate-msg {
    flex: 1;
    min-width: 0;
    color: var(--el-text-color-secondary);
    word-break: break-all;
  }

  &__validate-item.is-fail &__validate-msg {
    color: inherit;
  }

  &__diff-stat {
    margin-left: 6px;
    font-variant-numeric: tabular-nums;
  }

  &__diff {
    margin-top: 6px;
  }
}
</style>
