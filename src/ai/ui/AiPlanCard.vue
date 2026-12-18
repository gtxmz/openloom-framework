<template>
  <div class="ai-plan">
    <div class="ai-plan__title">
      <el-icon><Document /></el-icon>
      <span>{{ plan.title }}</span>
    </div>
    <ol class="ai-plan__list">
      <li v-for="(item, index) in plan.items" :key="index" class="ai-plan__item">
        <span class="ai-plan__item-title">{{ item.title }}</span>
        <span v-if="item.detail" class="ai-plan__item-detail">{{ item.detail }}</span>
      </li>
    </ol>
    <div v-if="plan.note" class="ai-plan__note">{{ plan.note }}</div>
  </div>
</template>

<script lang="ts" setup>
import type { AiPlan } from "@/ai/core/types";

defineOptions({ name: "AiPlanCard" });

defineProps<{ plan: AiPlan }>();
</script>

<style lang="scss" scoped>
.ai-plan {
  padding: 8px 10px;
  border: 1px solid var(--el-color-success-light-7);
  border-radius: 6px;
  background: var(--el-color-success-light-9);

  &__title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 500;
    color: var(--el-color-success-dark-2);
  }

  &__list {
    margin: 6px 0 0;
    padding-left: 18px;
    font-size: 12px;
    line-height: 20px;
    color: var(--el-text-color-regular);
  }

  &__item-detail {
    margin-left: 6px;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin-top: 6px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-color-warning-dark-2);
  }
}
</style>
