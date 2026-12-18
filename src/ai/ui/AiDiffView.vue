<template>
  <div class="ai-diff">
    <div v-for="(hunk, index) in hunks" :key="index" class="ai-diff__hunk">
      <div class="ai-diff__head">
        <span class="ai-diff__label">{{ hunk.label }}</span>
        <span class="ai-diff__stat is-add">+{{ hunk.added }}</span>
        <span class="ai-diff__stat is-del">-{{ hunk.removed }}</span>
      </div>
      <div class="ai-diff__body">
        <div
          v-for="(line, lineIndex) in hunk.lines"
          :key="lineIndex"
          class="ai-diff__line"
          :class="`is-${line.type}`"
        >
          <span class="ai-diff__sign">{{ signOf(line.type) }}</span>
          <span class="ai-diff__text">{{ line.text || " " }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { AiDiffHunk } from "@/ai/core/diff";

defineOptions({ name: "AiDiffView" });

defineProps<{ hunks: AiDiffHunk[] }>();

function signOf(type: "add" | "del" | "same" | "skip"): string {
  switch (type) {
    case "add":
      return "+";
    case "del":
      return "-";
    case "skip":
      return "…";
    default:
      return " ";
  }
}
</script>

<style lang="scss" scoped>
.ai-diff {
  display: flex;
  flex-direction: column;
  gap: 8px;

  &__hunk {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    overflow: hidden;
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    background: var(--el-fill-color-light);
    font-size: 12px;
  }

  &__label {
    flex: 1;
    min-width: 0;
    color: var(--el-text-color-regular);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__stat {
    font-variant-numeric: tabular-nums;

    &.is-add {
      color: var(--el-color-success);
    }
    &.is-del {
      color: var(--el-color-danger);
    }
  }

  &__body {
    padding: 4px 0;
    font-family: var(--el-font-family-mono, monospace);
    font-size: 12px;
    line-height: 18px;
  }

  &__line {
    display: flex;
    padding: 0 8px 0 4px;
    white-space: pre-wrap;
    word-break: break-all;

    &.is-add {
      background: var(--el-color-success-light-9);
      color: var(--el-color-success-dark-2);
    }
    &.is-del {
      background: var(--el-color-danger-light-9);
      color: var(--el-color-danger-dark-2);
    }
    &.is-skip {
      color: var(--el-text-color-disabled);
      font-style: italic;
    }
  }

  &__sign {
    flex: none;
    width: 12px;
    text-align: center;
    user-select: none;
  }

  &__text {
    flex: 1;
    min-width: 0;
  }
}
</style>
