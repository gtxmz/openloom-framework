<template>
  <el-link v-bind="linkProps" :style="[linkStyle, style]" @click="handleClick">{{ schema.props?.text || "链接文本" }}</el-link>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { routerKey, type Router } from "vue-router";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

// vue-router 实例，用于内部路由跳转
// 使用 inject(routerKey, null) 而非 useRouter()：
// useRouter() 在无 router 上下文时会触发 Vue 警告 injection "Symbol(router)" not found
const router = inject(routerKey, null) as Router | null;

// 行内 <a> 元素需要 display: inline-block 才能使 width/height 生效
// 兼容新旧组件：检查 schema.style 和 schema.props
const linkStyle = computed(() => {
  const p = props.schema.props || {};
  const s = props.schema.style || {};
  if (s.width || s.height || p.width || p.height) {
    return { display: "inline-block" };
  }
  return {};
});

const linkProps = computed(() => {
  const { text, route, ...rest } = props.schema.props || {};
  // 设计模式下：移除 href/route，避免链接跳转和 cursor:not-allowed 泄漏到父容器
  // CanvasItem / FormItemLabelRenderer 已在外层拦截点击事件
  if (props.mode === "design") {
    const { href, target, ...restForDesign } = rest;
    return restForDesign;
  }
  // 如果配置了 route（内部路由路径），不传 href，由 handleClick 处理
  if (route) {
    const { href, target, ...restWithoutHref } = rest;
    return restWithoutHref;
  }
  return rest;
});

function handleClick(e: MouseEvent) {
  // 设计模式下仅阻止跳转，不影响外层 CanvasItem / FormItemLabelRenderer 的点击选中
  if (props.mode === "design") {
    e.preventDefault();
    return;
  }
  // 先触发用户自定义的 click 事件
  props.eventHandlers?.["click"]?.(e);
  const routePath = props.schema.props?.route;
  // 内部路由跳转（优先级高于 href）
  if (routePath && router) {
    e.preventDefault();
    router.push(routePath);
    return;
  }
  // 外部链接跳转（由 el-link 的 href 属性自动处理）
}
</script>
