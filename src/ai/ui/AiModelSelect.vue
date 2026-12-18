<template>
  <el-select
    :model-value="modelValue"
    :loading="loading"
    :disabled="disabled"
    placeholder="选择对话模型"
    class="ai-model-select"
    @update:model-value="onChange"
  >
    <el-option v-for="item in options" :key="item.id" :label="item.name" :value="item.id">
      <span>{{ item.name }}</span>
      <span class="ai-model-select__meta">{{ item.modelName }}</span>
    </el-option>
  </el-select>
</template>

<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { aiModelApi } from "@/api/modules/system/ai";

defineOptions({ name: "AiModelSelect" });

defineProps<{
  modelValue?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const options = ref<AiModelVO[]>([]);
const loading = ref(false);

onMounted(() => {
  void load();
});

/** 只列出启用且声明支持工具调用的对话模型（能力列为空按不支持处理） */
async function load() {
  loading.value = true;
  try {
    const { data } = await aiModelApi().getList({ pageNum: 1, pageSize: 200, type: "DIALOG", enabled: true });
    options.value = (data?.data ?? []).filter(model => model.supportTools === true);
  } finally {
    loading.value = false;
  }
}

function onChange(value: string) {
  emit("update:modelValue", value);
}
</script>

<style lang="scss" scoped>
.ai-model-select {
  width: 176px;
}
.ai-model-select__meta {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
