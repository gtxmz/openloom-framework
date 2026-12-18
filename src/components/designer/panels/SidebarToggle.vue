<template>
  <div class="sidebar-toggle">
    <div
      v-for="item in toggleItems"
      :key="item.value"
      class="toggle-item"
      :class="{ active: modelValue === item.value }"
      :title="item.label"
      @click="handleToggle(item.value)"
    >
      <el-icon class="toggle-icon">
        <component :is="item.icon" />
      </el-icon>
      <span class="toggle-label">{{ item.label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Grid, Document, Share, Connection, Coin } from "@element-plus/icons-vue";
import type { Component } from "vue";
import type { SidebarPanelType } from "../types";

defineOptions({ name: "SidebarToggle" });

const props = withDefaults(
  defineProps<{
    modelValue: SidebarPanelType | null;
    /** 是否展示"模型"入口（父组件未传数据模型时隐藏） */
    showModel?: boolean;
  }>(),
  { showModel: true }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: SidebarPanelType | null): void;
}>();

interface ToggleItem {
  value: SidebarPanelType;
  label: string;
  icon: Component;
}

const baseToggleItems: ToggleItem[] = [
  { value: "component", label: "组件", icon: Grid },
  { value: "source", label: "源码", icon: Document },
  { value: "outline", label: "大纲", icon: Share },
  { value: "api", label: "接口", icon: Connection },
  { value: "model", label: "模型", icon: Coin }
];

// 无数据模型时隐藏"模型"入口，避免点开只有空态
const toggleItems = computed(() => (props.showModel ? baseToggleItems : baseToggleItems.filter(item => item.value !== "model")));

/** 点击切换面板，再次点击当前激活项时收起（设为 null） */
function handleToggle(value: SidebarPanelType) {
  if (props.modelValue === value) {
    emit("update:modelValue", null);
  } else {
    emit("update:modelValue", value);
  }
}
</script>

<style scoped lang="scss">
.sidebar-toggle {
  width: 48px;
  height: 100%;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  background: #fff;
  border-right: 1px solid #dcdfe6;

  .toggle-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 56px;
    cursor: pointer;
    color: #606266;
    transition: all 0.2s;
    position: relative;
    user-select: none;

    &:hover {
      color: var(--el-color-primary);
      background: #f5f7fa;
    }

    &.active {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);

      &::before {
        content: "";
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 3px;
        background: var(--el-color-primary);
      }
    }

    .toggle-icon {
      font-size: 20px;
    }

    .toggle-label {
      font-size: 11px;
      line-height: 1;
    }
  }
}
</style>
