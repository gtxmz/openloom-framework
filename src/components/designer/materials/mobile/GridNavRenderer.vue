<template>
  <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容（宫格项以子组件形式管理） -->
  <slot v-if="isDesign" />
  <!-- 预览/渲染模式：渲染宫格子组件（gridItem），兼容旧版 props.items 数据 -->
  <template v-else>
    <!-- 不显示边框：设计态画布无边框，预览保持一致（原「显示边框」配置已移除） -->
    <van-grid
      :column-num="schema.props?.columnNum || 4"
      :square="schema.props?.square"
      :border="false"
      :gutter="schema.props?.gutter"
      :clickable="!!schema.props?.clickable"
      :direction="schema.props?.direction || 'vertical'"
      :style="rootStyle"
    >
      <!-- 统一走默认插槽渲染：图标按宫格项独立大小输出（iconSize 优先，回退宫格配置）；
           默认插槽存在时 Vant 不渲染内部图标，GridItem 的 badge/dot props 随之失效，徽标由 van-badge 自行渲染 -->
      <van-grid-item
        v-for="(item, index) in gridItems"
        :key="item.id || index"
        :custom="!!item.custom"
        :class="{ 'grid-item-flush': !item.custom }"
        @click="onItemClick(item, index)"
      >
        <!-- 自定义内容模式：以宫格项内拖入的子组件作为内容（对应 Vant 官方自定义内容用法） -->
        <template v-if="item.custom">
          <van-badge :content="item.dot ? undefined : item.badge || undefined" :dot="!!item.dot" :style="badgeStyle(item)">
            <template v-if="item.children && item.children.length">
              <ComponentRenderer v-for="child in item.children" :key="child.id" :schema="child" :mode="mode" />
            </template>
            <span v-else class="grid-item-custom-empty">自定义内容</span>
          </van-badge>
        </template>
        <template v-else>
          <!-- 徽标只包裹图标本体（Vant 标准用法）：贴图标右上角，随图标大小定位，不随文字宽度横向漂移 -->
          <div
            class="grid-item-icon-body"
            :class="{ 'is-horizontal': (schema.props?.direction || 'vertical') === 'horizontal' }"
          >
            <van-badge :content="item.dot ? undefined : item.badge || undefined" :dot="!!item.dot" :style="badgeStyle(item)">
              <!-- iconify 图标用 width/height（Icon 无 size prop）；Vant 图标名用 van-icon 的 size -->
              <Icon
                v-if="isIconifyIcon(item.icon)"
                :icon="item.icon || ''"
                class="van-grid-item__icon"
                :width="resolveIconSize(item)"
                :height="resolveIconSize(item)"
                :color="item.iconColor || undefined"
              />
              <van-icon
                v-else-if="vantIcon(item.icon)"
                :name="vantIcon(item.icon)"
                class="van-grid-item__icon"
                :size="resolveIconSize(item) + 'px'"
                :color="item.iconColor || undefined"
              />
              <span v-else-if="item.text" class="grid-item-text">{{ item.text }}</span>
            </van-badge>
            <span v-if="item.text && (isIconifyIcon(item.icon) || vantIcon(item.icon))" class="grid-item-text">
              {{ item.text }}
            </span>
          </div>
        </template>
      </van-grid-item>
    </van-grid>
    <!-- 非宫格项子组件（如循环容器）：渲染在宫格下方，可在其中拖入宫格项模板，循环渲染宫格项外观内容 -->
    <template v-for="child in otherChildren" :key="child.id">
      <ComponentRenderer :schema="child" :mode="mode" />
    </template>
  </template>
</template>

<script setup lang="ts">
import { computed, inject, defineAsyncComponent, provide, ref } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import type { ComponentSchema } from "../../types";
import { executeEventAction } from "../../hooks/useEventHandlers";
import { COMPONENT_API_KEY } from "../../hooks/useComponentAPI";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

interface GridItemData {
  id?: string;
  /** 自定义内容模式：以子组件作为宫格项内容 */
  custom?: boolean;
  icon?: string;
  text?: string;
  iconColor?: string;
  /** 图标大小（宫格项自身配置，留空跟随所在宫格） */
  iconSize?: number;
  badge?: string | number;
  dot?: boolean;
  /** 徽标文字大小（留空沿用 Vant 默认字号） */
  badgeFontSize?: number;
  /** 自定义内容子组件 */
  children?: ComponentSchema[];
  /** 原始子组件 Schema（用于触发宫格项自身配置的点击事件） */
  schema?: ComponentSchema;
  /** 宫格项在宫格中的原始下标（事件回调使用） */
  index?: number;
}

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计模式下禁用交互（画布仅展示样式，点击用于选中组件）
const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style }));

