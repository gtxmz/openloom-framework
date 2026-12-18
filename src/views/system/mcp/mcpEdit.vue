<template>
  <div class="table-box mcp-edit">
    <div class="edit-toolbar">
      <span class="page-title">{{ currentId ? "编辑 MCP 服务" : "新增 MCP 服务" }}</span>
      <div class="toolbar-right">
        <el-button :disabled="loading" :loading="saving" type="primary" @click="onSave()"> 保存 </el-button>
        <el-button @click="goList()"> 返 回 </el-button>
      </div>
    </div>

    <el-form ref="formRef" v-loading="loading" class="base-form" :model="form" :rules="rules" label-width="110px">
      <el-row :gutter="20">
        <el-col :span="8">
          <el-form-item prop="serverKey">
            <template #label>
              <span class="icon-container">
                服务键
                <IconHelp>客户端接入地址为 /api/mcp/{服务键}；只能包含字母、数字与连字符，保存后仍可修改</IconHelp>
              </span>
            </template>
            <el-input v-model="form.serverKey" placeholder="如 erp-tools" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="服务名称" prop="name">
            <el-input v-model="form.name" placeholder="如 ERP 工具集" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="toolNamePrefix">
            <template #label>
              <span class="icon-container">
                工具名前缀
                <IconHelp>可选；对外工具名 = 前缀 + 工具名，用于避免多服务间工具重名，留空则不加前缀</IconHelp>
              </span>
            </template>
            <el-input v-model="form.toolNamePrefix" placeholder="留空=不加前缀" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="启用" prop="enable">
            <el-switch v-model="form.enable" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item prop="aiEnabled">
            <template #label>
              <span class="icon-container">
                对内 AI 可用
                <IconHelp
                  >开启后本服务的工具会提供给平台内 AI 对话（仅在模型启用工具调用、且接口已发布、调用者有权限时可见）；对外的
                  MCP 客户端接入不受此开关影响</IconHelp
                >
              </span>
            </template>
            <el-switch v-model="form.aiEnabled!" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="form.remark" :rows="2" placeholder="服务用途说明" type="textarea" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-tabs v-model="tabName" class="mcp-tabs" type="border-card">
      <el-tab-pane label="工具" name="tool" :disabled="!currentId">
        <div class="pane-body">
          <el-alert v-if="!currentId" type="info" :closable="false" show-icon>请先保存服务基本信息后再挂载工具</el-alert>
          <template v-else>
            <div class="pane-bar">
              <span class="pane-tip">
                工具对外名称 = 前缀 + 工具名；只读工具拒绝写操作（表绑定仅列表/详情、手写SQL 按语句分类判定），脚本类接口需关闭只读才能调用；
                接口未发布时工具对客户端不可见
              </span>
              <el-button icon="Plus" plain type="primary" @click="openToolDialog()">挂载工具</el-button>
            </div>
            <el-table :data="tools" border empty-text="暂未挂载工具" size="small" style="width: 100%">
              <el-table-column label="工具名" min-width="150">
                <template #default="scope">
                  <div class="name-cell">
                    <span>{{ scope.row.toolName }}</span>
                    <el-tag v-if="toolExternalName(scope.row as McpTool) !== scope.row.toolName" size="small" type="info">
                      {{ toolExternalName(scope.row as McpTool) }}
                    </el-tag>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="标题" min-width="130" prop="title" show-overflow-tooltip />
              <el-table-column label="绑定接口" min-width="220">
                <template #default="scope">
                  <div v-if="scope.row.apiId" class="name-cell">
                    <span>{{ scope.row.apiName || "--" }}</span>
                    <el-tag size="small" :type="scope.row.apiOrigin === 'MCP' ? 'warning' : 'info'">
                      {{ scope.row.apiOrigin === "MCP" ? "MCP 内置" : "动态接口" }}
                    </el-tag>
                    <span class="sub-text">{{ scope.row.apiPath }}</span>
                  </div>
                  <span v-else class="sub-text">接口已删除</span>
                </template>
              </el-table-column>
              <el-table-column label="接口类型" width="100">
                <template #default="scope">
                  <el-tag v-if="scope.row.apiType" size="small" :type="DY_API_TYPE_TAG[scope.row.apiType]">
                    {{ DY_API_TYPE_LABEL[scope.row.apiType] }}
                  </el-tag>
                  <span v-else>--</span>
                </template>
              </el-table-column>
              <el-table-column align="center" label="版本" width="90">
                <template #default="scope">
                  <el-tag v-if="!scope.row.apiVersion" size="small" type="warning">未发布</el-tag>
                  <el-tag v-else size="small" type="success">v{{ scope.row.apiVersion }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column align="center" label="只读" width="80">
                <template #default="scope">
                  <el-tag :type="scope.row.readonly === false ? 'danger' : 'success'" size="small">
                    {{ scope.row.readonly === false ? "可写" : "只读" }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column align="center" label="最大行数" width="90">
                <template #default="scope">
                  <span v-if="scope.row.apiType === 'TABLE' && scope.row.apiCrudType === 'LIST'">
                    {{ scope.row.maxRows }}
                  </span>
                  <span v-else>--</span>
                </template>
              </el-table-column>
              <el-table-column align="center" label="启用" width="70">
                <template #default="scope">
                  <el-switch
                    :model-value="scope.row.enable !== false"
                    size="small"
                    @change="value => toggleToolEnable(scope.row as McpTool, value)"
                  />
                </template>
              </el-table-column>
              <el-table-column align="right" fixed="right" label="操作" width="100">
                <template #default="scope">
                  <el-button icon="Edit" link type="primary" @click="openToolDialog(scope.row as McpTool)" />
                  <el-popconfirm
                    :hide-after="0"
                    :title="`确定删除工具[${scope.row.toolName}]？`"
                    width="220"
                    @confirm="deleteTool(scope.row as McpTool)"
                  >
                    <template #reference>
                      <el-button icon="Delete" link type="danger" />
                    </template>
                  </el-popconfirm>
                </template>
              </el-table-column>
            </el-table>
          </template>
        </div>
      </el-tab-pane>

      <el-tab-pane label="试调" name="debug" :disabled="!currentId">
        <div class="pane-body">
          <div class="debug-grid">
            <div class="debug-field">
              <div class="field-label">工具（仅列出当前用户可见的工具：已发布 + 启用 + 权限允许）</div>
              <el-select v-model="debugToolName" clearable placeholder="选择工具" style="width: 100%" @change="onDebugToolChange()">
                <el-option v-for="item in debugTools" :key="item.name" :label="item.title ? `${item.title}（${item.name}）` : item.name" :value="item.name" />
              </el-select>
            </div>
            <div class="debug-field">
              <div class="field-label">调用参数（JSON 对象，对应工具 inputSchema）</div>
              <el-input v-model="debugArgs" :rows="8" placeholder='{"pageNum":1,"pageSize":10}' type="textarea" />
            </div>
            <div class="debug-actions">
              <el-button :loading="debugCalling" plain type="warning" @click="loadDebugTools()">刷新工具清单</el-button>
              <el-button :loading="debugCalling" type="primary" @click="onDebugCall()">发起调用</el-button>
            </div>
            <template v-if="debugResult">
              <div class="debug-head">
                <el-tag :type="debugResult.ok ? 'success' : 'danger'">
                  {{ debugResult.ok ? "调用成功" : `调用失败（${debugResult.errorCode ?? "未知"}）` }}
                </el-tag>
                <el-tag v-if="debugResult.rowCount !== undefined && debugResult.rowCount !== null" type="info">
                  返回 {{ debugResult.rowCount }} 行
                </el-tag>
              </div>
              <pre class="debug-result">{{ debugResultText }}</pre>
            </template>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="接入说明" name="guide">
        <div class="pane-body">
          <el-descriptions :column="1" border>
            <el-descriptions-item label="Streamable HTTP">
              <div class="url-row">
                <span class="url-text">{{ streamUrl }}</span>
                <el-button icon="CopyDocument" link type="primary" @click="copyText(streamUrl)" />
              </div>
            </el-descriptions-item>
            <el-descriptions-item label="HTTP + SSE（旧版）">
              <div class="url-row">
                <span class="url-text">{{ sseUrl }}</span>
                <el-button icon="CopyDocument" link type="primary" @click="copyText(sseUrl)" />
              </div>
            </el-descriptions-item>
            <el-descriptions-item label="鉴权方式">
              <div>
                请求头携带 <el-tag size="small">X-Api-Key: &lt;密钥&gt;</el-tag>，亦支持
                <el-tag size="small">Authorization: Bearer &lt;密钥&gt;</el-tag> 与 <el-tag size="small">X-Access-Token</el-tag>
              </div>
              <div class="sub-text" style="margin-top: 6px">
                密钥在 MCP 服务列表页的「密钥管理」中创建：勾选密钥可访问的服务与工具，明文仅在创建时展示一次；
                能用哪些工具完全由密钥勾选的工具决定
              </div>
            </el-descriptions-item>
          </el-descriptions>
          <div class="guide-block">
            <div class="field-label">客户端配置示例（Streamable HTTP）</div>
            <CodeBlock :code="clientExample" language="json" :copyable="false" max-height="none" :font-size="12" />
          </div>
          <el-alert type="warning" :closable="false" show-icon>
            旧版 SSE 会话保存在单个服务节点内，集群部署时需配置会话粘滞或让客户端使用 Streamable HTTP；
            只读工具建议单独配置只读数据源账号，数据库权限是最终防线
          </el-alert>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 工具编辑弹窗 -->
    <el-dialog
      v-model="toolDialogVisible"
      :class="['mcp-tool-dialog', toolSource === 'MCP' ? '' : 'mcp-tool-dialog--compact']"
      :title="toolForm.id ? '编辑工具' : '挂载工具'"
      :width="toolSource === 'MCP' ? (toolForm.apiDraft?.apiType === 'DATA_FLOW' ? '1200px' : '980px') : '560px'"
      destroy-on-close
    >
      <el-form :model="toolForm" label-width="100px">
        <el-form-item v-if="!toolForm.id" label="接口来源">
          <div class="source-row">
            <el-radio-group v-model="toolSource">
              <el-radio-button value="API">已有动态接口</el-radio-button>
              <el-radio-button value="MCP">新建 MCP 接口</el-radio-button>
            </el-radio-group>
            <span class="sub-text">新建 MCP 接口：随工具保存自动创建并发布，无需另行维护动态接口</span>
          </div>
        </el-form-item>
        <el-form-item v-if="toolSource === 'API'" label="绑定接口" required>
          <el-select
            v-model="toolForm.apiId"
            :loading="apiLoading"
            filterable
            placeholder="输入接口名称搜索"
            remote
            style="width: 100%"
            :remote-method="loadApiOptionList"
            @change="onApiSelectChange"
          >
            <el-option v-for="item in apiOptions" :key="item.id" :label="`${item.name}（${item.path}）`" :value="item.id!" />
          </el-select>
        </el-form-item>        <div v-else-if="toolForm.apiDraft" v-loading="apiDraftLoading" class="api-draft-block">
          <McpApiForm ref="apiFormRef" v-model="toolForm.apiDraft!" />
        </div>
        <el-form-item label="工具名" required>
          <el-input v-model="toolForm.toolName" placeholder="工具对外名称（只允许字母、数字、下划线、连字符）" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="toolForm.title" placeholder="供客户端展示的短标题" />
        </el-form-item>
        <el-form-item label="工具说明">
          <el-input v-model="toolForm.description" :rows="3" placeholder="说明工具用途，模型据此判断何时调用" type="textarea" />
        </el-form-item>
        <el-form-item label="只读">
          <div class="readonly-row">
            <el-switch v-model="toolForm.readonly!" />
            <span class="sub-text">默认只读；写操作（新增/修改/删除、脚本类接口）必须关闭只读</span>
          </div>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="toolColSpan">
            <el-form-item label="最大返回行数">
              <el-input-number
                v-model="toolForm.maxRows"
                :controls="false"
                :disabled="!maxRowsApplicable"
                :min="1"
                :max="5000"
                placeholder="不适用"
                class="num-input"
              />
              <div v-if="!maxRowsApplicable" class="sub-text max-rows-tip">
                仅「表绑定 + 列表查询」接口生效，当前绑定接口不受该上限约束
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="toolColSpan">
            <el-form-item label="超时（秒）">
              <el-input-number v-model="toolForm.timeout" :controls="false" :min="1" :max="300" placeholder="默认" class="num-input" />
            </el-form-item>
          </el-col>
          <el-col :span="toolColSpan">
            <el-form-item label="排序">
              <el-input-number v-model="toolForm.sort" :controls="false" :min="0" class="num-input" />
            </el-form-item>
          </el-col>
          <el-col :span="toolColSpan">
            <el-form-item label="启用">
              <el-switch v-model="toolForm.enable!" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="toolDialogVisible = false">取消</el-button>
        <el-button :loading="toolSaving" type="primary" @click="onToolSave()">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<script lang="ts" setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { getEnv } from "@/config/env";
import { mcpApi } from "@/api/modules/system/mcp";
import { dyApi } from "@/api/modules/system/dyApi";
import { router } from "@/routers";
import { deepClone } from "@/utils/dataUtil";
import { useTabsStore } from "@/stores/modules/tabs";
import CodeBlock from "@/components/shared/CodeBlock.vue";
import IconHelp from "@/components/IconHelp/index.vue";
import McpApiForm from "./components/McpApiForm.vue";
import { DY_API_TYPE_LABEL, DY_API_TYPE_TAG } from "../dyapi/utils/options";
import { fromBackendDsName, toBackendDsName } from "../dyapi/utils/dsName";

const route = useRoute();
const currentId = ref<string | undefined>(route.params && (route.params.id as string));
const loading = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const tabName = ref<"tool" | "debug" | "guide">("tool");

const defaultValue: McpServer = {
  serverKey: "",
  name: "",
  remark: "",
  enable: true,
  aiEnabled: false,
  toolNamePrefix: ""
};
const form = ref<McpServer>(deepClone(defaultValue));

const rules = computed<FormRules<McpServer>>(() => ({
  serverKey: [
    { required: true, message: "请输入服务键", trigger: "blur" },
    { pattern: /^[A-Za-z0-9-]+$/, message: "服务键只能包含字母、数字与连字符", trigger: "blur" }
  ],
  name: [{ required: true, message: "请输入服务名称", trigger: "blur" }],
  toolNamePrefix: [{ pattern: /^$|^[A-Za-z0-9_-]+$/, message: "工具名前缀只能包含字母、数字、下划线与连字符", trigger: "blur" }]
}));

/** 接口基地址（与列表页拼接口径一致） */
const apiBase = computed(() => window.location.origin + getEnv("VITE_API_URL"));
const streamUrl = computed(() => `${apiBase.value}/mcp/${form.value.serverKey || "{服务键}"}`);
const sseUrl = computed(() => `${apiBase.value}/mcp/${form.value.serverKey || "{服务键}"}/sse`);
const clientExample = computed(
  () =>
    `{
  "mcpServers": {
    "${form.value.serverKey || "my-server"}": {
      "type": "http",
      "url": "${streamUrl.value}",
      "headers": { "X-Api-Key": "<密钥>" }
    }
  }
}`
);

// ==================== 服务基本信息 ====================
const loadDetail = async () => {
  if (!currentId.value) {
    return;
  }
  const res = await mcpApi().getById(currentId.value);
  form.value = { ...deepClone(defaultValue), ...res.data };
};

const onSave = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) {
    return;
  }
  saving.value = true;
  try {
    const payload: McpServer = { ...form.value };
    const res = await mcpApi().save(payload);
    if (!currentId.value) {
      currentId.value = res.data || undefined;
      if (currentId.value) {
        // 新建成功后关闭"新增"页签，再跳编辑路由，避免页签语义与页头冲突
        await useTabsStore().removeTabs(route.fullPath, false);
        await router.replace(`/system/mcp/edit/${currentId.value}`);
      }
    }
    await loadDetail();
    await loadTools();
    ElMessage.success("保存成功");
  } finally {
    saving.value = false;
  }
};

