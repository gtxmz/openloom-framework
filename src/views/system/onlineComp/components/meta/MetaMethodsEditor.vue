<template>
  <div class="methods-editor">
    <el-collapse v-model="activeNames">
      <el-collapse-item v-for="(method, index) in list" :key="index" :name="String(index)">
        <template #title>
          <div class="method-title">
            <span class="method-title__name">{{ method.label || method.name || "未命名方法" }}</span>
            <code v-if="method.name">{{ method.name }}()</code>
          </div>
        </template>
        <div class="method-actions">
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
            <el-form-item label="方法名" required>
              <el-input :model-value="method.name" placeholder="如 focus / reset" @update:model-value="value => patch(index, { name: value })" />
            </el-form-item>
            <el-form-item label="显示标签">
              <el-input :model-value="method.label" placeholder="事件动作选择面板显示文本" @update:model-value="value => patch(index, { label: value })" />
            </el-form-item>
            <el-form-item label="返回说明">
              <el-input :model-value="method.returns" placeholder="如 Promise<void>" @update:model-value="value => patch(index, { returns: value || undefined })" />
            </el-form-item>
            <el-form-item label="适用平台">
              <el-select
                :model-value="method.platform || []"
                multiple
                placeholder="双端通用"
                size="small"
                style="width: 100%"
                @update:model-value="value => patch(index, { platform: value?.length ? value : undefined })"
              >
                <el-option label="PC" value="pc" />
                <el-option label="移动" value="mobile" />
              </el-select>
            </el-form-item>
          </div>
          <el-form-item label="方法说明">
            <el-input
              :model-value="method.description"
              type="textarea"
              :rows="2"
              placeholder="调用效果与注意事项"
              @update:model-value="value => patch(index, { description: value || undefined })"
            />
          </el-form-item>
          <el-form-item label="方法参数">
            <div class="params">
              <div class="params-head">
                <span>参数名</span>
                <span>类型</span>
                <span>说明</span>
                <span class="center">可选</span>
                <span />
              </div>
              <div v-for="(param, paramIndex) in method.params || []" :key="paramIndex" class="params-row">
                <el-input :model-value="param.name" size="small" @update:model-value="value => patchParam(index, paramIndex, { name: value })" />
                <el-input :model-value="param.type" size="small" @update:model-value="value => patchParam(index, paramIndex, { type: value })" />
                <el-input :model-value="param.description" size="small" @update:model-value="value => patchParam(index, paramIndex, { description: value })" />
                <div class="center">
                  <el-switch
                    :model-value="param.optional === true"
                    size="small"
                    @update:model-value="value => patchParam(index, paramIndex, { optional: value ? true : undefined })"
                  />
                </div>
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
    <el-empty v-if="!list.length" description="尚未暴露方法" :image-size="60" />
    <el-button size="small" type="primary" plain @click="add">+ 添加方法</el-button>
    <div class="methods-hint">
      暴露的方法可通过页面事件动作 <code>api.callMethod(组件ID, 方法名)</code> 调用；SFC 需 defineExpose 同名方法。
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import type { OnlineMaterialMeta } from "@/components/designer/online/types";
import { cloneListItem, createMethod, moveListItem, patchListItem, removeListItem, replaceListItem } from "./metaModel";

defineOptions({ name: "MetaMethodsEditor" });

type MethodItem = NonNullable<OnlineMaterialMeta["methods"]>[number];
type MethodParam = NonNullable<MethodItem["params"]>[number];

const props = defineProps<{ list: MethodItem[] }>();
const emit = defineEmits<{ "update:list": [list: MethodItem[]] }>();

const activeNames = ref<string[]>([]);

function commit(next: MethodItem[]) {
  emit("update:list", next);
}

function patch(index: number, value: Partial<MethodItem>) {
  commit(patchListItem(props.list, index, value) as MethodItem[]);
}

function add() {
  const next = [...props.list, createMethod()] as MethodItem[];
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

function patchParam(index: number, paramIndex: number, value: Partial<MethodParam>) {
  const method = props.list[index];
  commit(replaceListItem(props.list, index, { ...method, params: patchListItem(method.params, paramIndex, value) }));
}

function addParam(index: number) {
  const method = props.list[index];
  const params: MethodParam[] = [...(method.params ?? []), { name: "", type: "any", description: "" }];
  commit(replaceListItem(props.list, index, { ...method, params }));
}

function removeParam(index: number, paramIndex: number) {
  const method = props.list[index];
  commit(replaceListItem(props.list, index, { ...method, params: removeListItem(method.params, paramIndex) }));
}
</script>

<style scoped lang="scss">
.method-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.method-title__name {
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.method-title code {
  font-size: 12px;
  color: var(--el-color-primary);
}

.method-actions {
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
  grid-template-columns: minmax(0, 1fr) 100px minmax(0, 1.4fr) 44px 32px;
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

.center {
  display: flex;
  justify-content: center;
}

.methods-hint {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);

  code {
    padding: 1px 4px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}
</style>
