<template>
  <SchemaDropZoneBase v-bind="$attrs" :zone="props.zone" :renderer="SchemaCellRenderer" />
</template>

<script setup lang="ts">
/** PC 端在线组件落区：设计态拖拽 + 运行态按行上下文递归渲染（el-form-item 校验壳） */
import SchemaDropZoneBase from "./SchemaDropZoneBase.vue";
import SchemaCellRenderer from "../SchemaCellRenderer.vue";

defineOptions({ inheritAttrs: false });

const props = defineProps<{ zone: string }>();
</script>