const goList = () => router.push("/system/mcp");

// ==================== 工具挂载 ====================
const tools = ref<McpTool[]>([]);

const toolExternalName = (row: McpTool) => `${form.value.toolNamePrefix || ""}${row.toolName}`;

const loadTools = async () => {
  if (!currentId.value) {
    tools.value = [];
    return;
  }
  tools.value = (await mcpApi().toolList(currentId.value)).data || [];
};

const toolDialogVisible = ref(false);
const toolSaving = ref(false);
const toolForm = reactive<McpTool>({ toolName: "", enable: true });
/** 接口来源：API=绑定已有动态接口；MCP=新建/使用 MCP 内建接口 */
const toolSource = ref<"API" | "MCP">("API");
const toolColSpan = computed(() => (toolSource.value === "MCP" ? 12 : 24));
/** 最大返回行数是否适用：后端仅在「表绑定 + 列表查询」接口上压 pageSize，其余接口该配置不生效 */
const maxRowsApplicable = computed(() => {
  if (toolSource.value === "MCP") {
    const draft = toolForm.apiDraft;
    return draft?.apiType === "TABLE" && draft?.crudType === "LIST";
  }
  return toolForm.apiType === "TABLE" && toolForm.apiCrudType === "LIST";
});
const apiFormRef = ref<InstanceType<typeof McpApiForm>>();
const apiDraftLoading = ref(false);

