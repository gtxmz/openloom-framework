<template>
  <div class="df-panel">
    <div class="df-panel__body">
      <DataFlowEditor
        v-if="editorReady"
        ref="editorRef"
        :model-value="modelValue"
        :node-types="nodeTypes"
        :datasources="datasources"
        :template-vars="templateVars"
        :context-vars="contextVars"
        :sample-columns="sampleColumns"
        :failure-policy="failurePolicy"
        :materialize-budget="materializeBudget"
        :scene="scene"
        @update:failure-policy="onFailurePolicyChange"
        @change="onCanvasChange"
        @node-preview="onNodePreview"
        @help="openNodeHelp"
      >
        <template #toolbar-extra>
          <el-tag size="small" class="df-panel__scene">{{ sceneLabel }}</el-tag>
          <el-tooltip content="使用帮助" placement="top">
            <el-button class="df-panel__btn df-panel__btn--icon" @click="openHelpCenter">
              <Icon icon="carbon:help" width="20" height="20" />
            </el-button>
          </el-tooltip>
          <el-tooltip content="上下文变量" placement="top">
            <el-button class="df-panel__btn df-panel__btn--icon" @click="varsVisible = true">
              <Icon icon="carbon:data-reference" width="20" height="20" />
            </el-button>
          </el-tooltip>
          <el-tooltip content="校验定义合法性" placement="top">
            <el-button class="df-panel__btn df-panel__btn--icon" :disabled="validating" @click="runValidate">
              <el-icon v-if="validating" class="is-loading"><Loading /></el-icon>
              <Icon v-else icon="ep:circle-check" width="20" height="20" />
            </el-button>
          </el-tooltip>
          <el-tooltip :content="runStatusCount ? '清除画布上的试运行状态与行数' : '当前没有可清除的试运行状态'" placement="top">
            <span class="df-panel__btn-wrap">
              <el-button
                class="df-panel__btn df-panel__btn--icon"
                :disabled="!runStatusCount"
                @click="clearRunStatuses"
              >
                <Icon icon="carbon:clean" width="20" height="20" />
              </el-button>
            </span>
          </el-tooltip>
          <el-button class="df-panel__btn" type="primary" :loading="testing" @click="openTestRun">
            <Icon icon="carbon:play" width="14" height="14" />
            试运行
          </el-button>
        </template>
      </DataFlowEditor>
      <div v-else class="df-panel__loading">
        <el-icon class="is-loading"><Loading /></el-icon>
        <span>节点库加载中…</span>
      </div>
    </div>

    <!-- 试运行抽屉 -->
    <el-drawer v-model="testVisible" title="试运行" size="680px" append-to-body :close-on-click-modal="false">
      <div class="df-test">
        <div class="df-test__section">
          <div class="df-test__section-title">入参（进入变量通道）</div>
          <div v-for="(item, index) in testInputs" :key="index" class="df-test__input-row">
            <el-input v-model="item.key" placeholder="参数名" class="df-test__input-key" />
            <el-input v-model="item.value" placeholder="参数值" class="df-test__input-value" />
            <el-tooltip content="删除该参数" placement="top">
              <el-button text class="df-test__icon-btn" :disabled="testInputs.length <= 1" @click="removeTestInput(index)">
                <Icon icon="ep:delete" width="16" height="16" />
              </el-button>
            </el-tooltip>
          </div>
          <el-button text type="primary" @click="addTestInput">
            <Icon icon="ep:plus" width="14" height="14" />
            添加参数
          </el-button>
        </div>

        <div class="df-test__actions">
          <el-button type="primary" :loading="testing" @click="runTest">执行试运行</el-button>
          <span class="df-test__hint">试运行不落运行记录，写节点自动转为 dry-run（只渲染语句不执行）</span>
        </div>

        <template v-if="testResult">
          <div class="df-test__summary">
            <el-tag :type="runStatusTagType(testResult.status)">{{ runStatusLabel(testResult.status) }}</el-tag>
            <span>耗时 {{ formatDuration(testResult.durationMs) }}</span>
            <span>读取 {{ testResult.rowsRead ?? 0 }} 行</span>
            <span>写入 {{ testResult.rowsWritten ?? 0 }} 行</span>
          </div>
          <el-alert
            v-if="testResult.errorMessage"
            :closable="false"
            :title="testResult.errorMessage"
            show-icon
            type="error"
            class="df-test__error"
          />

          <div class="df-test__section">
            <div class="df-test__section-title">节点执行</div>
            <el-table :data="testResult.nodes" border size="small" class="df-test__nodes">
              <el-table-column label="名称" min-width="120" prop="nodeName" show-overflow-tooltip />
              <el-table-column label="状态" width="90">
                <template #default="scope">
                  <el-tag :type="nodeStatusTagType(scope.row.status)" size="small">
                    {{ nodeStatusLabel(scope.row.status) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="耗时" width="90">
                <template #default="scope">{{ formatDuration(scope.row.durationMs) }}</template>
              </el-table-column>
              <el-table-column label="入/出行数" width="110">
                <template #default="scope">{{ scope.row.rowsIn ?? "-" }} / {{ scope.row.rowsOut ?? "-" }}</template>
              </el-table-column>
              <el-table-column label="样例" width="80">
                <template #default="scope">
                  <el-button
                    v-if="testResult?.samples?.[scope.row.nodeId]"
                    link
                    type="primary"
                    @click="openSample(scope.row as DataFlowRunNode)"
                    >查看</el-button
                  >
                  <span v-else class="df-test__muted">-</span>
                </template>
              </el-table-column>
              <el-table-column label="错误" min-width="160" prop="errorMessage" show-overflow-tooltip />
            </el-table>
          </div>

          <div v-if="testResult.logs?.length" class="df-test__section">
            <div class="df-test__section-title">运行日志</div>
            <div class="df-test__logs">
              <div v-for="(line, index) in testResult.logs" :key="index" class="df-test__log-line">{{ line }}</div>
            </div>
          </div>

          <div v-if="testResult.vars && Object.keys(testResult.vars).length" class="df-test__section">
            <div class="df-test__section-title">变量通道快照</div>
            <pre class="df-test__pre">{{ prettyJson(testResult.vars) }}</pre>
          </div>
        </template>
      </div>
    </el-drawer>

    <!-- 样例查看 -->
    <el-dialog v-model="sampleVisible" :title="`样例数据：${sampleNodeName}`" width="720px" append-to-body>
      <pre class="df-test__pre df-test__pre--sample">{{ sampleText }}</pre>
    </el-dialog>

    <!-- 上下文变量面板 -->
    <ContextVarsDrawer v-model="varsVisible" :variables="contextVars" :scene="scene" />

    <!-- 使用帮助 -->
    <DataFlowHelpDrawer v-model="helpVisible" :scene="scene" :budget="materializeBudget" :initial-type="helpType" />
  </div>
</template>

<script setup lang="ts">
import { computed, h, onMounted, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import { Loading } from "@element-plus/icons-vue";
import DataFlowEditor from "./index.vue";
import DataFlowHelpDrawer from "./help/DataFlowHelpDrawer.vue";
import ContextVarsDrawer from "./help/ContextVarsDrawer.vue";
import { dataFlow } from "@/api/modules/system/dataFlow";
import { collectContextVars, javaTypeOfColumn, type ContextVarApiParam, type ContextVarSample } from "./utils/contextVars";
import type { DfDefinition, DfMaterializeBudget, DfNodeTypeMeta } from "./types/meta";

/**
 * 数据处理流共享设计面板：画布 + 工具栏（校验 / 试运行）+ 试运行抽屉。
 *
 * 宿主（动态接口编辑页 / 定时任务弹窗）负责流程定义的保存与发布；
 * 保存前通过 ref 调用 getDefinition() 取当前图定义，或监听 update:modelValue 获取变更快照。
 */
defineOptions({ name: "DataFlowDesignPanel" });

const props = withDefaults(
  defineProps<{
    /** 图定义（打开设计器时传入；外部变更会触发画布重新渲染） */
    modelValue?: DfDefinition | null;
    /** 节点元数据（按场景从 /dataflow/nodeTypes 拉取） */
    nodeTypes: DfNodeTypeMeta[];
    /** 数据源候选（节点属性 ds-ref 字段使用；dbType 供 SQL 补全方言推断） */
    datasources?: Array<{ name: string; label?: string; dbType?: string }>;
    /** 场景（API=动态接口；TASK=定时任务） */
    scene?: DataFlowOwnerType;
    /** 宿主记录ID（试运行样例文件归属，可空） */
    ownerId?: string;
    /** 接口入参定义（宿主下传，变量面板展示引用写法） */
    apiParams?: ContextVarApiParam[];
  }>(),
  {
    modelValue: null,
    datasources: () => [],
    scene: "API",
    ownerId: "",
    apiParams: () => []
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: DfDefinition): void;
}>();

const editorRef = ref<InstanceType<typeof DataFlowEditor> | null>(null);
const editorReady = computed(() => props.nodeTypes.length > 0);
const failurePolicy = ref<string>(props.modelValue?.failurePolicy ?? "ABORT");
const helpVisible = ref(false);
/** 帮助抽屉打开时定位到的节点类型（空表示按上次浏览位置/快速上手） */
const helpType = ref<string | null>(null);
const varsVisible = ref(false);
/** 画布快照：画布变更时刷新，供变量清单等纯前端推导使用（不依赖宿主是否回写） */
const definitionSnapshot = ref<DfDefinition | null>(props.modelValue ?? null);
/** 物化预算上限（节点徽标与帮助抽屉展示；加载失败降级为「由平台配置控制」） */
const materializeBudget = ref<DfMaterializeBudget | null>(null);

onMounted(async () => {
  try {
    materializeBudget.value = (await dataFlow().materializeBudget()).data;
  } catch {
    materializeBudget.value = null;
  }
});

watch(
  () => props.modelValue,
  value => {
    failurePolicy.value = value?.failurePolicy ?? "ABORT";
    definitionSnapshot.value = value ?? null;
  }
);

const sceneLabel = computed(() => (props.scene === "TASK" ? "定时任务" : "动态接口"));

/** 工具栏打开帮助中心：不指定节点，行为与原先一致 */
const openHelpCenter = () => {
  helpType.value = null;
  helpVisible.value = true;
};

/** 属性面板打开帮助：定位到当前选中节点 */
const openNodeHelp = (type: string) => {
  helpType.value = type;
  helpVisible.value = true;
};

const onFailurePolicyChange = (value: string) => {
  failurePolicy.value = value;
  emit("update:modelValue", currentDefinition());
};

/** 当前画布定义（编辑期真相） */
const currentDefinition = (): DfDefinition => {
  const def = editorRef.value?.getDefinition?.() ?? { nodes: [], edges: [] };
  return { ...def, failurePolicy: failurePolicy.value as DfDefinition["failurePolicy"] };
};

/** 画布变更时同步快照给宿主（宿主可存草稿回填，不要求实时双向绑定） */
const onCanvasChange = () => {
  const def = currentDefinition();
  definitionSnapshot.value = def;
  emit("update:modelValue", def);
};

// ==================== 校验 ====================

const validating = ref(false);

const runValidate = async () => {
  const def = currentDefinition();
  if (!def.nodes?.length) {
    ElMessage.warning("画布为空，请先从左侧节点库拖入至少一个节点");
    return;
  }
  const localError = editorRef.value?.validate?.() ?? "";
  if (localError) {
    ElMessage.error(localError);
    return;
  }
  validating.value = true;
  try {
    const res = await dataFlow().validate({ definition: JSON.stringify(def), scene: props.scene });
    const issues = res.data?.issues ?? [];
    if (issues.length) {
      // 结构化问题：选中首条问题节点并逐条列出（后端不再抛异常）
      editorRef.value?.selectNode?.(issues[0].nodeId ?? "");
      ElMessageBox.alert(
        h(
          "div",
          { style: "line-height:1.8" },
          issues
            .slice(0, 10)
            .map(item =>
              h("p", { style: "margin:0 0 6px" }, item.nodeId ? `[${item.nodeId}] ${item.message}` : item.message)
            )
        ),
        `校验未通过（${issues.length} 条问题）`,
        { type: "error", confirmButtonText: "知道了" }
      ).catch(() => {});
      return;
    }
    const warnings = res.data?.warnings ?? [];
    if (warnings.length) {
      // 关闭弹窗属正常操作，吞掉 cancel 拒绝
      ElMessageBox.alert(
        h(
          "div",
          { style: "line-height:1.8" },
          warnings.map(item => h("p", { style: "margin:0 0 6px" }, item))
        ),
        "校验通过，但有写入串行提示",
        { type: "warning", confirmButtonText: "知道了" }
      ).catch(() => {});
      return;
    }
    ElMessage.success("校验通过");
  } finally {
    validating.value = false;
  }
};

// ==================== 试运行 ====================

const testing = ref(false);
const testVisible = ref(false);
const testResult = ref<DataFlowTestResult | null>(null);
/** 画布上当前回显的试运行状态节点数 */
const runStatusCount = ref(0);
const testInputs = ref<Array<{ key: string; value: string }>>([{ key: "", value: "" }]);

const openTestRun = () => {
  testVisible.value = true;
};

const addTestInput = () => {
  testInputs.value.push({ key: "", value: "" });
};

const removeTestInput = (index: number) => {
  testInputs.value.splice(index, 1);
};

const NODE_STATUS_TEXT: Record<string, "running" | "success" | "failed" | "skipped"> = {
  RUNNING: "running",
  SUCCESS: "success",
  FAILED: "failed",
  SKIPPED: "skipped"
};

const runTest = async () => {
  const def = currentDefinition();
  if (!def.nodes?.length) {
    ElMessage.warning("画布为空，请先从左侧节点库拖入至少一个节点");
    return;
  }
  const localError = editorRef.value?.validate?.() ?? "";
  if (localError) {
    ElMessage.error(localError);
    return;
  }
  const inputVars: Record<string, any> = {};
  for (const item of testInputs.value) {
    if (item.key?.trim()) inputVars[item.key.trim()] = item.value;
  }
  testing.value = true;
  try {
    const res = await dataFlow().testRun({
      id: props.ownerId || undefined,
      definition: JSON.stringify(def),
      scene: props.scene,
      inputVars
    });
    testResult.value = res.data;
    const badges = (res.data?.nodes ?? [])
      .filter(node => NODE_STATUS_TEXT[node.status])
      .map(node => ({
        nodeId: node.nodeId,
        status: NODE_STATUS_TEXT[node.status],
        rowsOut: node.rowsOut
      }));
    runStatusCount.value = badges.length;
    editorRef.value?.setNodeRunStatuses(badges);
  } finally {
    testing.value = false;
  }
};

/** 清除画布上的试运行状态与行数角标（按钮仅在存在状态时可点） */
const clearRunStatuses = () => {
  const count = runStatusCount.value;
  if (!count) return;
  editorRef.value?.clearNodeRunStatuses();
  runStatusCount.value = 0;
  ElMessage.success(`已清除 ${count} 个节点的试运行状态`);
};

const sampleVisible = ref(false);
const sampleNodeName = ref("");
const sampleText = ref("");

/** 试运行样例中出现过的列名（列清单属性一键导入候选） */
const sampleColumns = computed(() => {
  const names = new Set<string>();
  for (const text of Object.values(testResult.value?.samples ?? {})) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object") {
        Object.keys(parsed[0]).forEach(key => names.add(key));
      }
    } catch {
      // 样例非 JSON 数组时忽略
    }
  }
  return Array.from(names);
});

