<template>
  <el-dialog
    :model-value="modelValue"
    :title="`节点预览：${nodeName || nodeType}`"
    width="860px"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="value => emit('update:modelValue', value)"
  >
    <div class="df-preview">
      <div class="df-preview__toolbar">
        <span class="df-preview__label">行数</span>
        <el-select v-model="limit" class="df-preview__limit">
          <el-option v-for="option in LIMIT_OPTIONS" :key="option" :label="`${option} 行`" :value="option" />
        </el-select>
        <span class="df-preview__label">超时</span>
        <el-select v-model="timeoutSeconds" class="df-preview__limit">
          <el-option v-for="option in TIMEOUT_OPTIONS" :key="option" :label="`${option} 秒`" :value="option" />
        </el-select>
        <el-popover placement="bottom-start" :width="420" trigger="click">
          <template #reference>
            <el-button class="df-preview__inputs-btn">
              <Icon icon="carbon:settings-adjust" width="14" height="14" />
              预览入参（{{ activeInputCount }}）
            </el-button>
          </template>
          <div class="df-preview__inputs">
            <div class="df-preview__inputs-hint">{{ templateHint }}</div>
            <div v-for="(item, index) in inputs" :key="index" class="df-preview__input-row">
              <el-input v-model="item.key" placeholder="变量名" class="df-preview__input-key" />
              <el-input v-model="item.value" placeholder="值" class="df-preview__input-value" />
              <el-button text class="df-preview__input-del" :disabled="inputs.length <= 1" @click="removeInput(index)">
                <Icon icon="ep:delete" width="14" height="14" />
              </el-button>
            </div>
            <el-button text type="primary" size="small" @click="addInput">
              <Icon icon="ep:plus" width="12" height="12" />
              添加变量
            </el-button>
          </div>
        </el-popover>
        <span class="df-preview__spacer" />
        <el-button type="primary" :loading="loading" @click="runPreview">执行预览</el-button>
      </div>

      <el-alert
        v-if="result?.missingVars?.length"
        :closable="false"
        show-icon
        type="warning"
        class="df-preview__alert"
        :title="`以下变量在预览中缺失，已按 NULL 绑定：${result.missingVars.join('、')}`"
      />
      <el-alert
        v-if="result?.errorMessage"
        :closable="false"
        show-icon
        type="error"
        class="df-preview__alert"
        :title="result.errorMessage"
      />

      <template v-if="result && !result.errorMessage">
        <el-tabs v-model="activeTab" class="df-preview__tabs">
          <el-tab-pane label="预览结果" name="rows">
            <div class="df-preview__summary">
              <span>共 {{ result.rows?.length ?? 0 }} 行</span>
              <span>耗时 {{ formatDuration(result.durationMs) }}</span>
              <span>列 {{ result.columns?.length ?? 0 }} 个</span>
            </div>
            <el-table :data="result.rows ?? []" border size="small" class="df-preview__table" max-height="380">
              <el-table-column
                v-for="column in result.columns ?? []"
                :key="column.name"
                :prop="column.name"
                min-width="140"
                show-overflow-tooltip
              >
                <template #header>
                  <span class="df-preview__col-head">
                    <span>{{ column.name }}</span>
                    <span v-if="column.kind" class="df-preview__col-kind">{{ column.kind }}</span>
                  </span>
                </template>
                <template #default="scope">{{ formatCell(scope.row?.[column.name]) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
          <el-tab-pane v-if="hasRawBody" label="原始响应" name="raw">
            <pre class="df-preview__code">{{ result.rawBody }}</pre>
          </el-tab-pane>
          <el-tab-pane v-if="hasExtracted" label="JSONPath 处理结果" name="extracted">
            <pre class="df-preview__code">{{ prettyExtracted }}</pre>
          </el-tab-pane>
        </el-tabs>
      </template>
      <div v-else-if="!loading && !result?.errorMessage" class="df-preview__empty">点击「执行预览」取少量数据查看结果</div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Icon } from "@iconify/vue/offline";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 节点预览对话框：按单个节点当前配置取少量数据（限行/限时、只读），不落运行实例。
 * <p>仅对后端声明 previewable 的节点开放（无上游输入、非写节点）；
 * `{{ }}` 中缺失的变量按 NULL 绑定，并在结果区回告。</p>
 */
