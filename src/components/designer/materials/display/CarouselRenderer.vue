<template>
  <el-carousel ref="carouselRef" v-bind="carouselProps" v-on="eventHandlers" :style="style">
    <el-carousel-item v-for="(item, index) in items" :key="index">
      <el-image v-if="item.src" :src="item.src" :alt="item.alt" fit="cover" style="width: 100%; height: 100%" />
      <div v-else class="carousel-placeholder">轮播项 {{ Number(index) + 1 }}</div>
    </el-carousel-item>
  </el-carousel>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const items = computed(() => props.schema.props?.items || []);

const carouselRef = ref();

/** 手动切换幻灯片 */
function setActiveItem(index: number) {
  carouselRef.value?.setActiveItem(index);
}

/** 切换到上一张 */
function prev() {
  carouselRef.value?.prev();
}

/** 切换到下一张 */
function next() {
  carouselRef.value?.next();
}

defineExpose({
  setActiveItem,
  prev,
  next
});

const carouselProps = computed(() => {
  const { items: _items, ...rest } = props.schema.props || {};
  return rest;
});
</script>

<style scoped>
.carousel-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #f5f7fa;
  color: #909399;
  font-size: 16px;
}
</style>