/** 内联接口定义初始值（仅承担 MCP 内建接口的表单字段，名称/路径/发布由后端处理） */
const emptyApiDraft = (): DynamicApi => ({
  name: "",
  path: "",
  methods: ["POST"],
  perms: [],
  apiType: "TABLE",
  dsName: undefined,
  tableName: undefined,
  crudType: undefined,
  tenantColumn: undefined,
  responseFields: [],
  params: [],
  script: "",
  flow: undefined,
  asyncEnabled: false,
  enable: true,
  anonymous: false
});

const apiOptions = ref<DynamicApi[]>([]);
const apiLoading = ref(false);

/** 远程搜索可绑定的动态接口 */
const loadApiOptionList = async (keyword = "") => {
  apiLoading.value = true;
  try {
    const res = await dyApi().getList({ name: keyword, pageNum: 1, pageSize: 20 });
    apiOptions.value = res.data?.data || [];
  } finally {
    apiLoading.value = false;
  }
};

/** 选择绑定接口后同步接口类型，用于判定最大返回行数是否适用 */
const onApiSelectChange = (apiId?: string) => {
  const api = apiOptions.value.find(item => item.id === apiId);
  toolForm.apiType = api?.apiType;
  toolForm.apiCrudType = api?.crudType;
};

const openToolDialog = (row?: McpTool) => {
  // 先重置为空白，避免上一次编辑行的展示字段（apiName 等）残留
  Object.assign(toolForm, {
    id: undefined,
    serverId: currentId.value,
    apiId: undefined,
    toolName: "",
    title: "",
    description: "",
    readonly: true,
    maxRows: undefined,
    timeout: undefined,
    sort: 0,
    enable: true,
    apiName: undefined,
    apiPath: undefined,
    apiType: undefined,
    apiCrudType: undefined,
    apiVersion: undefined,
    apiOrigin: undefined,
    apiDraft: undefined,
    externalName: undefined,
    inputSchema: undefined
  });
  toolSource.value = "API";
  if (row) {
    Object.assign(toolForm, deepClone(row));
    if (row.apiOrigin === "MCP") {
      // 内建接口：展开精简表单并回显接口定义
      toolSource.value = "MCP";
      toolForm.apiDraft = emptyApiDraft();
      if (row.apiId) {
        apiDraftLoading.value = true;
        mcpApi()
          .toolApiGetById(row.apiId)
          .then(res => {
            const draft = res.data;
            draft.apiType = draft.apiType || "TABLE";
            draft.dsName = draft.apiType === "TABLE" || draft.apiType === "SQL" ? fromBackendDsName(draft.dsName) : undefined;
            draft.params = draft.params || [];
            draft.script = draft.script || "";
            toolForm.apiDraft = draft;
            //回显原上限；非适用接口由 maxRowsApplicable 的监听统一置空
            if (draft.apiType === "TABLE" && draft.crudType === "LIST") {
              toolForm.maxRows = row.maxRows ?? 100;
            }
          })
          .finally(() => {
            apiDraftLoading.value = false;
          });
      }
    } else if (row.apiId && !apiOptions.value.some(item => item.id === row.apiId)) {
      // 编辑态把当前绑定接口并入下拉选项，保证回显名称
      apiOptions.value = [
        {
          id: row.apiId,
          name: row.apiName || "",
          path: row.apiPath || "",
          apiType: row.apiType,
          crudType: row.apiCrudType
        } as DynamicApi,
        ...apiOptions.value
      ];
    }
  }
  // 绑定接口不满足生效前提时清空上限（历史数据里可能存有不会生效的值）
  if (!maxRowsApplicable.value) {
    toolForm.maxRows = undefined;
  }
  toolDialogVisible.value = true;
  if (toolSource.value === "API" && apiOptions.value.length === 0) {
    loadApiOptionList();
  }
};

