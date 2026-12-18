<template>
  <el-collapse
    ref="collapseRef"
    v-bind="collapseProps"
    v-on="eventHandlers"
    :model-value="schema.props?.modelValue"
    :style="style"
  >
    <template v-if="schema.children && schema.children.length">
      <el-collapse-item
        v-for="item in schema.children"
        :key="item.id"
        :title="item.props?.title"
        :name="item.props?.name"
        :disabled="item.props?.disabled"
      >
        <template v-if="item.children && item.children.length">
          <ComponentRenderer v-for="child in item.children" :key="child.id" :schema="child" :mode="mode" />
        </template>
      </el-collapse-item>
    </template>
  </el-collapse>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import type { ComponentSchema } from "../../types";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const collapseProps = computed(() => {
  const { modelValue, ...rest } = props.schema.props || {};
  return rest;
});

const collapseRef = ref();

function setActiveNames(names: any[]) {
  collapseRef.value?.setActiveNames(names);
}

defineExpose({ setActiveNames });
</script>

<style scoped></style>
