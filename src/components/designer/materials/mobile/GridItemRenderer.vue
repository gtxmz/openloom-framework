<template>
  <!-- 宫格项外观渲染（画布设计模式：未开启自定义内容时展示与预览一致的图标+文字）；
       徽标只包裹图标本体（与预览态一致），贴图标右上角 -->
  <div class="grid-item-renderer" :style="rootStyle" @click="onClick">
    <div class="grid-item-body" :class="{ 'is-horizontal': direction === 'horizontal' }">
      <van-badge :content="badgeContent" :dot="!!schema.props?.dot" :style="badgeStyle">
        <Icon v-if="isIconifyIcon(icon)" :icon="icon || ''" :width="iconSize" :height="iconSize" :color="iconColor" />
        <van-icon v-else-if="icon" :name="icon" :size="iconSize + 'px'" :color="iconColor" />
        <span v-else-if="text" class="grid-item-text">{{ text }}</span>
      </van-badge>
      <span v-if="text && icon" class="grid-item-text">{{ text }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, type CSSProperties, type Ref } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { LOOP_CELL_KEY } from "../../hooks/useLoopContext";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");

// 循环容器行上下文：宫格项作为循环模板时，可从当前行数据读取图标/文字
const loopCell = inject(LOOP_CELL_KEY, undefined);
// 所在宫格组件的列数（嵌套在宫格中的循环容器内的宫格项 inject 得到，「每行数量」留空时跟随）
const gridNavColumnNum = inject<Ref<number> | undefined>("gridNavColumnNum", undefined);
// 所在宫格组件的图标大小与内容方向（由 GridNavRenderer 在预览/渲染态下发）
const gridNavIconSize = inject<Ref<number> | undefined>("gridNavIconSize", undefined);
const gridNavDirection = inject<Ref<string> | undefined>("gridNavDirection", undefined);

/**
 * 循环容器内宫格项按所在宫格组件的列数横向排列（列数是宫格组件的配置，宫格项仅跟随），
 * 多个循环实例通过 inline-block 自动换行排列；无宫格组件祖先时默认 4 列
 */
const loopGridStyle = computed<CSSProperties>(() => {
  if (!loopCell) return {};
  const count = gridNavColumnNum?.value ?? 4;
  return {
    display: "inline-block",
    width: `${100 / count}%`,
    verticalAlign: "top",
    boxSizing: "border-box"
  };
});

const rootStyle = computed(() => ({
  ...props.style,
  ...loopGridStyle.value,
  ...(isDesign.value ? { pointerEvents: "none" as const } : {})
}));

/** 点击宫格项：触发配置的点击事件（循环容器内事件上下文携带当前行数据 row） */
function onClick() {
  if (isDesign.value) return;
  props.eventHandlers?.click?.();
}

/**
 * 所在宫格组件（画布设计态）：向上查找最近的 gridNav 祖先，
 * 兼容「宫格 → 循环容器 → 宫格项」多层嵌套（宫格项配置跟随所属宫格）。
 */
const designerContext = inject(DESIGNER_INJECTION_KEY, null);
const parentGridNav = computed(() => {
  if (!designerContext || !props.schema.id) return null;
  const path = designerContext.findComponentPath?.(props.schema.id);
  if (!path || path.length < 2) return null;
  for (let i = path.length - 2; i >= 0; i--) {
    if (path[i]?.type === "gridNav") return path[i];
  }
  return null;
});

/** 内容方向：画布中宫格项外观与预览保持一致 */
const direction = computed(() => gridNavDirection?.value || parentGridNav.value?.props?.direction || "vertical");

/** 图标大小：宫格项自身配置优先，留空跟随所属宫格「图标大小」（默认 28，与 Vant 宫格默认一致） */
const iconSize = computed(() => {
  const own = Number(props.schema.props?.iconSize);
  if (Number.isFinite(own) && own > 0) return own;
  const nav = Number(parentGridNav.value?.props?.iconSize || gridNavIconSize?.value);
  return Number.isFinite(nav) && nav > 0 ? nav : 28;
});

const iconColor = computed(() => props.schema.props?.iconColor || undefined);

/**
 * 图标：在循环容器中且配置了图标字段时，从当前行数据读取（优先），
 * 否则回退静态配置的图标
 */
const icon = computed(() => {
  const field = props.schema.props?.iconField;
  if (field && loopCell?.row && loopCell.row[field] !== null) return loopCell.row[field];
  return props.schema.props?.icon;
});

/**
 * 文字：在循环容器中且配置了文字字段时，从当前行数据读取（优先），
 * 否则回退静态配置的文字
 */
const text = computed(() => {
  const field = props.schema.props?.textField;
  if (field && loopCell?.row && loopCell.row[field] !== null) return loopCell.row[field];
  return props.schema.props?.text;
});

/** 徽标内容（小圆点模式优先） */
const badgeContent = computed(() => (props.schema.props?.dot ? undefined : props.schema.props?.badge || undefined));

/** 徽标文字大小：宫格项「徽标文字大小」配置，留空沿用 Vant 默认字号 */
const badgeStyle = computed(() => {
  const size = Number(props.schema.props?.badgeFontSize);
  return Number.isFinite(size) && size > 0 ? { "--van-badge-font-size": `${size}px` } : undefined;
});

/** 是否为 iconify 格式图标（图标选择器产出的 ep:/mdi:/carbon: 等格式） */
function isIconifyIcon(icon?: string): boolean {
  return !!icon && icon.includes(":");
}
</script>

<style scoped>
.grid-item-renderer {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
}

.grid-item-renderer :deep(.van-badge__wrapper) {
  display: flex;
}

.grid-item-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px 8px;
  gap: 8px;
}

.grid-item-body.is-horizontal {
  flex-direction: row;
}

.grid-item-text {
  font-size: 12px;
  color: #7d7e80;
  word-break: break-all;
}
</style>