// inject 表单数据与组件操作 API 上下文（用于执行宫格项自身的点击事件）
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const apiCtx = inject(COMPONENT_API_KEY, null);

// provide 宫格列数，供嵌套在宫格中的循环容器内的宫格项 inject 使用（宫格项「每行数量」留空时跟随此值）
provide(
  "gridNavColumnNum",
  computed(() => {
    const n = Number(props.schema.props?.columnNum);
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 4;
  })
);

// provide 图标大小与内容方向，供循环容器内的宫格项模板跟随所属宫格配置
provide(
  "gridNavIconSize",
  computed(() => {
    const n = Number(props.schema.props?.iconSize);
    return Number.isFinite(n) && n > 0 ? n : 28;
  })
);
provide("gridNavDirection", computed(() => props.schema.props?.direction || "vertical"));

/**
 * 运行时徽标覆盖：api.callMethod 修改的徽标不写回 schema，
 * 仅在当前渲染会话生效（按宫格项 id 记录，旧版无 id 数据按原始下标记录）
 */
const badgeOverrides = ref<Record<string, { badge?: string | number; dot?: boolean }>>({});

/** 宫格项覆盖键：优先使用宫格项 id，旧版 props.items 数据无 id 时按原始下标 */
function itemKey(item: GridItemData, index: number): string {
  return item.id || `idx:${index}`;
}

/** 合并运行时徽标覆盖：未覆盖时回退 schema 配置 */
function applyBadgeOverride(item: GridItemData, index: number): GridItemData {
  const ov = badgeOverrides.value[itemKey(item, index)];
  if (!ov) return item;
  return {
    ...item,
    badge: "badge" in ov ? ov.badge : item.badge,
    dot: "dot" in ov ? !!ov.dot : item.dot
  };
}

/**
 * 宫格项数据：仅映射宫格项子组件（gridItem），
 * 无子组件时回退旧版 props.items 配置（历史页面兼容）；
 * 非宫格项子组件（如循环容器）不参与宫格项布局，渲染在宫格下方
 */
const gridItems = computed<GridItemData[]>(() => {
  const children = (props.schema.children || []).filter(c => c.type === "gridItem");
  if (children.length) {
    return children.map((child, i) =>
      applyBadgeOverride(
        {
          id: child.id,
          custom: !!child.props?.custom,
          icon: child.props?.icon,
          text: child.props?.text,
          iconColor: child.props?.iconColor,
          iconSize: Number(child.props?.iconSize) || undefined,
          badge: child.props?.badge,
          dot: !!child.props?.dot,
          badgeFontSize: Number(child.props?.badgeFontSize) || undefined,
          children: child.children,
          schema: child,
          index: i
        },
        i
      )
    );
  }
  // 旧数据兼容：props.items 数组（[{text, icon?, badge?, iconColor?, dot?}]）
  const legacyItems = props.schema.props?.items;
  if (Array.isArray(legacyItems)) {
    return legacyItems.map((it: any, i: number) =>
      applyBadgeOverride(
        {
          icon: it?.icon,
          text: it?.text,
          iconColor: it?.iconColor,
          iconSize: Number(it?.iconSize) || undefined,
          badge: it?.badge,
          dot: !!it?.dot,
          badgeFontSize: Number(it?.badgeFontSize) || undefined,
          custom: false,
          index: i
        },
        i
      )
    );
  }
  return [];
});

/** 图标大小：宫格项自身配置优先，留空跟随宫格「图标大小」（默认 28，与 Vant 宫格默认一致） */
function resolveIconSize(item: GridItemData): number {
  if (item.iconSize && item.iconSize > 0) return item.iconSize;
  const nav = Number(props.schema.props?.iconSize);
  return Number.isFinite(nav) && nav > 0 ? nav : 28;
}

/** 徽标文字大小：宫格项「徽标文字大小」配置；只覆盖 Vant 徽标字号变量，避免字号继承到插槽内容 */
function badgeStyle(item: GridItemData): Record<string, string> | undefined {
  const size = Number(item.badgeFontSize);
  return Number.isFinite(size) && size > 0 ? { "--van-badge-font-size": `${size}px` } : undefined;
}

/** 宫格项定位入参：原始下标或宫格项组件 ID */
type GridItemTarget = number | string;