defineOptions({ name: "PreviewNodeDialog" });

const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    modelValue: boolean;
    /** 节点类型（builtin:* / biz:*） */
    nodeType: string;
    /** 节点ID（结果回流标注用） */
    nodeId?: string;
    /** 节点名称（标题展示） */
    nodeName?: string;
    /** 节点配置（与画布中该节点 properties 同构） */
    properties: Record<string, any>;
  }>(),
  { nodeId: "", nodeName: "" }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  /** 预览完成（结果回流给宿主，用于补上下文变量的类型与示例值） */
  (e: "sampled", payload: { nodeId: string; result: DataFlowPreviewResult }): void;
}>();

const LIMIT_OPTIONS = [20, 50, 100, 200];
const TIMEOUT_OPTIONS = [15, 30, 60];

const templateHint = "用于 {{ }} 表达式求值；缺失变量按 NULL 绑定并在结果中回告";

const limit = ref(50);
const timeoutSeconds = ref(15);
const inputs = ref<Array<{ key: string; value: string }>>([{ key: "", value: "" }]);
const result = ref<DataFlowPreviewResult | null>(null);
const loading = ref(false);
const activeTab = ref("rows");

/** 是否回传了原始响应（API 读取节点） */
const hasRawBody = computed(() => result.value?.rawBody !== undefined && result.value?.rawBody !== null);

/** 是否回传了 JSONPath 提取结果（API 读取节点） */
const hasExtracted = computed(
  () => result.value?.extractedJson !== undefined && result.value?.extractedJson !== null
);

/** 提取结果美化展示（非法 JSON 时按原文） */
const prettyExtracted = computed(() => {
  const text = result.value?.extractedJson ?? "";
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
});

const activeInputCount = computed(() => inputs.value.filter(item => item.key?.trim()).length);

const addInput = () => {
  inputs.value.push({ key: "", value: "" });
};

const removeInput = (index: number) => {
  inputs.value.splice(index, 1);
};

const collectInputVars = (): Record<string, any> => {
  const vars: Record<string, any> = {};
  inputs.value.forEach(item => {
    if (item.key?.trim()) vars[item.key.trim()] = item.value;
  });
  return vars;
};

const runPreview = async () => {
  if (!props.nodeType) return;
  loading.value = true;
  try {
    const res = await dataFlow().preview({
      nodeType: props.nodeType,
      properties: props.properties ?? {},
      limit: limit.value,
      timeoutSeconds: timeoutSeconds.value,
      inputVars: collectInputVars()
    });
    result.value = res.data;
    activeTab.value = "rows";
    if (res.data) {
      emit("sampled", { nodeId: props.nodeId, result: res.data });
    }
  } finally {
    loading.value = false;
  }
};

const formatDuration = (ms?: number): string => {
  if (ms === undefined || ms === null) return "-";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
};

const formatCell = (value: any): string => {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

/** 每次打开重置结果，避免展示上一次节点的数据 */
watch(
  () => props.modelValue,
  visible => {
    if (visible) {
      result.value = null;
      activeTab.value = "rows";
    }
  }
);
</script>

<style scoped lang="scss">
.df-preview {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.df-preview__toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
}

.df-preview__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-preview__limit {
  width: 96px;
}

.df-preview__inputs-btn {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.df-preview__spacer {
  flex: 1;
}

.df-preview__inputs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.df-preview__inputs-hint {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-preview__input-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.df-preview__input-key {
  width: 140px;
}

.df-preview__input-value {
  flex: 1;
  min-width: 0;
}

.df-preview__input-del {
  flex: none;
  width: 24px;
  height: 24px;
  padding: 0;
}

.df-preview__alert {
  margin: 0;
}

.df-preview__summary {
  display: flex;
  gap: 16px;
  align-items: center;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.df-preview__tabs {
  :deep(.el-tabs__header) {
    margin-bottom: 12px;
  }
}

.df-preview__table {
  width: 100%;
}

.df-preview__code {
  max-height: 380px;
  padding: 10px 12px;
  margin: 0;
  overflow: auto;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-preview__col-head {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.df-preview__col-kind {
  padding: 0 4px;
  font-size: 11px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 3px;
}

.df-preview__empty {
  padding: 32px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
