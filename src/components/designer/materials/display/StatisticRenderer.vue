<template>
  <el-statistic v-bind="statisticProps" :style="style">
    <template v-if="schema.props?.prefix" #prefix>
      <span>{{ schema.props?.prefix }}</span>
    </template>
    <template v-if="schema.props?.suffix" #suffix>
      <span>{{ schema.props?.suffix }}</span>
    </template>
  </el-statistic>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const statisticProps = computed(() => {
  const { prefix, suffix, groupSeparator, ...rest } = props.schema.props || {};
  return {
    ...rest,
    groupSeparator: groupSeparator ? "," : ""
  };
});
</script>