/** 节点预览样例（列名 → 后端判定类型与首个非空值）：供上下文变量补未知类型与缺失示例值 */
const previewVars = ref<Record<string, ContextVarSample>>({});

/** 解析样例 JSON 文本的首行对象（非 JSON 或非对象时返回 null） */
const parseSampleRow = (text?: string): Record<string, any> | null => {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      const first = parsed[0];
      return first && typeof first === "object" ? first : null;
    }
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

/** 试运行样例列类型（后端列结构 kind/physicalType + 样例首行值），与节点预览同口径 */
const runtimeSamples = computed<Record<string, ContextVarSample>>(() => {
  const nodeColumns = testResult.value?.nodeColumns ?? {};
  const samples: Record<string, ContextVarSample> = {};
  Object.entries(nodeColumns).forEach(([nodeId, columns]) => {
    const firstRow = parseSampleRow(testResult.value?.samples?.[nodeId]);
    (columns ?? []).forEach(column => {
      const type = javaTypeOfColumn(column);
      const example = firstRow?.[column.name];
      if (!type && (example === undefined || example === null)) return;
      samples[column.name] = {
        ...(type ? { type } : {}),
        ...(example !== undefined && example !== null ? { example } : {})
      };
    });
  });
  return samples;
});

const onNodePreview = (payload: { nodeId: string; columns: DataFlowPreviewColumn[]; rows: Array<Record<string, any>> }) => {
  const sampled: Record<string, ContextVarSample> = {};
  (payload.columns ?? []).forEach(column => {
    const type = javaTypeOfColumn(column);
    const sample: ContextVarSample = {};
    if (type) sample.type = type;
    for (const row of payload.rows ?? []) {
      const value = row?.[column.name];
      if (value === undefined || value === null) continue;
      sample.example = value;
      break;
    }
    sampled[column.name] = sample;
  });
  previewVars.value = { ...previewVars.value, ...sampled };
};