/** 切换接口来源：新建内建接口时初始化空定义，切回已有接口清空内联定义（watch 先于渲染执行，避免子组件读到空定义） */
watch(toolSource, value => {
  if (value === "MCP") {
    if (!toolForm.apiDraft) {
      toolForm.apiDraft = emptyApiDraft();
    }
  } else {
    toolForm.apiDraft = undefined;
  }
});

/** 不生效时清空上限并置灰，避免展示一个不会起作用的值；恢复适用时补默认值 */
watch(maxRowsApplicable, applicable => {
  if (!applicable) {
    toolForm.maxRows = undefined;
  } else if (toolForm.maxRows == null) {
    toolForm.maxRows = 100;
  }
});

const onToolSave = async () => {
  if (toolSource.value === "MCP") {
    if (!toolForm.apiDraft) {
      toolForm.apiDraft = emptyApiDraft();
      await nextTick();
    }
    const draftError = apiFormRef.value?.validate();
    if (draftError) {
      ElMessage.error(draftError);
      return;
    }
    const draft: DynamicApi = { ...toolForm.apiDraft! };
    draft.dsName = draft.apiType === "TABLE" || draft.apiType === "SQL" ? toBackendDsName(draft.dsName) : undefined;
    toolForm.apiDraft = draft;
  } else {
    if (!toolForm.apiId) {
      ElMessage.error("请选择绑定的动态接口");
      return;
    }
    toolForm.apiDraft = undefined;
  }
  if (!toolForm.toolName || !/^[A-Za-z0-9_-]+$/.test(toolForm.toolName)) {
    ElMessage.error("工具名不能为空，且只能包含字母、数字、下划线与连字符");
    return;
  }
  toolSaving.value = true;
  try {
    await mcpApi().toolSave({
      ...toolForm,
      serverId: currentId.value!,
      maxRows: maxRowsApplicable.value ? toolForm.maxRows : undefined
    });
    toolDialogVisible.value = false;
    await loadTools();
    ElMessage.success("保存成功");
    debugToolsLoaded.value = false;
  } finally {
    toolSaving.value = false;
  }
};

