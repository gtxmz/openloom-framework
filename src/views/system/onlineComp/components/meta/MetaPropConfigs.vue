<template>
  <div class="prop-configs">
    <aside class="prop-configs__list">
      <div class="list-toolbar">
        <el-input v-model="keyword" size="small" placeholder="搜索属性" clearable />
        <el-button size="small" type="primary" plain @click="add">新增</el-button>
      </div>

      <div class="list-body">
        <div
          v-for="(item, index) in visibleItems"
          :key="index"
          class="list-item"
          :class="{ active: index === activeIndex, warn: !item.name }"
          @click="activeIndex = index"
        >
          <div class="list-item__main">
            <span class="list-item__label">{{ item.label || item.name || "未命名属性" }}</span>
            <span class="list-item__name">{{ item.name || "（缺少属性名）" }}</span>
          </div>
          <span class="list-item__type">{{ PROP_TYPE_LABELS[item.type] || item.type }}</span>
          <div class="list-item__actions" @click.stop>
            <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">
              <Icon icon="ep:top" width="13" />
            </el-button>
            <el-button link size="small" :disabled="index === list.length - 1" @click="move(index, 1)">
              <Icon icon="ep:bottom" width="13" />
            </el-button>
            <el-button link size="small" @click="copy(index)">
              <Icon icon="ep:copy-document" width="13" />
            </el-button>
            <el-button link size="small" type="danger" @click="remove(index)">
              <Icon icon="ep:delete" width="13" />
            </el-button>
          </div>
        </div>
        <el-empty v-if="!list.length" description="尚未配置属性，点击「新增」开始" :image-size="60" />
        <div v-else-if="!visibleItems.length" class="list-empty">没有匹配的属性</div>
      </div>
    </aside>

    <section class="prop-configs__detail">
      <MetaPropConfigItem
        v-if="activeConfig"
        :key="activeIndex"
        :config="activeConfig"
        :mode="mode"
        @patch="patchActive"
      />
      <el-empty v-else description="选择左侧属性进行配置" :image-size="80" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import type { PropConfigItem } from "@/components/designer/types";
import { PROP_TYPE_LABELS } from "@/components/designer/online/metaSchema";
import { cloneListItem, createPropConfig, moveListItem, patchListItem, removeListItem } from "./metaModel";
import MetaPropConfigItem from "./MetaPropConfigItem.vue";

defineOptions({ name: "MetaPropConfigs" });

const props = defineProps<{ list: PropConfigItem[]; mode?: "props" | "style" }>();
const emit = defineEmits<{ "update:list": [list: PropConfigItem[]] }>();

const keyword = ref("");
const activeIndex = ref(0);

const visibleItems = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  return props.list.filter(
    item => !text || [item.name, item.label, item.type].some(value => String(value ?? "").toLowerCase().includes(text))
  );
});

const activeConfig = computed<PropConfigItem | undefined>(() => props.list[activeIndex.value]);

watch(
  () => props.list.length,
  length => {
    if (!length) {
      activeIndex.value = 0;
    } else if (activeIndex.value > length - 1) {
      activeIndex.value = length - 1;
    }
  }
);

function commit(list: PropConfigItem[]) {
  emit("update:list", list);
}

function add() {
  const next = [...props.list, createPropConfig()];
  commit(next);
  activeIndex.value = next.length - 1;
}

function remove(index: number) {
  commit(removeListItem(props.list, index));
  if (activeIndex.value >= props.list.length - 1) {
    activeIndex.value = Math.max(0, props.list.length - 2);
  }
}

function move(index: number, offset: -1 | 1) {
  const next = moveListItem(props.list, index, offset);
  commit(next);
  if (activeIndex.value === index) activeIndex.value = index + offset;
}

function copy(index: number) {
  commit(cloneListItem(props.list, index));
  activeIndex.value = index + 1;
}

function patchActive(patch: Partial<PropConfigItem>) {
  commit(patchListItem(props.list, activeIndex.value, patch));
}
</script>

<style scoped lang="scss">
.prop-configs {
  display: flex;
  gap: 12px;
  min-height: 0;
  height: 100%;
}

.prop-configs__list {
  width: 260px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--el-border-color-lighter);
  padding-right: 10px;
}

.list-toolbar {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
  flex-shrink: 0;
}

.list-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.list-item {
  position: relative;
  padding: 6px 8px;
  margin-bottom: 4px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  cursor: pointer;

  &:hover {
    border-color: var(--el-color-primary-light-5);
  }

  &.active {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  &.warn .list-item__name {
    color: var(--el-color-danger);
  }
}

.list-item__main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-right: 4px;
}

.list-item__label {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-item__name {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-item__type {
  display: inline-block;
  margin-top: 3px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 17px;
  border-radius: 3px;
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}

.list-item__actions {
  position: absolute;
  top: 2px;
  right: 2px;
  display: none;
  background: var(--el-bg-color);
  border-radius: 3px;

  .list-item:hover &,
  .list-item.active & {
    display: flex;
  }
}

.list-empty {
  padding: 12px 0;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
}

.prop-configs__detail {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}
</style>
