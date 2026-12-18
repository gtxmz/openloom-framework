<template>
  <div class="series-config-editor">
    <div v-for="(item, index) in seriesList" :key="index" class="series-item">
      <div class="series-header">
        <span class="series-index">{{ item.name || `系列 ${index + 1}` }}</span>
        <el-button type="danger" :icon="Delete" link size="small" @click="removeSeries(index)" />
      </div>
      <el-form label-position="top" size="small">
        <el-form-item label="名称">
          <el-input v-model="item.name" placeholder="系列名称" @change="emitUpdate" />
        </el-form-item>
        <el-form-item label="数据来源">
          <el-select v-model="item.dataSource" @change="emitUpdate" style="width: 100%">
            <el-option label="静态数据" value="static" />
            <el-option label="接口数据" value="api" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="item.dataSource !== 'api'" label="数据">
          <div class="series-data-wrapper">
            <div v-if="item.dataStr" class="code-preview">
              <pre class="code-preview-text">{{ previewData(item.dataStr) }}</pre>
            </div>
            <el-button type="primary" size="small" @click="openDataEditor(index)">
              <el-icon><Edit /></el-icon>
              {{ item.dataStr ? "编辑数据" : "编写数据" }}
            </el-button>
            <el-button v-if="item.dataStr" size="small" type="danger" plain @click="clearData(index)">清除</el-button>
          </div>
        </el-form-item>
        <template v-else>
          <el-form-item label="数据接口">
            <el-select
              v-model="item.apiId"
              @change="emitUpdate"
              style="width: 100%"
              placeholder="请选择接口"
              clearable
              filterable
            >
              <el-option v-for="api in globalApiList" :key="api.id" :label="api.name" :value="api.id">
                <span>{{ api.name }}</span>
                <span style="float: right; color: #909399; font-size: 12px">{{ api.id }}</span>
              </el-option>
            </el-select>
          </el-form-item>
          <el-form-item>
            <template #label>
              <span>
                数据字段
                <el-tooltip placement="top">
                  <template #content>
                    <div style="white-space: pre-line; max-width: 300px; line-height: 1.6">
                      从接口响应 JSON 中按路径提取数据，用 .
                      分隔层级；留空则使用整个响应数据。点击左侧刷新按钮可自动获取接口字段列表
                    </div>
                  </template>
                  <el-icon :size="12" style="margin-left: 4px; cursor: help; vertical-align: middle">
                    <QuestionFilled />
                  </el-icon>
                </el-tooltip>
              </span>
            </template>
            <DataFieldSelector
              :model-value="item.apiField"
              :api-id="item.apiId"
              placeholder="留空表示整个响应数据"
              @update:model-value="onApiFieldChange(index, $event)"
            />
          </el-form-item>
        </template>
        <el-form-item label="颜色">
          <el-color-picker v-model="item.color" @change="emitUpdate" />
          <span style="margin-left: 8px; font-size: 12px; color: var(--el-text-color-secondary)">留空则自动分配</span>
        </el-form-item>
        <el-form-item label="图表类型">
          <el-select v-model="item.type" @change="emitUpdate" style="width: 100%">
            <el-option label="跟随主图表" value="follow" />
            <el-option label="折线图" value="line" />
            <el-option label="柱状图" value="bar" />
          </el-select>
        </el-form-item>
        <el-form-item label="堆叠组名">
          <el-input v-model="item.stack" placeholder="相同名称的系列将堆叠" @change="emitUpdate" />
        </el-form-item>
        <el-form-item label="Y轴">
          <el-select v-model="item.yAxisIndex" @change="emitUpdate" style="width: 100%">
            <el-option label="左轴" :value="0" />
            <el-option label="右轴" :value="1" />
          </el-select>
        </el-form-item>
      </el-form>
    </div>
    <el-button type="primary" plain size="small" :icon="Plus" style="width: 100%" @click="addSeries">添加系列</el-button>

    <!-- 静态数据 JSON 可视化编辑对话框 -->
    <JsonPropEditor
      v-model:visible="dataDialogVisible"
      title="系列数据"
      tips="静态数据为 JSON 数组，每项对应一个数据点，如 [100, 200, 300]；清空全部内容后确定表示清除数据"
      :initial-value="editingInitialValue"
      @confirm="onDataConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, inject } from "vue";
import type { Ref } from "vue";
import { Delete, Edit, Plus, QuestionFilled } from "@element-plus/icons-vue";
import DataFieldSelector from "../../panels/DataFieldSelector.vue";
import JsonPropEditor from "../../panels/JsonPropEditor.vue";
import { useDesigner } from "../../hooks/useDesigner";
import type { PageSchema, ApiDefinition } from "../../types";

