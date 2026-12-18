<template>
  <SchemaDropZoneBase v-bind="$attrs" :zone="props.zone" :renderer="SchemaCellRenderer" />
</template>

<script setup lang="ts">
/** 移动端在线组件落区：设计态拖拽 + 运行态按行上下文递归渲染（无 EP 表单壳） */
import SchemaDropZoneBase from "./SchemaDropZoneBase.vue";
import SchemaCellRenderer from "../SchemaCellRendererMobile.vue";

defineOptions({ inheritAttrs: false });

const props = defineProps<{ zone: string }>();
</script>