const toggleToolEnable = async (row: McpTool, value: unknown) => {
  await mcpApi().toolSave({ ...row, enable: value === true });
  await loadTools();
};

const deleteTool = async (row: McpTool) => {
  await mcpApi().toolDelete([row.id!]);
  await loadTools();
  ElMessage.success("已删除");
  debugToolsLoaded.value = false;
};

// ==================== 试调 ====================
const debugTools = ref<McpToolView[]>([]);
const debugToolsLoaded = ref(false);
const debugToolName = ref("");
const debugArgs = ref("{}");
const debugCalling = ref(false);
const debugResult = ref<McpToolCallResult | null>(null);

const loadDebugTools = async () => {
  if (!form.value.serverKey) {
    return;
  }
  debugCalling.value = true;
  try {
    debugTools.value = (await mcpApi().debugToolList(form.value.serverKey)).data || [];
    debugToolsLoaded.value = true;
  } finally {
    debugCalling.value = false;
  }
};

/** 选中工具后按 inputSchema 生成参数骨架 */
const onDebugToolChange = () => {
  const tool = debugTools.value.find(item => item.name === debugToolName.value);
  if (!tool?.inputSchema) {
    return;
  }
  const properties = (tool.inputSchema.properties || {}) as Record<string, any>;
  const skeleton: Record<string, unknown> = {};
  Object.keys(properties).forEach(key => {
    const prop = properties[key] || {};
    skeleton[key] = prop.type === "integer" || prop.type === "number" ? 0 : prop.type === "boolean" ? false : prop.type === "array" ? [] : prop.type === "object" ? {} : "";
  });
  debugArgs.value = JSON.stringify(skeleton, null, 2);
};

