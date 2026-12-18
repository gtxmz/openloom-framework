<template>
  <el-tooltip :auto-close="autoClose" :enterable="enterable" :effect="effect" :placement="placement" :disabled="disabled">
    <template #content>
      <!-- white-space: pre-line 使内容中的 \n 换行符正常换行（tooltip 内容 teleport 到 body，scoped 样式不生效，故用内联样式） -->
      <span style="white-space: pre-line"
        ><slot>{{ content }}</slot></span
      >
    </template>
    <Icon class="icon-help" icon="mdi:help-circle-outline" width="18" />
  </el-tooltip>
</template>
<script setup lang="ts">
import { Icon } from "@iconify/vue/offline";
const {
  autoClose = 0,
  enterable = false,
  disabled = false,
  content = "",
  effect = "dark",
  placement = "top"
} = defineProps<{
  autoClose?: number;
  enterable?: boolean;
  disabled?: boolean;
  content?: string;
  effect?: "dark" | "light";
  placement?:
    | "top"
    | "top-start"
    | "top-end"
    | "bottom"
    | "bottom-start"
    | "bottom-end"
    | "left"
    | "left-start"
    | "left-end"
    | "right"
    | "right-start"
    | "right-end";
}>();
</script>
<style scoped lang="scss"></style>
