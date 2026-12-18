<template>
  <div class="ai-budget">
    <div class="ai-budget__row">
      <span class="ai-budget__label">步数</span>
      <span class="ai-budget__value">
        {{ steps }}<span class="ai-budget__max"> / {{ maxSteps }}</span>
      </span>
    </div>
    <div class="ai-budget__row">
      <span class="ai-budget__label">精确 token</span>
      <span class="ai-budget__value">
        ↑{{ exactInput }} ↓{{ exactOutput }}<span v-if="maxTokens != null" class="ai-budget__max"> / {{ maxTokens }}</span>
      </span>
      <el-tag size="small" type="success" effect="plain">精确</el-tag>
    </div>
    <div class="ai-budget__row">
      <span class="ai-budget__label">上下文</span>
      <span class="ai-budget__value">
        ~{{ estimatedContext }}<span v-if="contextWindow" class="ai-budget__max"> / {{ contextWindow }}</span>
      </span>
      <el-tag size="small" type="info" effect="plain">估算</el-tag>
    </div>
    <template v-if="segments.length">
      <div class="ai-budget__segments">
        <el-tooltip
          v-for="segment in segments"
          :key="segment.key"
          :content="`${segment.label} ~${segment.value}`"
          placement="top"
          :enterable="false"
        >
          <span class="ai-budget__segment" :class="`is-${segment.key}`" :style="{ flexGrow: segment.value }" />
        </el-tooltip>
      </div>
      <div class="ai-budget__legend">
        <span v-for="segment in segments" :key="segment.key" class="ai-budget__legend-item">
          <i class="ai-budget__dot" :class="`is-${segment.key}`" />{{ segment.label }} ~{{ segment.value }}
        </span>
        <span v-if="compactSaved > 0" class="ai-budget__legend-item">
          <i class="ai-budget__dot is-saved" />压缩节省 ~{{ compactSaved }}
        </span>
      </div>
      <div v-if="compactSaved > 0" class="ai-budget__hint">
        压缩前 ~{{ breakdown?.beforeCompact }}，压缩后 ~{{ breakdown?.total }}（均为估算值）
      </div>
    </template>
    <template v-if="contextRatio != null">
      <el-progress
        :percentage="Math.round(contextRatio * 100)"
        :stroke-width="6"
        :show-text="false"
        :status="contextRatio >= 0.9 ? 'exception' : contextRatio >= 0.7 ? 'warning' : ''"
        class="ai-budget__bar"
      />
      <div class="ai-budget__hint">上下文水位 {{ Math.round(contextRatio * 100) }}%（按估算值计算）</div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import type { AiContextBreakdown } from "@/ai/core/types";

defineOptions({ name: "AiBudgetMeter" });

const props = defineProps<{
  /** 已产生步骤数 */
  steps: number;
  /** 步数上限 */
  maxSteps: number;
  /** 精确输入 token（仅上游 usage） */
  exactInput: number;
  /** 精确输出 token（仅上游 usage） */
  exactOutput: number;
  /** 整 run token 上限（空表示不限） */
  maxTokens?: number | null;
  /** 当前上下文规模（估算） */
  estimatedContext: number;
  /** 上下文窗口（空表示未知） */
  contextWindow?: number | null;
  /** 上下文水位（0~1，空表示不显示） */
  contextRatio?: number | null;
  /** 上下文分段构成（内核最近一次测量结果） */
  breakdown?: AiContextBreakdown | null;
}>();

/** 上下文分段：只展示有内容的分类，宽度按 token 占比分配 */
const segments = computed(() => {
  const value = props.breakdown;
  if (!value || value.total <= 0) return [];
  return [
    { key: "system", label: "系统提示", value: value.system },
    { key: "requirement", label: "需求", value: value.requirement },
    { key: "assistant", label: "助手回复", value: value.assistant },
    { key: "toolResult", label: "工具结果", value: value.toolResult }
  ].filter(segment => segment.value > 0);
});

/** 压缩节省的 token 数（未发生压缩时为 0） */
const compactSaved = computed(() => props.breakdown?.savedByCompact ?? 0);
</script>

<style lang="scss" scoped>
.ai-budget {
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);

  &__row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 22px;
  }

  &__label {
    width: 70px;
    color: var(--el-text-color-secondary);
  }

  &__value {
    color: var(--el-text-color-primary);
    font-variant-numeric: tabular-nums;
  }

  &__max {
    color: var(--el-text-color-secondary);
  }

  &__bar {
    margin-top: 6px;
  }

  &__hint {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__segments {
    display: flex;
    gap: 2px;
    height: 6px;
    margin-top: 6px;
    overflow: hidden;
    border-radius: 3px;
  }

  &__segment {
    flex-basis: 0;
    min-width: 2px;
    border-radius: 1px;

    &.is-system {
      background: var(--el-color-info);
    }

    &.is-requirement {
      background: var(--el-color-primary);
    }

    &.is-assistant {
      background: var(--el-color-success);
    }

    &.is-toolResult {
      background: var(--el-color-warning);
    }
  }

  &__legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__legend-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 2px;

    &.is-system {
      background: var(--el-color-info);
    }

    &.is-requirement {
      background: var(--el-color-primary);
    }

    &.is-assistant {
      background: var(--el-color-success);
    }

    &.is-toolResult {
      background: var(--el-color-warning);
    }

    &.is-saved {
      background: var(--el-color-info-light-5);
    }
  }
}
</style>