interface SeriesItem {
  name: string;
  dataSource: "static" | "api";
  dataStr: string;
  apiId: string;
  apiField: string;
  color: string;
  type: string;
  stack: string;
  yAxisIndex: number;
}

interface SeriesData {
  name: string;
  dataSource: "static" | "api";
  data: any[];
  apiId: string;
  apiField: string;
  color: string;
  type: string;
  stack: string;
  yAxisIndex: number;
}

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

// 全局接口管理
const designerContext = useDesigner();
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const globalApiList = computed<ApiDefinition[]>(() => pageSchema?.value?.apis || designerContext?.pageSchema?.apis || []);

function parseModelValue(val: string): SeriesItem[] {
  try {
    const parsed = JSON.parse(val || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map((s: any) => ({
      name: s.name || "",
      dataSource: s.dataSource || "static",
      dataStr: JSON.stringify(s.data || []),
      apiId: s.apiId || "",
      apiField: s.apiField || "",
      color: s.color || "",
      type: s.type || "follow",
      stack: s.stack || "",
      yAxisIndex: s.yAxisIndex ?? 0
    }));
  } catch {
    return [];
  }
}

function toSeriesData(items: SeriesItem[]): SeriesData[] {
  return items.map(item => {
    let data: any[];
    try {
      data = JSON.parse(item.dataStr || "[]");
    } catch {
      data = [];
    }
    return {
      name: item.name,
      dataSource: item.dataSource,
      data,
      apiId: item.apiId,
      apiField: item.apiField,
      color: item.color,
      type: item.type,
      stack: item.stack,
      yAxisIndex: item.yAxisIndex
    };
  });
}

const seriesList = ref<SeriesItem[]>(parseModelValue(props.modelValue));

watch(
  () => props.modelValue,
  val => {
    const parsed = parseModelValue(val);
    if (JSON.stringify(parsed) !== JSON.stringify(seriesList.value)) {
      seriesList.value = parsed;
    }
  }
);

function emitUpdate() {
  emit("update:modelValue", JSON.stringify(toSeriesData(seriesList.value), null, 2));
}

function addSeries() {
  seriesList.value.push({
    name: `系列${seriesList.value.length + 1}`,
    dataSource: "static",
    dataStr: "[]",
    apiId: "",
    apiField: "",
    color: "",
    type: "follow",
    stack: "",
    yAxisIndex: 0
  });
  emitUpdate();
}

function removeSeries(index: number) {
  seriesList.value.splice(index, 1);
  emitUpdate();
}

function onApiFieldChange(index: number, value: string) {
  seriesList.value[index].apiField = value;
  emitUpdate();
}

// ---- 静态数据 JSON 可视化编辑 ----

const dataDialogVisible = ref(false);
// 当前正在编辑的系列下标（-1 表示未在编辑）
const editingIndex = ref(-1);

/** 对话框初始值：解析当前系列的静态数据（成功 → 数组/对象，自动进入树形模式；失败 → undefined） */
const editingInitialValue = computed<any>(() => {
  const item = seriesList.value[editingIndex.value];
  if (!item) return undefined;
  try {
    return JSON.parse(item.dataStr || "");
  } catch {
    return undefined;
  }
});

/** 摘要预览：超长截断 */
function previewData(str: string): string {
  const s = str || "";
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
}

function openDataEditor(index: number) {
  editingIndex.value = index;
  dataDialogVisible.value = true;
}

/** 对话框确认：写回静态数据并同步外部（空内容 = 清除数据，与原 textarea 清空语义一致） */
function onDataConfirm(text: string) {
  const item = seriesList.value[editingIndex.value];
  if (!item) return;
  item.dataStr = text;
  emitUpdate();
}

function clearData(index: number) {
  seriesList.value[index].dataStr = "";
  emitUpdate();
}
</script>

<style scoped lang="scss">
.series-config-editor {
  width: 100%;

  .series-item {
    border: 1px solid var(--el-border-color-light);
    border-radius: 4px;
    padding: 8px;
    margin-bottom: 8px;

    .series-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;

      .series-index {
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

    :deep(.el-form-item__content) {
      width: 100%;
    }

    .series-data-wrapper {
      width: 100%;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: flex-start;

      .code-preview {
        width: 100%;
        background: #f5f7fa;
        border: 1px solid #ebeef5;
        border-radius: 4px;
        padding: 6px 8px;
        margin-bottom: 2px;
        max-height: 60px;
        overflow: hidden;

        .code-preview-text {
          font-family: monospace;
          font-size: 11px;
          color: #606266;
          line-height: 1.4;
          margin: 0;
          white-space: pre-wrap;
          word-break: break-all;
        }
      }
    }
  }
}
</style>
