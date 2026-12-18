<template>
  <div class="events-editor">
    <el-collapse v-model="activeNames">
      <el-collapse-item v-for="(event, index) in list" :key="index" :name="String(index)">
        <template #title>
          <div class="event-title">
            <span class="event-title__name">{{ event.label || event.name || "未命名事件" }}</span>
            <code v-if="event.name">@{{ event.name }}</code>
          </div>
        </template>
        <div class="event-actions">
          <el-button link size="small" :disabled="index === 0" @click="move(index, -1)">
            <Icon icon="ep:top" width="13" />
          </el-button>
          <el-button link size="small" :disabled="index === list.length - 1" @click="move(index, 1)">
            <Icon icon="ep:bottom" width="13" />
          </el-button>
          <el-button link size="small" @click="copy(index)">
            <Icon icon="ep:copy-document" width="13" />
          </el-button>
          <el-button link size="small" type="danger" @click="remove(index)">删除</el-button>
        </div>

        <el-form label-width="84px" label-position="left" size="small">
          <div class="form-grid">
            <el-form-item label="事件名" required>
              <el-input :model-value="event.name" placeholder="如 change / click" @update:model-value="value => patch(index, { name: value })" />
            </el-form-item>
            <el-form-item label="显示标签">
              <el-input :model-value="event.label" placeholder="事件面板显示文本" @update:model-value="value => patch(index, { label: value })" />
            </el-form-item>
          </div>
          <el-form-item label="适用平台">
            <el-select :model-value="event.platform || []" multiple placeholder="双端通用" size="small" style="width: 100%" @update:model-value="value => patch(index, { platform: value?.length ? value : undefined })">
              <el-option label="PC" value="pc" />
              <el-option label="移动" value="mobile" />
            </el-select>
          </el-form-item>
          <el-form-item label="事件说明">
            <el-input
              :model-value="event.description"
              type="textarea"
              :rows="2"
              placeholder="事件触发时机说明"
              @update:model-value="value => patch(index, { description: value || undefined })"
            />
          </el-form-item>
          <el-form-item label="回调参数">
            <div class="params">
              <div class="params-head">
                <span>参数名</span>
                <span>类型</span>
                <span>说明</span>
                <span />
              </div>
              <div v-for="(param, paramIndex) in event.params || []" :key="paramIndex" class="params-row">
                <el-input :model-value="param.name" size="small" @update:model-value="value => patchParam(index, paramIndex, { name: value })" />
                <el-input :model-value="param.type" size="small" @update:model-value="value => patchParam(index, paramIndex, { type: value })" />
                <el-input :model-value="param.description" size="small" @update:model-value="value => patchParam(index, paramIndex, { description: value })" />
                <el-button link size="small" type="danger" @click="removeParam(index, paramIndex)">
                  <Icon icon="ep:delete" width="13" />
                </el-button>
              </div>
              <el-button size="small" plain @click="addParam(index)">+ 添加参数</el-button>
            </div>
          </el-form-item>
        </el-form>
      </el-collapse-item>
    </el-collapse>
    <el-empty v-if="!list.length" description="尚未配置事件" :image-size="60" />
    <el-button size="small" type="primary" plain @click="add">+ 添加事件</el-button>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import type { EventConfigItem, EventParam } from "@/components/designer/types";
import { cloneListItem, createEventConfig, createEventParam, moveListItem, patchListItem, removeListItem, replaceListItem } from "./metaModel";

defineOptions({ name: "MetaEventsEditor" });

const props = defineProps<{ list: EventConfigItem[] }>();
const emit = defineEmits<{ "update:list": [list: EventConfigItem[]] }>();

const activeNames = ref<string[]>([]);

function commit(next: EventConfigItem[]) {
  emit("update:list", next);
}

function patch(index: number, value: Partial<EventConfigItem>) {
  commit(patchListItem(props.list, index, value));
}

function add() {
  const next = [...props.list, createEventConfig()];
  commit(next);
  activeNames.value = [...activeNames.value, String(next.length - 1)];
}

function remove(index: number) {
  commit(removeListItem(props.list, index));
}

function move(index: number, offset: -1 | 1) {
  commit(moveListItem(props.list, index, offset));
}

function copy(index: number) {
  commit(cloneListItem(props.list, index));
}

function patchParam(index: number, paramIndex: number, value: Partial<EventParam>) {
  const event = props.list[index];
  const params = patchListItem(event?.params, paramIndex, value);
  commit(replaceListItem(props.list, index, { ...event, params }));
}

function addParam(index: number) {
  const event = props.list[index];
  commit(replaceListItem(props.list, index, { ...event, params: [...(event.params ?? []), createEventParam()] }));
}

function removeParam(index: number, paramIndex: number) {
  const event = props.list[index];
  commit(replaceListItem(props.list, index, { ...event, params: removeListItem(event.params, paramIndex) }));
}
</script>

<style scoped lang="scss">
.event-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.event-title__name {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.event-title code {
  font-size: 12px;
  color: var(--el-color-primary);
}

.event-actions {
  display: flex;
  justify-content: flex-end;
  gap: 2px;
  margin-bottom: 6px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 12px;
}

.params {
  width: 100%;
}

.params-head,
.params-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 110px minmax(0, 1.4fr) 32px;
  gap: 6px;
  align-items: center;
}

.params-head {
  padding-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.params-row {
  margin-bottom: 6px;
}
</style>
