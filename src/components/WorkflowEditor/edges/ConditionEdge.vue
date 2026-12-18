<template>
  <div class="condition-edge-label" :class="{ active: isActive }">
    <span v-if="label" class="edge-label-text">{{ label }}</span>
    <span v-else class="edge-label-placeholder">条件</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  edge?: any;
  graph?: any;
}>();

const label = computed(() => {
  return props.edge?.text?.value || props.edge?.properties?.label || "";
});

const isActive = computed(() => {
  return props.edge?.properties?._active || false;
});
</script>

<style scoped lang="scss">
.condition-edge-label {
  padding: 2px 8px;
  font-size: 11px;
  color: #606266;
  white-space: nowrap;
  background: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 10%);

  &.active {
    color: #67c23a;
    border-color: #67c23a;
    background: #f0f9eb;
  }

  .edge-label-placeholder {
    color: #c0c4cc;
  }
}
</style>
