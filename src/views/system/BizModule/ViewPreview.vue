<template>
  <div class="view-preview">
    <PageRenderer v-if="schema" :schema="schema" />
  </div>
</template>

<script setup lang="ts">
import { provide } from "vue";
import type { PageSchema } from "@/components/designer/types";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "@/components/designer/hooks/useRuntimeState";
import { PREVIEW_MODE_KEY } from "@/components/designer/materials/useFormItem";

defineOptions({ name: "ViewPreview" });

defineProps<{ schema: PageSchema }>();

// 启用预览模式标志，使 useFormItem 中的 required/rules 正常生效
provide(PREVIEW_MODE_KEY, true);
// 每次挂载创建独立的运行时状态（配合 destroy-on-close，关闭后随组件销毁释放）
provide(RUNTIME_STATES_KEY, createRuntimeStates());
</script>

<style lang="scss" scoped>
.view-preview {
  height: 100%;
  padding: 12px;
  background: #f0f2f5;
  border-radius: 4px;
  overflow: auto;
  box-sizing: border-box;
}
</style>
