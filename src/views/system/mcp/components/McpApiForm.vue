<template>
  <div class="mcp-api-form">
    <el-alert class="api-tip" type="info" :closable="false" show-icon>
      内建接口由 MCP 服务创建与管理：保存工具时自动发布，仅能通过本工具调用，不会出现在动态接口列表中
    </el-alert>
    <el-radio-group v-model="form.apiType" class="type-bar" @change="onTypeChange()">
      <el-radio-button v-for="item in typeOptions" :key="item.value" :value="item.value">{{ item.label }}</el-radio-button>
    </el-radio-group>
    <el-form class="api-form" label-width="96px" @submit.prevent>
      <el-row :gutter="16">
        <el-col v-if="form.apiType === 'TABLE' || form.apiType === 'SQL'" :span="12">
          <el-form-item label="数据源" required>
            <el-select v-model="form.dsName" placeholder="请选择数据源" style="width: 100%" @change="onDsChange()">
              <el-option v-for="item in dsOptions" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col v-if="form.apiType === 'DATA_FLOW'" :span="12">
          <el-form-item label="异步执行">
            <el-switch v-model="form.asyncEnabled" />
            <span class="async-tip">开启后立即返回运行实例标识，结果在数据流记录中查看</span>
          </el-form-item>
        </el-col>
        <template v-if="form.apiType === 'TABLE'">
          <el-col :span="12">
            <el-form-item label="数据库表" required>
              <el-select
                v-model="form.tableName"
                filterable
                :filter-method="onTableFilter"
                :loading="tableLoading"
                placeholder="请选择表/视图"
                style="width: 100%"
                @change="onTableChange()"
              >
                <el-option v-for="item in filteredTables" :key="item.name" :label="item.name" :value="item.name">
                  <span class="meta-opt">
                    <span class="meta-name">{{ item.name }}</span>
                    <el-tag v-if="item.tableType === 'VIEW'" class="meta-tag" size="small" type="warning">视图</el-tag>
                    <el-tag v-if="item.comment" class="meta-tag" size="small" type="info">{{ item.comment }}</el-tag>
                  </span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="操作类型" required>
              <el-select v-model="form.crudType" placeholder="请选择操作类型" style="width: 100%">
                <el-option
                  v-for="item in DY_API_CRUD_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                  :disabled="isViewTable && item.value !== 'LIST' && item.value !== 'DETAIL'"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="租户列">
              <el-select
                v-model="form.tenantColumn"
                clearable
                filterable
                :filter-method="onColumnFilter"
                placeholder="不启用租户过滤"
                style="width: 100%"
              >
                <el-option v-for="item in filteredColumns" :key="item.name" :label="item.name" :value="item.name">
                  <span class="meta-opt">
                    <span class="meta-name">{{ item.name }}</span>
                    <el-tag v-if="item.comment" class="meta-tag" size="small" type="info">{{ item.comment }}</el-tag>
                  </span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
        </template>
      </el-row>
      <div v-if="form.apiType === 'SCRIPT' || form.apiType === 'SQL'" class="script-block">
        <div class="block-title">{{ form.apiType === "SQL" ? "SQL" : "脚本" }}</div>
        <MonacoEditor
          v-model="form.script!"
          :completion-provider="sqlCompletionProvider"
          :diagnostics-provider="sqlDiagnosticsProvider"
          :height="280"
          :language="form.apiType === 'SQL' ? 'sql' : 'java'"
        />
        <div class="block-tip">{{ editorTip }}</div>
      </div>
      <div v-if="form.apiType === 'DATA_FLOW'" class="flow-block">
        <div class="block-tip flow-tip">
          调用参数进入变量通道：标量参数用 <code v-pre>{{ query.参数名 }}</code>、请求体字段用
          <code v-pre>{{ jsonBody.参数名 }}</code>、Header 位置参数用 <code v-pre>{{ header.参数名 }}</code> 引用；返回内容由画布上的「接口输出」节点决定
        </div>
        <DataFlowDesignPanel
          ref="flowPanelRef"
          :model-value="form.flow ?? null"
          :node-types="flowNodeTypes"
          :datasources="flowDatasources"
          :api-params="form.params"
          scene="API"
          @update:model-value="onFlowChange"
        />
      </div>
    </el-form>
    <div class="param-block">
      <div class="block-title">入参定义（即 MCP 工具的参数定义）</div>
      <dyApiParamEditor ref="paramEditorRef" v-model="form.params!" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from "vue";
import { dyApi } from "@/api/modules/system/dyApi";
import { datasourceApi } from "@/api/modules/system/datasource";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import DataFlowDesignPanel from "@/components/DataFlowEditor/DataFlowDesignPanel.vue";
import type { DfDefinition, DfNodeTypeMeta } from "@/components/DataFlowEditor/types/meta";
import { dataFlow } from "@/api/modules/system/dataFlow";
import dyApiParamEditor from "@/views/system/dyapi/components/dyApiParamEditor.vue";
import { DY_API_CRUD_OPTIONS, DY_API_DEFAULT_SCRIPTS, DY_API_TYPE_OPTIONS } from "@/views/system/dyapi/utils/options";
import { clearSqlCompletionCache, createSqlCompletionProvider, createSqlDiagnosticsProvider } from "@/views/system/dyapi/utils/sqlCompletion";
import { DEFAULT_DS_VALUE, toBackendDsName } from "@/views/system/dyapi/utils/dsName";