/** 上下文变量清单：系统变量 + 接口入参定义 + 试运行入参 + 变量输出节点 + 试运行快照 + 后端类型与样例 */
const contextVars = computed(() =>
  collectContextVars({
    definition: definitionSnapshot.value,
    scene: props.scene,
    testInputs: testInputs.value,
    runtimeVars: testResult.value?.vars ?? null,
    varTypes: testResult.value?.varTypes ?? null,
    sampleVars: { ...runtimeSamples.value, ...previewVars.value },
    apiParams: props.apiParams
  })
);

/** 已知顶层变量名（SQL 模板参数提示；与变量清单同源，接口入参定义不是顶层变量） */
const templateVars = computed(() =>
  contextVars.value.filter(item => item.selectable).map(item => item.name)
);

const openSample = (node: DataFlowRunNode) => {
  sampleNodeName.value = node.nodeName || node.nodeId;
  sampleText.value = testResult.value?.samples?.[node.nodeId] ?? "";
  sampleVisible.value = true;
};

const prettyJson = (value: any): string => {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const formatDuration = (ms?: number): string => {
  if (ms === undefined || ms === null) return "-";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
};

const runStatusLabel = (status?: string): string =>
  ({ RUNNING: "运行中", SUCCESS: "成功", FAILED: "失败", CANCELED: "已取消" })[status ?? ""] ?? status ?? "-";

const runStatusTagType = (status?: string): "success" | "danger" | "warning" | "info" =>
  status === "SUCCESS" ? "success" : status === "FAILED" ? "danger" : status === "CANCELED" ? "warning" : "info";

const nodeStatusLabel = (status?: string): string =>
  ({ PENDING: "待执行", RUNNING: "执行中", SUCCESS: "成功", FAILED: "失败", SKIPPED: "已跳过" })[status ?? ""] ??
  status ??
  "-";

const nodeStatusTagType = (status?: string): "success" | "danger" | "warning" | "info" =>
  status === "SUCCESS" ? "success" : status === "FAILED" ? "danger" : status === "RUNNING" ? "warning" : "info";

defineExpose({
  getDefinition: currentDefinition,
  /** 保存前本地校验（与后端同口径，返回空串表示通过） */
  validate: () => editorRef.value?.validate?.() ?? "",
  /** 选中指定节点（问题定位用；节点不存在时静默忽略） */
  selectNode: (nodeId: string) => editorRef.value?.selectNode?.(nodeId),
  fitView: () => editorRef.value?.fitView()
});
</script>

<style scoped lang="scss">
.df-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
}

