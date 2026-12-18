<template>
  <div class="api-sources-editor">
    <div v-for="(item, index) in sources" :key="index" class="api-source-item">
      <div class="api-source-header">
        <span class="api-source-index">接口 {{ index + 1 }}</span>
        <el-button type="danger" :icon="Delete" link size="small" @click="removeSource(index)" />
      </div>
      <el-form label-position="top" size="small">
        <el-form-item label="名称">
          <el-input v-model="item.name" placeholder="接口名称" @change="emitUpdate" />
        </el-form-item>
        <el-form-item label="接口地址">
          <el-input v-model="item.url" placeholder="/api/xxx" @change="emitUpdate" />
        </el-form-item>
        <el-form-item label="请求方法">
          <el-select v-model="item.method" @change="emitUpdate" style="width: 100%">
            <el-option label="GET" value="get" />
            <el-option label="POST" value="post" />
          </el-select>
        </el-form-item>
      </el-form>
    </div>
    <el-button type="primary" plain size="small" :icon="Plus" style="width: 100%" @click="addSource"> 添加接口 </el-button>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { Delete, Plus } from "@element-plus/icons-vue";

interface ApiSource {
  name: string;
  url: string;
  method: string;
  params?: Record<string, any>;
}

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const sources = ref<ApiSource[]>([]);

// 从 modelValue 同步到本地状态
function parseModelValue(val: string): ApiSource[] {
  try {
    const parsed = JSON.parse(val || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

sources.value = parseModelValue(props.modelValue);

watch(
  () => props.modelValue,
  val => {
    const parsed = parseModelValue(val);
    // 避免循环更新：仅在内容实际不同时才同步
    if (JSON.stringify(parsed) !== JSON.stringify(sources.value)) {
      sources.value = parsed;
    }
  }
);

function emitUpdate() {
  emit("update:modelValue", JSON.stringify(sources.value, null, 2));
}

function addSource() {
  sources.value.push({ name: "", url: "", method: "get" });
  emitUpdate();
}

function removeSource(index: number) {
  sources.value.splice(index, 1);
  emitUpdate();
}
</script>

<style scoped lang="scss">
.api-sources-editor {
  width: 100%;

  .api-source-item {
    border: 1px solid var(--el-border-color-light);
    border-radius: 4px;
    padding: 8px;
    margin-bottom: 8px;

    .api-source-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;

      .api-source-index {
        font-size: 12px;
        font-weight: bold;
        color: var(--el-text-color-secondary);
      }
    }

    :deep(.el-form) {
      width: 100%;
    }

    :deep(.el-form-item) {
      margin-bottom: 8px;
    }

    :deep(.el-form-item__label) {
      font-size: 12px;
      padding-bottom: 2px;
    }
  }
}
</style>