/** MCP 内建接口可选类型（与动态接口一致，含数据处理流） */
const typeOptions = DY_API_TYPE_OPTIONS;

// defineModel 宏会被提升到 setup 之外，default 只能用内联字面量（不能引用局部变量）
const form = defineModel<DynamicApi>({
  default: () => ({
    name: "",
    path: "",
    methods: ["POST"],
    perms: [],
    apiType: "TABLE",
    responseFields: [],
    params: [],
    script: "",
    enable: true,
    anonymous: false
  })
});

const paramEditorRef = ref<InstanceType<typeof dyApiParamEditor>>();
const dsList = ref<DataSource[]>([]);
const tableOptions = ref<DyApiTableMeta[]>([]);
const columnOptions = ref<DyApiField[]>([]);
const tableLoading = ref(false);
const tableFilterText = ref("");
const columnFilterText = ref("");

const dsOptions = computed(() =>
  dsList.value
    .filter(ds => ds.enable)
    .map(ds => ({ value: ds.defaults ? DEFAULT_DS_VALUE : ds.name, label: ds.defaults ? "默认数据源" : ds.name }))
);

/** 流程设计画布节点元数据（场景=API，含「接口输出」节点；按需加载） */
const flowNodeTypes = ref<DfNodeTypeMeta[]>([]);
const flowPanelRef = ref<InstanceType<typeof DataFlowDesignPanel>>();

/** 流程设计画布数据源候选（与接口数据源清单同源，dbType 供 SQL 补全方言推断） */
const flowDatasources = computed(() =>
  dsList.value
    .filter(ds => ds.enable)
    .map(ds => ({ name: ds.name, label: ds.defaults ? "默认数据源" : ds.dbTypeName, dbType: ds.dbType }))
);

/** 加载节点元数据（已加载则跳过；失败由全局拦截器提示，画布显示加载态） */
const loadFlowNodeTypes = async () => {
  if (flowNodeTypes.value.length > 0) {
    return;
  }
  try {
    flowNodeTypes.value = (await dataFlow().nodeTypes("API")).data || [];
  } catch (_) {
    flowNodeTypes.value = [];
  }
};

/** 画布变更快照写回表单（保存工具时随接口定义提交） */
const onFlowChange = (definition: DfDefinition) => {
  form.value.flow = definition;
};

const filteredTables = computed(() => {
  const kw = tableFilterText.value.trim().toLowerCase();
  if (!kw) {
    return tableOptions.value;
  }
  return tableOptions.value.filter(item => item.name.toLowerCase().includes(kw) || (item.comment || "").toLowerCase().includes(kw));
});

const filteredColumns = computed(() => {
  const kw = columnFilterText.value.trim().toLowerCase();
  if (!kw) {
    return columnOptions.value;
  }
  return columnOptions.value.filter(item => item.name.toLowerCase().includes(kw) || (item.comment || "").toLowerCase().includes(kw));
});

const currentDbType = (): string | undefined => {
  const dsName = toBackendDsName(form.value.dsName);
  const hit = dsName ? dsList.value.find(ds => ds.name === dsName) : dsList.value.find(ds => ds.defaults);
  return hit?.dbType;
};

const sqlCompletionProvider = computed(() => {
  if (form.value.apiType !== "SQL") {
    return undefined;
  }
  return createSqlCompletionProvider(
    () => toBackendDsName(form.value.dsName),
    () => currentDbType()
  );
});

const sqlDiagnosticsProvider = computed(() => {
  if (form.value.apiType !== "SQL") {
    return undefined;
  }
  return createSqlDiagnosticsProvider(
    () => toBackendDsName(form.value.dsName),
    () => currentDbType()
  );
});

const editorTip = computed(() =>
  form.value.apiType === "SQL"
    ? "参数注入：{{ }} 内为 SnEL 表达式，执行时按参数绑定注入；可用 query（URL 与表单参数）、jsonBody、header、compId"
    : "脚本必须有返回值（Map / List / String 等可序列化对象）；MCP 调用无 HTTP 上下文（request/context 为 null），入参用 args.get(\"参数名\") 读取"
);

const isViewTable = computed(() => {
  const tableName = form.value.tableName;
  if (!tableName) {
    return false;
  }
  return tableOptions.value.some(item => item.name.toLowerCase() === tableName.toLowerCase() && item.tableType === "VIEW");
});

const ensureViewCrudType = () => {
  const crudType = form.value.crudType;
  if (!isViewTable.value || !crudType || crudType === "LIST" || crudType === "DETAIL") {
    return;
  }
  form.value.crudType = "LIST";
};

const loadDataSources = async () => {
  try {
    dsList.value = (await datasourceApi().getList()).data || [];
  } catch (_) {
    dsList.value = [];
  }
};