const onDebugCall = async () => {
  if (!debugToolName.value) {
    ElMessage.error("请选择要试调的工具");
    return;
  }
  let args: Record<string, unknown>;
  try {
    args = debugArgs.value.trim() ? JSON.parse(debugArgs.value) : {};
  } catch (_) {
    ElMessage.error("调用参数不是合法的 JSON 对象");
    return;
  }
  debugCalling.value = true;
  try {
    debugResult.value = (await mcpApi().debugToolCall({
      serverKey: form.value.serverKey,
      toolName: debugToolName.value,
      arguments: args
    })).data;
  } finally {
    debugCalling.value = false;
  }
};

const debugResultText = computed(() => {
  const text = debugResult.value?.text ?? "";
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch (_) {
    return text;
  }
});

watch(tabName, value => {
  if (value === "debug" && currentId.value && !debugToolsLoaded.value) {
    loadDebugTools();
  }
});

// ==================== 通用 ====================
const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success("已复制");
  } catch (_) {
    ElMessage.warning("复制失败，请手动选择复制");
  }
};

onMounted(async () => {
  loading.value = true;
  try {
    if (currentId.value) {
      await loadDetail();
      await loadTools();
    }
  } finally {
    loading.value = false;
  }
});
</script>
<style lang="scss" scoped>
.mcp-edit {
  display: flex;
  flex-direction: column;

  .edit-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
    flex-shrink: 0;

    .page-title {
      font-size: 15px;
      font-weight: 600;
      color: var(--el-text-color-primary);
    }
  }

  .base-form {
    flex-shrink: 0;

    :deep(.el-form-item) {
      margin-bottom: 12px;
    }
  }

  .mcp-tabs {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;

    :deep(.el-tabs__content) {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    :deep(.el-tab-pane) {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: auto;
    }
  }
}

