<template>
  <div class="slots-editor">
    <div class="slots-head">
      <span>插槽键（v-slot 名）</span>
      <span>显示标签</span>
      <span class="center">默认插槽</span>
      <span />
    </div>
    <div v-for="(slot, index) in list" :key="index" class="slot-row">
      <el-input :model-value="slot.key" size="small" placeholder="如 default / header" @update:model-value="value => patch(index, { key: value })" />
      <el-input :model-value="slot.label" size="small" placeholder="画布显示文本" @update:model-value="value => patch(index, { label: value })" />
      <div class="center">
        <el-tooltip :enterable="false" :content="slot.default ? '当前为默认插槽' : '设为默认插槽'" placement="top">
          <el-button link :type="slot.default ? 'primary' : 'info'" @click="setDefault(index)">
            <Icon :icon="slot.default ? 'ep:star-filled' : 'ep:star'" width="15" />
          </el-button>
        </el-tooltip>
      </div>
      <div class="slot-row__actions">
        <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">
          <Icon icon="ep:top" width="13" />
        </el-button>
        <el-button link size="small" :disabled="index === list.length - 1" @click="move(index, 1)">
          <Icon icon="ep:bottom" width="13" />
        </el-button>
        <el-button link size="small" type="danger" @click="remove(index)">
          <Icon icon="ep:delete" width="13" />
        </el-button>
      </div>
    </div>
    <el-button size="small" plain @click="add">+ 添加插槽</el-button>
    <div class="slots-hint">
      插槽顺序即画布拖放区顺序；default 为不写 v-slot 时的内容区，仅可指定一个。声明插槽后组件自动视为容器。
    </div>
  </div>
</template>

<script setup lang="ts">
import { Icon } from "@iconify/vue/dist/offline";
import type { ComponentSlotConfig } from "@/components/designer/types";
import { createSlot, moveListItem, patchListItem, removeListItem } from "./metaModel";

defineOptions({ name: "MetaSlotsEditor" });

const props = defineProps<{ list: ComponentSlotConfig[] }>();
const emit = defineEmits<{ "update:list": [list: ComponentSlotConfig[]] }>();

function commit(next: ComponentSlotConfig[]) {
  emit("update:list", next);
}

function patch(index: number, value: Partial<ComponentSlotConfig>) {
  commit(patchListItem(props.list, index, value));
}

/** 默认插槽唯一：打开一个时关闭其余 */
function setDefault(index: number) {
  commit(props.list.map((slot, i) => (i === index ? { ...slot, default: true } : { ...slot, default: false })));
}

function add() {
  commit([...props.list, createSlot(props.list)]);
}

function remove(index: number) {
  commit(removeListItem(props.list, index));
}

function move(index: number, offset: -1 | 1) {
  commit(moveListItem(props.list, index, offset));
}
</script>

<style scoped lang="scss">
.slots-head,
.slot-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 80px 90px;
  gap: 8px;
  align-items: center;
}

.slots-head {
  padding-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.slot-row {
  margin-bottom: 6px;
}

.center {
  display: flex;
  justify-content: center;
}

.slot-row__actions {
  display: flex;
  justify-content: flex-end;
}

.slots-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
