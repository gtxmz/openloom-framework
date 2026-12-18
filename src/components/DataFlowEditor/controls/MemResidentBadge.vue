<template>
  <el-tooltip :content="tip" placement="top" popper-class="df-mem-tip">
    <span class="df-mem-badge">内存</span>
  </el-tooltip>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { DfMaterializeBudget } from "../types/meta";

/**
 * 内存型节点徽标：标识需整份数据读入内存的节点，悬浮展示当前物化预算上限（数值来自平台配置，未取到不写数字）。
 */
defineOptions({ name: "MemResidentBadge" });

const props = withDefaults(
  defineProps<{
    /** 物化预算上限（取不到时降级为「由平台配置控制」） */
    budget?: DfMaterializeBudget | null;
  }>(),
  { budget: null }
);

const fmtRows = computed(() => {
  const value = Number(props.budget?.maxRows);
  return Number.isFinite(value) && value > 0 ? value.toLocaleString("zh-CN") : "";
});

const fmtMb = computed(() => {
  const value = Number(props.budget?.maxBytes);
  if (!Number.isFinite(value) || value <= 0) {
    return "";
  }
  const mb = value / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
});

const tip = computed(() => {
  if (!fmtRows.value || !fmtMb.value) {
    return "该节点需把整份数据读入内存才能计算（上限由平台配置控制），超出会直接报错。可在上游先过滤或限行缩小数据范围。";
  }
  return `该节点需把整份数据读入内存才能计算，平台上限 ${fmtRows.value} 行 / ${fmtMb.value}，超出会直接报错。可在上游先过滤或限行缩小数据范围。`;
});
</script>

<style scoped lang="scss">
.df-mem-badge {
  position: relative;
  display: inline-block;
  flex: none;
  box-sizing: border-box;
  height: 16px;
  padding: 0 4px;
  font-size: 10px;
  font-weight: 400;
  line-height: 14px;
  color: var(--el-color-warning-dark-2, #b88230);
  cursor: help;
  background: var(--el-color-warning-light-9, #fdf6ec);
  border: 1px solid var(--el-color-warning-light-7, #faecd8);
  border-radius: 3px;
}
</style>

<style lang="scss">
.df-mem-tip.el-popper {
  max-width: 300px;
  line-height: 1.6;
  white-space: normal;
}
</style>