.pane-body {
  flex: 1;
  min-height: 0;
  padding: 4px 2px;

  // 全局把空态块设为绝对定位，无固定高度时会被 overflow 裁掉
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }
}

.pane-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;

  .pane-tip {
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-secondary);
  }
}

.name-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: wrap;
}

.sub-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.readonly-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.source-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.api-draft-block {
  margin-bottom: 12px;
}

.num-input {
  width: 100%;
  max-width: 220px;
}

.max-rows-tip {
  width: 100%;
  margin-top: 2px;
  line-height: 1.4;
}

.debug-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 100%;

  .field-label {
    margin: 0 0 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .debug-actions {
    display: flex;
    gap: 8px;
  }

  .debug-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .debug-result {
    margin: 0;
    padding: 10px;
    border-radius: 5px;
    background: var(--el-fill-color-light);
    max-height: 360px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-all;
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
  }
}

.url-row {
  display: flex;
  align-items: center;
  gap: 8px;

  .url-text {
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
    word-break: break-all;
  }
}

.guide-block {
  margin: 12px 0;

  .field-label {
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}
</style>

<style lang="scss">
/* 工具弹窗：固定高度不随内容撑高，内容超高时在弹窗体内滚动（dialog 脱离组件作用域，需全局样式） */
.mcp-tool-dialog {
  --el-dialog-margin-top: 8vh;

  height: 80vh;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .el-dialog__footer {
    flex-shrink: 0;
  }
}

/* 窄弹窗（已有动态接口）：内容少，高度随内容自适应，上限 80vh 超出时仍体内滚动 */
.mcp-tool-dialog--compact {
  height: auto;
  max-height: 80vh;
}
</style>