/** 解析宫格项定位入参为原始下标（未命中返回 -1） */
function resolveItemIndex(target: GridItemTarget): number {
  if (typeof target === "number") return gridItems.value[target] ? target : -1;
  return gridItems.value.findIndex(i => i.id === target);
}

/**
 * 设置指定宫格项的徽标内容（仅当前渲染会话生效，不写回页面配置）
 * @param target 宫格项定位：原始下标（从 0 开始）或宫格项组件 ID
 * @param badge 徽标内容（数字或文字）；传空字符串 / null / undefined 清除徽标；
 *              传 0 按无徽标处理（Vant 默认未开启 showZero，0 不显示）
 */
function setBadge(target: GridItemTarget, badge?: string | number | null): void {
  const index = resolveItemIndex(target);
  const item = gridItems.value[index];
  if (!item) return;
  const key = itemKey(item, index);
  // 显式保留 badge 键（值为 undefined 表示"已清除"），与"未覆盖、回退 schema"区分
  badgeOverrides.value = {
    ...badgeOverrides.value,
    [key]: { ...badgeOverrides.value[key], badge: badge == null || badge === "" ? undefined : badge }
  };
}

/**
 * 设置指定宫格项的红点（仅当前渲染会话生效；红点与徽标内容互斥，红点优先）
 * @param target 宫格项定位：原始下标（从 0 开始）或宫格项组件 ID
 * @param dot 是否显示红点
 */
function setDot(target: GridItemTarget, dot: boolean): void {
  const index = resolveItemIndex(target);
  const item = gridItems.value[index];
  if (!item) return;
  const key = itemKey(item, index);
  badgeOverrides.value = { ...badgeOverrides.value, [key]: { ...badgeOverrides.value[key], dot: !!dot } };
}

/**
 * 读取指定宫格项当前生效的徽标内容
 * @param target 宫格项定位：原始下标（从 0 开始）或宫格项组件 ID
 * @returns 徽标内容；处于红点模式、值为 0 或未配置徽标时返回 undefined
 */
function getBadge(target: GridItemTarget): string | number | undefined {
  const item = gridItems.value[resolveItemIndex(target)];
  if (!item || item.dot) return undefined;
  return item.badge || undefined;
}

defineExpose({ setBadge, setDot, getBadge });

/** 非宫格项子组件（如循环容器）：渲染在宫格下方 */
const otherChildren = computed(() => (props.schema.children || []).filter(c => c.type !== "gridItem"));

/** 仅接受 Vant 图标名（如 photo-o）；iconify 格式图标（含冒号）走 Icon 渲染 */
function vantIcon(icon?: string): string | undefined {
  return icon && !icon.includes(":") ? icon : undefined;
}

/** 是否为 iconify 格式图标（图标选择器产出的 ep:/mdi:/carbon: 等格式） */
function isIconifyIcon(icon?: string): boolean {
  return !!icon && icon.includes(":");
}

function onItemClick(item: GridItemData, index: number) {
  if (isDesign.value) return;
  // 宫格（容器）点击事件与宫格项自身事件统一携带原始下标（过滤分支内 index 不一致）
  const itemIndex = item.index ?? index;
  props.eventHandlers?.["click"]?.(itemIndex);
  // 宫格项自身配置的点击事件（选中宫格项时在事件面板配置）
  const action = item.schema?.events?.click;
  if (action && (action as any).type) {
    executeEventAction(action, [itemIndex], {
      formData: formData || {},
      componentId: item.schema?.id,
      componentAPI: apiCtx?.componentAPI,
      callApi: apiCtx?.callApi
    });
  }
}
</script>

<style scoped>
.grid-item-custom-empty {
  font-size: 12px;
  color: #c8c9cc;
}

/* 图标+文字内容区（与设计态 GridItemRenderer 的 .grid-item-body 同构，保证设计态与预览一致） */
.grid-item-icon-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px 8px;
  gap: 8px;
}

.grid-item-icon-body.is-horizontal {
  flex-direction: row;
}

/* 非自定义内容：与设计态同构——内容自带内边距，去掉 Vant 内容区默认内边距并居中，
   避免双重留白；徽标定位参照宽度随之与设计态一致，不再压住图标 */
.grid-item-flush {
  --van-grid-item-content-padding: 0;
}

.grid-item-flush :deep(.van-grid-item__content) {
  align-items: center;
  justify-content: center;
}

/* 文字样式与设计态保持一致 */
.grid-item-text {
  font-size: 12px;
  color: #7d7e80;
  word-break: break-all;
}
</style>
