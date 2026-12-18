<template>
  <span class="form-action-buttons">
    <!-- 结构特殊的入口（如处理意见图标）放在业务按钮之前，不参与 2 + 更多 的收敛 -->
    <slot name="leading" />
    <el-button
      v-for="item in inlineItems"
      :key="item.key"
      :type="item.type"
      :plain="item.plain"
      :disabled="disabled"
      :loading="item.loading"
      @click="item.handler"
    >
      {{ item.label }}
    </el-button>
    <!-- 其余按钮收进「更多」，顺序不变；无剩余项时整个下拉不渲染 -->
    <el-dropdown
      v-if="moreItems.length"
      class="form-action-more"
      trigger="click"
      :placement="placement ?? 'bottom-end'"
      :disabled="disabled"
    >
      <el-button :disabled="disabled" :loading="moreTriggerLoading">
        <el-icon><MoreFilled /></el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="item in moreItems" :key="item.key" :disabled="disabled" @click="item.handler">
            {{ item.label }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </span>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { MoreFilled } from "@element-plus/icons-vue";

defineOptions({ name: "BizFormActionButtons" });

/** 操作按钮条目（任务审批、开始节点、详情页共用同一结构） */
interface FormActionItem {
  /** 单项标识 */
  key: string;
  /** 按钮文案 */
  label: string;
  /** 按钮类型（不传为默认样式） */
  type?: "primary" | "warning" | "danger";
  /** 朴素样式 */
  plain?: boolean;
  /** 布尔快照：父组件在 computed 内读取 loading 状态，避免模板层嵌套解包问题 */
  loading?: boolean;
  /** 点击处理 */
  handler: () => void;
}

const props = defineProps<{
  /** 按钮全集（按展示顺序） */
  items: FormActionItem[];
  /** 整组禁用（提交/保存进行中） */
  disabled?: boolean;
  /** 「更多」菜单弹出方向（移动端底部固定栏需向上弹出） */
  placement?: "bottom-end" | "top-end";
}>();

/** 行内最多 2 个业务按钮（处理意见入口等特殊入口由 leading 插槽单独占位，不计入） */
const INLINE_LIMIT = 2;
const inlineItems = computed(() => props.items.slice(0, INLINE_LIMIT));
const moreItems = computed(() => props.items.slice(INLINE_LIMIT));
/** 被收进「更多」的按钮请求中时，下拉收起后行内没有该按钮，进度反馈由触发器承担 */
const moreTriggerLoading = computed(() => moreItems.value.some(item => item.loading));
</script>

<style lang="scss" scoped>
/* 不生成独立盒子：按钮直接参与调用方 flex 容器的间距与均分布局 */
.form-action-buttons {
  display: contents;
}
</style>
