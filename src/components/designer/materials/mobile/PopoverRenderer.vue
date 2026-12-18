<template>
  <div :style="rootStyle">
    <van-popover
      v-model:show="showPopover"
      v-bind="{ zIndex: VANT_Z_INDEX }"
      :teleport="resolveVantTeleportTarget()"
      :theme="schema.props?.theme || 'light'"
      :actions="actions"
      :placement="(schema.props?.placement || 'bottom') as any"
      :trigger="(schema.props?.trigger || 'click') as any"
      :actions-direction="(schema.props?.actionsDirection || 'vertical') as any"
      :show-arrow="schema.props?.showArrow !== false"
      @select="onSelect"
    >
      <template #reference>
        <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入内容 -->
        <slot v-if="isDesign" />
        <!-- 预览/渲染模式：渲染子组件作为触发内容 -->
        <template v-else>
          <ComponentRenderer v-for="child in schema.children || []" :key="child.id" :schema="child" :mode="mode" />
        </template>
      </template>
    </van-popover>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";
import { VANT_Z_INDEX, resolveVantTeleportTarget } from "./vantLayer";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style, ...(isDesign.value ? { pointerEvents: "none" as const } : {}) }));

const showPopover = ref(false);

const actions = computed(() => {
  const list = props.schema.props?.actions;
  return Array.isArray(list) ? list : [];
});

function onSelect(action: any, index: number) {
  if (isDesign.value) return;
  props.eventHandlers?.select?.(action, index);
}
</script>
