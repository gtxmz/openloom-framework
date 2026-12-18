<template>
  <div class="unknown-prop-editor">未注册的属性控件类型 "{{ config.type }}"</div>
</template>
<script setup lang="ts">
import type { PropEditorProps } from "../../types/extension";
defineProps<PropEditorProps>();
</script>
<style scoped>
.unknown-prop-editor {
  padding: 4px 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}
</style>