.df-panel__scene {
  flex: none;
  margin-right: 4px;
}

.df-panel__btn {
  display: inline-flex;
  align-items: center;
  border-radius: 8px;

  & + .df-panel__btn {
    margin-left: 0;
  }

  :deep(span) {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
}

.df-panel__btn--icon {
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--el-text-color-regular);
  border-radius: 6px;

  :deep(span) {
    gap: 0;
  }

  &.is-disabled,
  &:disabled {
    color: var(--el-text-color-placeholder, #a8abb2);
    background: transparent;
    border-color: var(--el-border-color-lighter, #ebeef5);
    cursor: not-allowed;
  }
}

/* 包一层 span：禁用态按钮自身不触发鼠标事件，tooltip 需要外层节点承接 hover */
.df-panel__btn-wrap {
  display: inline-flex;
}

.df-panel__body {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}

.df-panel__loading {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  width: 100%;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.df-test {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.df-test__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.df-test__section-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.df-test__input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.df-test__input-key {
  width: 180px;
}

.df-test__input-value {
  flex: 1;
}

.df-test__icon-btn {
  width: 28px;
  height: 28px;
  padding: 0;
}

.df-test__actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.df-test__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-test__summary {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 8px 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 4px;
}

.df-test__error {
  margin-top: -8px;
}

.df-test__nodes {
  width: 100%;
}

.df-test__muted {
  color: var(--el-text-color-secondary);
}

.df-test__logs {
  max-height: 200px;
  padding: 8px 12px;
  overflow: auto;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-lighter, #fafafa);
  border-radius: 4px;
}

.df-test__log-line {
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-all;
}

.df-test__pre {
  max-height: 320px;
  padding: 8px 12px;
  margin: 0;
  overflow: auto;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  background: var(--el-fill-color-lighter, #fafafa);
  border-radius: 4px;
}

.df-test__pre--sample {
  max-height: 480px;
}
</style>
