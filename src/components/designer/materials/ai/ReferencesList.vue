<template>
  <div class="ai-ref-panel">
    <div class="ai-ref-toggle" @click="expanded = !expanded">
      <el-icon class="ai-ref-toggle-icon"><Document /></el-icon>
      <span>引用了 {{ references.length }} 篇文档</span>
      <el-icon class="ai-ref-toggle-arrow" :class="{ 'is-open': expanded }"><ArrowRight /></el-icon>
    </div>
    <div v-show="expanded" class="ai-ref-list">
      <div v-for="(ref, idx) in references" :key="ref.chunkId || idx" class="ai-ref-item">
        <div class="ai-ref-head">
          <span class="ai-ref-doc">{{ ref.docName || "知识片段" }}</span>
          <span v-if="ref.score != null" class="ai-ref-score">{{ Math.round(Math.min(1, Math.max(0, ref.score)) * 100) }}%</span>
        </div>
        <div v-if="ref.snippet" class="ai-ref-snippet">{{ stripImageMarks(ref.snippet) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { ArrowRight, Document } from "@element-plus/icons-vue";
import { stripImageMarks } from "@/utils/aiImageMark";

defineOptions({ name: "AiChatReferencesList" });

defineProps<{
  /** 检索命中的知识引用列表 */
  references: AiChatReference[];
}>();

/** 引用列表是否展开（默认仅显示摘要行，点击就地展开详情） */
const expanded = ref(false);
</script>

<style scoped lang="scss">
.ai-ref-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  cursor: pointer;
  user-select: none;

  &:hover {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary-light-7);
  }
}
.ai-ref-toggle-arrow {
  font-size: 12px;
  transition: transform 0.2s;

  &.is-open {
    transform: rotate(90deg);
  }
}
.ai-ref-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-ref-item {
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 6px 10px;
}
.ai-ref-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-ref-doc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-ref-score {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-color-primary);
}
.ai-ref-snippet {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}
</style>