const loadTables = async () => {
  if (form.value.apiType !== "TABLE") {
    return;
  }
  tableLoading.value = true;
  try {
    tableOptions.value = (await dyApi().metaTables(toBackendDsName(form.value.dsName))).data || [];
    ensureViewCrudType();
  } catch (_) {
    tableOptions.value = [];
  } finally {
    tableLoading.value = false;
  }
};

const loadColumns = async () => {
  const table = form.value.tableName;
  if (form.value.apiType !== "TABLE" || !table) {
    columnOptions.value = [];
    return;
  }
  try {
    columnOptions.value = (await dyApi().metaColumns(toBackendDsName(form.value.dsName), table)).data || [];
  } catch (_) {
    columnOptions.value = [];
  }
};

const onTableFilter = (text: string) => {
  tableFilterText.value = text;
};

const onColumnFilter = (text: string) => {
  columnFilterText.value = text;
};

const onTypeChange = () => {
  const apiType = form.value.apiType || "TABLE";
  if (!form.value.script || Object.values(DY_API_DEFAULT_SCRIPTS).includes(form.value.script)) {
    form.value.script = DY_API_DEFAULT_SCRIPTS[apiType];
  }
  if (apiType === "DATA_FLOW") {
    form.value.dsName = undefined;
    form.value.tableName = undefined;
    form.value.tenantColumn = undefined;
    form.value.crudType = undefined;
    columnOptions.value = [];
    loadFlowNodeTypes();
    return;
  }
  form.value.flow = undefined;
  if (apiType === "TABLE") {
    loadTables();
    loadColumns();
  }
};

const onDsChange = () => {
  clearSqlCompletionCache();
  form.value.tableName = undefined;
  form.value.tenantColumn = undefined;
  columnOptions.value = [];
  if (form.value.apiType === "TABLE") {
    loadTables();
  }
};

const onTableChange = () => {
  form.value.tenantColumn = undefined;
  ensureViewCrudType();
};

/** 保存前校验：仅校验内联定义必填项，返回首条错误文案 */
const validate = (): string | null => {
  const apiType = form.value.apiType || "TABLE";
  if ((apiType === "TABLE" || apiType === "SQL") && form.value.dsName === undefined) {
    return "请选择数据源";
  }
  if (apiType === "TABLE") {
    if (!form.value.tableName) {
      return "请选择数据库表";
    }
    if (!form.value.crudType) {
      return "请选择操作类型";
    }
  } else if (apiType === "DATA_FLOW") {
    const definition = flowPanelRef.value?.getDefinition();
    if (!definition || !definition.nodes?.length) {
      return "请先在「流程设计」中编排流程（至少一个节点）";
    }
    const flowError = flowPanelRef.value?.validate?.() ?? "";
    if (flowError) {
      return flowError;
    }
    form.value.flow = definition;
  } else if (!form.value.script || !form.value.script.trim()) {
    return apiType === "SQL" ? "SQL 不能为空" : "脚本不能为空";
  }
  return paramEditorRef.value?.validate() ?? null;
};

onMounted(async () => {
  await loadDataSources();
  if (form.value.apiType === "TABLE") {
    await loadTables();
  }
  if (form.value.apiType === "DATA_FLOW") {
    await loadFlowNodeTypes();
  }
});

// 外部整体替换定义（编辑回显）时补齐表清单/节点元数据；用户切换数据源由 onDsChange 自行加载
watch(
  () => form.value,
  () => {
    if (form.value.apiType === "TABLE" && tableOptions.value.length === 0) {
      loadTables();
    }
    if (form.value.apiType === "DATA_FLOW" && flowNodeTypes.value.length === 0) {
      loadFlowNodeTypes();
    }
  }
);

// 表变化（含回显）时加载列清单，供租户列下拉使用
watch(
  () => form.value.tableName,
  table => {
    if (form.value.apiType !== "TABLE") {
      return;
    }
    if (table) {
      loadColumns();
    } else {
      columnOptions.value = [];
    }
  },
  { immediate: true }
);

defineExpose({ validate });
</script>

<style lang="scss" scoped>
.mcp-api-form {
  .api-tip {
    margin-bottom: 10px;
  }

  .type-bar {
    margin-bottom: 10px;
  }

  .api-form {
    :deep(.el-form-item) {
      margin-bottom: 12px;
    }
  }

  .script-block,
  .param-block,
  .flow-block {
    margin-bottom: 10px;
  }

  .flow-block {
    display: flex;
    flex-direction: column;
    height: 560px;

    .flow-tip {
      flex: none;
      margin: 0 0 8px;
    }

    :deep(.df-panel) {
      flex: 1 1 auto;
      min-height: 0;
      height: auto;
    }
  }

  .async-tip {
    margin-left: 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .block-title {
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .block-tip {
    margin-top: 6px;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
  }
}

.meta-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;

  .meta-name {
    flex-shrink: 0;
  }

  .meta-tag {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;

    :deep(.el-tag__content) {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}
</style>