<template>
  <van-tabbar
    v-model="active"
    :border="schema.props?.border !== false"
    :active-color="schema.props?.activeColor || undefined"
    :inactive-color="schema.props?.inactiveColor || undefined"
    :safe-area-inset-bottom="schema.props?.safeAreaInsetBottom !== false"
    :fixed="!!schema.props?.fixed"
    :style="tabbarStyle"
    @change="onChange"
  >
    <van-tabbar-item
      v-for="(item, index) in items"
      :key="index"
      :icon="vantIcon(item.icon)"
      :badge="badges[index]"
      @click="handleItemClick(index)"
    >
      <!-- iconify 格式图标（含冒号，来自图标选择器）通过 icon 插槽渲染；Vant 图标名走 icon prop -->
      <template v-if="isIconifyIcon(item.icon)" #icon>
        <Icon :icon="iconifyName(item.icon)" />
      </template>
      {{ item.text }}
    </van-tabbar-item>
  </van-tabbar>
</template>

<script setup lang="ts">
import { ref, reactive, computed, inject } from "vue";
import { routerKey, type Router } from "vue-router";
import { Icon } from "@iconify/vue/dist/offline";
import type { ComponentSchema } from "../../types";

interface TabbarItemConfig {
  text: string;
  icon?: string;
  /** 路由模式：填写 Vue Router 路由路径后，点击该标签跳转 */
  route?: string;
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
// 画布（设计模式）中强制 relative，使其在文档流内正常展示；
// 预览/渲染时不设置 position，保持 Vant 默认 static，fixed=true 时由 .van-tabbar--fixed 类实现底部固定
const tabbarStyle = computed(() => {
  const style = { ...props.style };
  if (isDesign.value) {
    style.position = "relative";
    style.pointerEvents = "none";
  }
  return style;
});

// vue-router 实例，用于路由模式跳转。
// 使用 inject(routerKey, null) 而非 useRouter()：无 router 上下文时不触发 injection 警告
const router = inject(routerKey, null) as Router | null;

const active = ref(0);

const items = computed<TabbarItemConfig[]>(() => props.schema.props?.items || []);

/** 运行时徽标状态（供 api.callMethod 的 setBadge/removeBadge 修改，不写回 schema） */
const badges = reactive<Record<number, string | number>>({});

/** 仅接受 Vant 图标名（如 home-o）；iconify 格式图标（含冒号）走 #icon 插槽，不透传 */
function vantIcon(icon?: string): string | undefined {
  return icon && !icon.includes(":") ? icon : undefined;
}

/** 是否为 iconify 格式图标（图标选择器产出的 ep:/mdi:/carbon: 等格式） */
function isIconifyIcon(icon?: string): boolean {
  return !!icon && icon.includes(":");
}

function iconifyName(icon?: string): string {
  return icon || "";
}

/** 按标签下标执行路由跳转（未配置路由或无 router 时不做任何事） */
function navigateByIndex(index: number) {
  const route = items.value[index]?.route;
  if (route && router) {
    router.push(route);
  }
}

/** 切换标签：先触发用户配置的 change 事件，再执行路由跳转 */
function onChange(index: number | string) {
  props.eventHandlers?.["change"]?.(index);
  navigateByIndex(Number(index));
}

/** 点击已激活标签时 change 不会触发，此处补充路由跳转，保证路由模式每次点击都生效 */
function handleItemClick(index: number) {
  if (active.value === index) {
    navigateByIndex(index);
  }
}

// ============================================================
// 暴露方法（供 api.callMethod 调用）
// ============================================================

/** 设置指定标签项的徽标内容；传空字符串/null/undefined 清除徽标 */
function setBadge(index: number, badge: number | string | null | undefined) {
  if (badge === "" || badge === null || badge === undefined) {
    delete badges[index];
    return;
  }
  badges[index] = badge;
}

/** 移除指定标签项的徽标 */
function removeBadge(index: number) {
  delete badges[index];
}

/** 设置激活标签项（程序化切换不触发 change 事件与路由跳转） */
function setActive(index: number) {
  active.value = index;
}

/** 获取当前激活标签项下标 */
function getActive(): number {
  return active.value;
}

defineExpose({ setBadge, removeBadge, setActive, getActive });
</script>
