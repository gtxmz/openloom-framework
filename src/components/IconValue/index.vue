<template>
  <Icon v-if="isIconify" :icon="icon || ''" :width="size" :height="size" :color="color" />
  <van-icon v-else-if="icon" :name="icon" :size="size" :color="color" />
</template>

<script setup lang="ts">
/**
 * 图标值统一渲染
 * 含冒号（ep:/mdi:/carbon:/svg:）走 iconify 渲染；裸名走 Vant 图标字体。
 * 供 PC 属性（可存 Vant 名与自定义 SVG）、移动端双模位置与菜单/布局展示点复用。
 */
import { computed } from "vue";
import { Icon } from "@iconify/vue/offline";

defineOptions({ name: "IconValue" });

const props = defineProps<{
  /** 图标值：iconify / 自定义 SVG（svg:）或 Vant 图标名 */
  icon?: string;
  /** 尺寸（iconify 传 width/height，Vant 传 size；缺省各按自身默认，均继承字号） */
  size?: string | number;
  /** 颜色（Vant 走 color，iconify 走 color） */
  color?: string;
}>();

const isIconify = computed(() => !!props.icon && props.icon.includes(":"));
</script>
