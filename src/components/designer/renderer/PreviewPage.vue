<template>
  <div class="preview-page">
    <div class="preview-header">
      <span>页面预览 - {{ pageSchema?.pageName }}</span>
      <el-button size="small" @click="goBack">返回设计器</el-button>
    </div>
    <div class="preview-body">
      <PageRenderer
        v-if="pageSchema"
        ref="rendererRef"
        :schema="pageSchema"
        :initial-data="initialData"
        @submit="handleSubmit"
        @change="handleChange"
      />
      <el-empty v-else description="无效的页面配置" />
    </div>

    <!-- 底部数据展示区 -->
    <div class="preview-footer">
      <el-collapse>
        <el-collapse-item title="表单数据">
          <pre class="data-display">{{ JSON.stringify(currentData, null, 2) }}</pre>
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, provide } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import type { PageSchema } from "../types";
import PageRenderer from "./PageRenderer.vue";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "../hooks/useRuntimeState";

const router = useRouter();
const pageSchema = ref<PageSchema | null>(null);
const rendererRef = ref<InstanceType<typeof PageRenderer>>();
const initialData = ref<Record<string, any>>({});
const currentData = ref<Record<string, any>>({});

// 提供独立的运行时状态存储
provide(RUNTIME_STATES_KEY, createRuntimeStates());

onMounted(() => {
  // 从 sessionStorage 获取预览数据
  const schemaStr = sessionStorage.getItem("designer_preview_schema");
  if (schemaStr) {
    try {
      pageSchema.value = JSON.parse(schemaStr);
    } catch (e) {
      console.error("解析预览Schema失败", e);
    }
  }
});

function handleSubmit(data: Record<string, any>) {
  currentData.value = data;
  ElMessage.success("表单提交成功！数据已显示在底部");
}

function handleChange(_field: string, _value: any, data: Record<string, any>) {
  currentData.value = data;
}

function goBack() {
  router.back();
}
</script>

<style scoped>
.preview-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  font-weight: bold;
}

.preview-body {
  flex: 1;
  overflow: auto;
  padding: 20px;
  background: #f5f7fa;
}

.preview-footer {
  border-top: 1px solid #e4e7ed;
  padding: 12px 20px;
  max-height: 200px;
  overflow: auto;
  background: #fff;
}

.data-display {
  font-size: 12px;
  background: #f5f7fa;
  padding: 12px;
  border-radius: 4px;
  overflow: auto;
}
</style>
