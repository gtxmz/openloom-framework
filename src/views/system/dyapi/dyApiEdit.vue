<template>
  <div class="table-box" style="position: relative">
    <div style="position: absolute; width: auto; right: 5px; top: 5px; float: right; z-index: 10">
      <el-tooltip
        :enterable="false"
        :content="
          currentId
            ? '通过对话生成或修改接口配置；校验通过后可一键回填表单（仍需人工保存草稿并在列表页发布）'
            : '请先保存草稿后再使用 AI 生成（生成记录需要接口 ID）'
        "
        effect="dark"
        placement="top"
        popper-class="ai-entry-tooltip"
      >
        <span class="ai-entry-wrap">
          <el-button :disabled="!currentId" @click="aiPanelVisible = true">
            <Icon icon="ep:magic-stick" width="15" />
            <span class="ai-entry-text">AI 生成</span>
          </el-button>
        </span>
      </el-tooltip>
      <el-button :loading="saving" :disabled="loading" type="primary" @click="onSaveDraft"> 保存 </el-button>
      <el-button v-if="currentId" :disabled="loading" @click="versionDialogVisible = true"> 版本管理 </el-button>
      <el-button @click="go2List()"> 返 回 </el-button>
    </div>
    <div v-if="currentId" class="version-alerts">
      <el-alert
        v-if="versionBehind"
        type="error"
        :closable="false"
        show-icon
        :title="`当前生效 v${form.version ?? 0} 不是最新版本（最新 v${form.latestVersion ?? 0}）`"
        description="运行中的接口仍使用当前生效版本；可在「版本管理」中把任意历史版本恢复为当前生效版本。"
      />
      <el-alert
        v-if="form.hasDraft"
        type="warning"
        :closable="false"
        show-icon
        :title="`存在未发布的草稿${form.draftUpdateTime ? `（保存于 ${form.draftUpdateTime}）` : ''}`"
        description="当前编辑的是草稿内容，请在列表页点击「发布」，校验通过后才会对接口调用生效。"
      />
    </div>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
      <div class="type-bar">
        <span class="type-label">接口类型</span>
        <el-radio-group v-model="form.apiType" :disabled="loading" @change="onTypeChange">
          <el-radio-button v-for="item in DY_API_TYPE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</el-radio-button>
        </el-radio-group>
      </div>
      <el-tabs v-model="tabName" type="border-card" :class="{ 'dy-tabs--flush': tabName === 'flow' }">
        <el-tab-pane label="参数" name="parameter" v-loading="loading">
          <el-scrollbar>
            <el-alert type="warning" show-icon :closable="false" style="margin-bottom: 10px">
              动态接口若未设置权限（该权限同菜单中的权限按钮）则<el-tag type="danger">可匿名访问</el-tag>，建议设置权限或者在代码中控制权限，可通过
              <el-tag type="danger">AuthUtils.getUserInfo()</el-tag> 或
              <el-tag type="danger">AuthUtils.getUserInfoNotNull()</el-tag> 获取用户信息后进行判断
            </el-alert>
            <el-row :gutter="20" style="margin: 0">
              <el-col :span="12">
                <el-form-item label="名称" prop="name">
                  <el-input v-model="form.name" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="路径" prop="path">
                  <el-input v-model="form.path" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="方法" prop="methods">
                  <el-select v-model="form.methods" placeholder="请选择方法" multiple>
                    <el-option label="GET" value="GET" />
                    <el-option label="POST" value="POST" />
                    <el-option label="PUT" value="PUT" />
                    <el-option label="DELETE" value="DELETE" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="权限" prop="perms">
                  <ValueList v-model="form.perms!" :max-height="1000" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="启用" prop="enable">
                  <el-switch v-model="form.enable" />
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item prop="anonymous">
                  <template #label>
                    <span class="icon-container">
                      允许匿名访问
                      <IconHelp
                        >开启后未登录请求仅允许只读执行：表绑定仅 LIST/DETAIL、手写 SQL 仅 SELECT，脚本类一律拒绝；写操作必须登录并按权限校验。默认关闭</IconHelp
                      >
                    </span>
                  </template>
                  <el-switch v-model="form.anonymous" />
                </el-form-item>
              </el-col>
              <el-col v-if="form.apiType !== 'TABLE' && form.apiType !== 'DATA_FLOW'" :span="8">
                <el-form-item prop="timeout">
                  <template #label>
                    <span class="icon-container">
                      执行超时
                      <IconHelp>执行超时时间（秒），超时中断执行；留空按场景默认（3 秒）</IconHelp>
                    </span>
                  </template>
                  <el-input-number v-model="form.timeout" :min="1" :max="86400" :step="1" placeholder="默认" style="width: 100%" />
                </el-form-item>
              </el-col>
              <el-col v-if="form.apiType === 'DATA_FLOW'" :span="8">
                <el-form-item prop="asyncEnabled">
                  <template #label>
                    <span class="icon-container">
                      异步执行
                      <IconHelp>开启后请求立即返回受理结果，流程在后台执行；执行结果在「运行记录」中查看。默认关闭（同步返回执行结果）</IconHelp>
                    </span>
                  </template>
                  <el-switch v-model="form.asyncEnabled" />
                </el-form-item>
              </el-col>
              <template v-if="form.apiType === 'TABLE'">
                <el-col :span="12">
                  <el-form-item label="数据源" prop="dsName">
                    <el-select v-model="form.dsName" placeholder="请选择数据源" @change="onDsChange()">
                      <el-option v-for="item in dsOptions" :key="item.value" :label="item.label" :value="item.value" />
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item label="数据库表" prop="tableName">
                    <el-select
                      v-model="form.tableName"
                      placeholder="请选择表/视图"
                      filterable
                      :filter-method="onTableFilter"
                      :loading="tableLoading"
                      @change="onTableChange()"
                    >
                      <el-option v-for="item in filteredTables" :key="item.name" :label="item.name" :value="item.name">
                        <span class="meta-opt">
                          <span class="meta-name">{{ item.name }}</span>
                          <el-tag v-if="item.tableType === 'VIEW'" size="small" type="warning" class="meta-tag">视图</el-tag>
                          <el-tag v-if="item.comment" size="small" type="info" class="meta-tag">{{ item.comment }}</el-tag>
                        </span>
                      </el-option>
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col :span="12">
                  <el-form-item prop="crudType">
                    <template #label>
                      <span class="icon-container">
                        操作类型
                        <IconHelp>列表查询支持分页与排序参数；详情/修改/删除按主键 id 操作；新增/修改自动填充审计字段</IconHelp>
                      </span>
                    </template>
                    <el-select v-model="form.crudType" placeholder="请选择操作类型" @change="onCrudTypeChange()">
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
                  <el-form-item prop="tenantColumn">
                    <template #label>
                      <span class="icon-container">
                        租户列
                        <IconHelp>可选；配置后查询/修改/删除自动附加当前请求租户条件，新增自动填充当前租户 ID</IconHelp>
                      </span>
                    </template>
                    <el-select
                      v-model="form.tenantColumn"
                      placeholder="不启用租户过滤"
                      clearable
                      filterable
                      :filter-method="onColumnFilter"
                      @change="onTenantChange()"
                    >
                      <el-option v-for="item in filteredColumns" :key="item.name" :label="item.name" :value="item.name">
                        <span class="meta-opt">
                          <span class="meta-name">{{ item.name }}</span>
                          <el-tag v-if="item.comment" size="small" type="info" class="meta-tag">{{ item.comment }}</el-tag>
                        </span>
                      </el-option>
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col v-if="form.crudType === 'LIST'" :span="24">
                  <el-form-item label="请求参数">
                    <div class="list-param-tip">
                      <div>分页：<code>pageNum</code> 页码（默认 1）、<code>pageSize</code> 每页条数（默认 20，最大 100）——示例 <code>?pageNum=2&amp;pageSize=10</code></div>
                      <div>排序：<code>sortColumn</code> 排序列名、<code>sortOrder</code> 排序方向 <code>asc</code>/<code>desc</code>（默认 asc）——示例 <code>?sortColumn=create_time&amp;sortOrder=desc</code>；不传排序列且存在 id 列时按 id 倒序</div>
                      <div>过滤：其余请求键按表列名等值匹配（不区分大小写，空值忽略，值按列类型自动转换）——示例 <code>?status=1&amp;user_name=张三</code>；过滤/排序不受响应字段勾选限制</div>
                      <div>参数位置：URL query 或表单参数（列表查询不读取 JSON 请求体）</div>
                      <div>返回：<code>{ data 列表, total 总数 }</code></div>
                    </div>
                  </el-form-item>
                </el-col>
              </template>
              <el-col v-if="form.apiType === 'SQL'" :span="12">
                <el-form-item label="数据源" prop="dsName">
                  <el-select v-model="form.dsName" placeholder="请选择数据源" @change="onSqlDsChange()">
                    <el-option v-for="item in dsOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="备注" prop="remark">
                  <el-input v-model="form.remark" type="textarea" />
                </el-form-item>
              </el-col>
              <el-col v-if="form.apiType === 'TABLE' || form.apiType === 'SQL'" :span="24">
                <el-form-item label="响应字段">
                  <div class="resp-fields">
                    <div class="resp-fields-bar">
                      <span class="tip">
                        {{
                          form.apiType === "TABLE"
                            ? fieldScopeTip
                            : "响应字段在保存时通过示例参数的真实查询推算，供动态页面设计器组件绑定；SQL 变化后请重新推算"
                        }}
                      </span>
                      <el-button size="small" :loading="refreshing" :disabled="loading" @click="onRefreshFields()">重新推算</el-button>
                    </div>
                    <el-table
                      v-if="form.apiType === 'TABLE'"
                      :data="columnOptions"
                      size="small"
                      border
                      style="width: 100%"
                      empty-text="请先选择数据库表"
                    >
                      <el-table-column align="center" label="选择" width="60">
                        <template #default="scope">
                          <el-checkbox
                            :model-value="isFieldChecked(toFieldRow(scope.row))"
                            :disabled="isFieldDisabled(toFieldRow(scope.row))"
                            @change="toggleField(toFieldRow(scope.row))"
                          />
                        </template>
                      </el-table-column>
                      <el-table-column align="center" label="字段名" prop="name" />
                      <el-table-column align="center" label="语义类型" width="110">
                        <template #default="scope">
                          {{ DY_COLUMN_KIND_LABEL[scope.row.kind] || scope.row.kind || "--" }}
                        </template>
                      </el-table-column>
                      <el-table-column align="center" label="数据库类型" prop="type" />
                      <el-table-column align="center" label="注释" prop="comment" />
                    </el-table>
                    <el-table
                      v-else
                      :data="form.responseFields || []"
                      size="small"
                      border
                      style="width: 100%"
                      empty-text="暂未推算（保存时可按示例参数推算）"
                    >
                      <el-table-column align="center" label="字段名" prop="name" />
                      <el-table-column align="center" label="语义类型" width="110">
                        <template #default="scope">
                          {{ DY_COLUMN_KIND_LABEL[scope.row.kind] || scope.row.kind || "--" }}
                        </template>
                      </el-table-column>
                      <el-table-column align="center" label="数据库类型" prop="type" />
                      <el-table-column align="center" label="注释" prop="comment" />
                    </el-table>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>
          </el-scrollbar>
        </el-tab-pane>
        <el-tab-pane label="入参定义" name="params" v-loading="loading">
          <el-scrollbar>
            <dyApiParamEditor ref="paramEditorRef" v-model="form.params!" />
          </el-scrollbar>
        </el-tab-pane>
        <el-tab-pane v-if="form.apiType === 'DATA_FLOW'" label="流程设计" name="flow">
          <DataFlowDesignPanel
            ref="flowPanelRef"
            :model-value="form.flow ?? null"
            :node-types="flowNodeTypes"
            :datasources="flowDatasources"
            :api-params="form.params"
            scene="API"
            :owner-id="currentId ?? ''"
            @update:model-value="onFlowChange"
          />
        </el-tab-pane>
        <el-tab-pane v-if="form.apiType === 'SCRIPT' || form.apiType === 'SQL'" :label="form.apiType === 'SQL' ? 'SQL' : '代码'" name="script">
          <el-alert
            v-if="form.apiType === 'SCRIPT'"
            ref="alertCompRef"
            v-show="!closeAlert"
            :dangerouslyUseHTMLString="true"
            type="warning"
            show-icon
            style="margin-bottom: 5px"
            @close="onAlertClose()"
            >代码必须要有返回值，建议先在本地<el-tag>IDE</el-tag>中调试好后复制到下方，返回值会被包装成
            <el-tag type="danger">ApiResult</el-tag>类型 ，若需要其他类型的，请返回
            <el-tag type="danger">MapResult</el-tag>、<el-tag type="danger">StringResult</el-tag>或
            <el-tag type="danger">FileResult</el-tag> 类型，详见
            <a href="https://doc.sp.com/doc/52/" style="color: #4fa8f1" target="_blank">说明</a>
          </el-alert>
          <el-alert v-else type="info" show-icon :closable="false" style="margin-bottom: 5px">
            参数注入：<code v-pre>{{ }}</code> 内为<el-link type="primary" href="https://solon.noear.org/article/1043" target="_blank" style="vertical-align: baseline">SnEL表达式</el-link>，执行时以参数绑定方式注入（不拼接到 SQL 文本，可防注入）。可用上下文：
            <el-tag><code v-pre>{{ query.name }}</code></el-tag>（URL 与表单参数）、
            <el-tag><code v-pre>{{ jsonBody.name }}</code></el-tag>（JSON 请求体字段）、
            <el-tag><code v-pre>{{ header.token }}</code></el-tag>（请求头）、
            <el-tag><code v-pre>{{ compId }}</code></el-tag>（当前请求租户 ID，未登录为 null）
          </el-alert>
          <MonacoEditor
            v-model="form.script"
            class="script-editor"
            :language="form.apiType === 'SQL' ? 'sql' : 'java'"
            :completion-provider="sqlCompletionProvider"
            :diagnostics-provider="sqlDiagnosticsProvider"
            v-loading="loading"
          />
        </el-tab-pane>
        <el-tab-pane v-if="form.apiType !== 'DATA_FLOW'" label="调试" name="debug">
          <dyApiDebugPanel :api="form" />
        </el-tab-pane>
      </el-tabs>
    </el-form>
    <dyApiInferFieldsDialog ref="inferDialogRef" />

    <!-- 版本管理对话框 -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="接口版本"
      :fetch-versions="fetchVersions"
      :restore="restoreVersion"
      :remove="deleteVersion"
      allow-delete
      :draft-update-time="form.draftUpdateTime"
      restore-scope-text="该版本的接口设计定义（方法 / 脚本 / 超时 / 数据源与表 / 操作类型 / 租户列 / 响应字段 / 入参定义）"
      keep-scope-text="草稿保留不动；名称 / 路径 / 权限 / 备注 / 启用等元数据、其他版本内容与 maxVersion 均不变"
      footer-tip="恢复仅把该版本的设计定义切为当前生效版本，草稿保留；当前生效版本不可删除，删除后版本号不会复用。"
      @changed="loadDetail()"
    />

    <!-- AI 生成面板：与动态页面/在线组件同一底座 -->
    <AiDevPanel
      ref="aiPanelRef"
      v-model:visible="aiPanelVisible"
      :key="DY_API_SCENE_KEY"
      :scene-key="DY_API_SCENE_KEY"
      biz-type="dyApi"
      :biz-id="currentId ?? ''"
      :title="form.name || '动态接口'"
      :params="aiSceneParams"
      apply-target="表单"
      @apply="applyAiChanges"
    />
  </div>
</template>
<script lang="ts" setup>
import { computed, nextTick, onMounted, ref } from "vue";
import { ElMessage, ElMessageBox, FormInstance, FormRules } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import { dyApi } from "@/api/modules/system/dyApi";
import { datasourceApi } from "@/api/modules/system/datasource";
import ValueList from "@/components/ValueList/index.vue";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import IconHelp from "@/components/IconHelp/index.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import AiDevPanel from "@/ai/ui/AiDevPanel.vue";
import { useRoute } from "vue-router";
import { useTabsStore } from "@/stores/modules/tabs";
import { SimpleRoleType } from "@/typings/platform/role";
import { roleApi } from "@/api/modules/platform/role";
import { router } from "@/routers";
import { deepClone } from "@/utils/dataUtil";
import mittBus from "@/utils/mittBus";
import dyApiDebugPanel from "./components/dyApiDebugPanel.vue";
import dyApiInferFieldsDialog from "./components/dyApiInferFieldsDialog.vue";
import dyApiParamEditor from "./components/dyApiParamEditor.vue";
import DataFlowDesignPanel from "@/components/DataFlowEditor/DataFlowDesignPanel.vue";
import type { DfDefinition, DfNodeTypeMeta } from "@/components/DataFlowEditor/types/meta";
import { dataFlow } from "@/api/modules/system/dataFlow";
import { DY_API_CRUD_OPTIONS, DY_API_DEFAULT_SCRIPTS, DY_API_TYPE_OPTIONS, DY_COLUMN_KIND_LABEL, DY_FIELD_SCOPE_TIP } from "./utils/options";
import { dropFixedFields, isFixedField, isIdField, pickFields, staleFieldNames } from "./utils/responseFields";
import { clearSqlCompletionCache, createSqlCompletionProvider, createSqlDiagnosticsProvider } from "./utils/sqlCompletion";
import { DEFAULT_DS_VALUE, fromBackendDsName, toBackendDsName } from "./utils/dsName";
// AI 场景注册（副作用）+ 场景键与快照类型
import { DY_API_SCENE_KEY, type DyApiSnapshot } from "@/ai/scenes";

const DYAPI_ALERT_CLOSED_KEY = "dyapi_alert_close";
const closeAlert = window.localStorage.getItem(DYAPI_ALERT_CLOSED_KEY) === "true";

const route = useRoute();
const currentId = ref<string | undefined>(route.params && (route.params.id as string));
const formRef = ref<FormInstance>();
const loading = ref(false);
const saving = ref(false);
const versionDialogVisible = ref(false);
const versionBehind = computed(() => (form.value.version ?? 0) < (form.value.latestVersion ?? 0));
const defaultValue: DynamicApi = {
  id: "",
  name: "",
  path: "",
  methods: [],
  perms: [],
  apiType: "SCRIPT",
  dsName: undefined,
  tableName: undefined,
  crudType: undefined,
  tenantColumn: undefined,
  responseFields: [],
  params: [],
  script: "",
  enable: true,
  anonymous: false,
  timeout: undefined,
  flow: undefined,
  asyncEnabled: false
};
const form = ref<DynamicApi>(deepClone(defaultValue));
/** 当前响应字段的生成依据快照（接口类型/数据源/脚本三者一致时视为字段最新；null=无基线，按需提示） */
const fieldsBase = ref<{ apiType: string; dsName: string | undefined; script: string } | null>(null);
const roleData = ref<SimpleRoleType[]>([]);
const rules = computed<FormRules<DynamicApi>>(() => {
  const result: FormRules<DynamicApi> = {
    name: [{ required: true, message: "请输入名称", trigger: "blur" }],
    path: [
      {
        required: true,
        validator: (_, value: string, callback) => {
          if (!value || value.trim() === "") {
            callback(new Error("路径不能为空"));
          } else {
            if (!value.startsWith("/")) {
              callback(new Error("路径必须以 / 开头"));
            } else if (value.endsWith("/")) {
              callback(new Error("路径不能以 / 结尾"));
            } else {
              callback();
            }
          }
        },
        trigger: "blur"
      }
    ],
    methods: [{ required: true, message: "请选择方法", trigger: "blur" }],
    perms: [
      {
        required: false,
        validator: (_, value: string[], callback) => {
          if (value && value.some(v => !v || v.trim() === "")) {
            callback(new Error("权限列表中不能有空值"));
          } else {
            callback();
          }
        },
        trigger: "blur"
      }
    ],
    enable: [{ required: true, message: "请选择是否启用", trigger: "change" }]
  };
  if (form.value.apiType === "TABLE" || form.value.apiType === "SQL") {
    result.dsName = [
      {
        required: true,
        validator: (_, value: string | undefined, callback) => {
          // 空串表示「默认数据源」，仅未选择（undefined/null）时报错
          if (value === undefined || value === null) {
            callback(new Error("请选择数据源"));
          } else {
            callback();
          }
        },
        trigger: "change"
      }
    ];
  }
  if (form.value.apiType === "TABLE") {
    result.tableName = [{ required: true, message: "请选择数据库表", trigger: "change" }];
    result.crudType = [{ required: true, message: "请选择操作类型", trigger: "change" }];
  }
  if (form.value.apiType === "SCRIPT" || form.value.apiType === "SQL") {
    result.script = [{ required: true, message: form.value.apiType === "SQL" ? "SQL 不能为空" : "请输入脚本", trigger: "blur" }];
  }
  return result;
});
const tabName = ref<"parameter" | "params" | "flow" | "script" | "debug">("parameter");
const dsList = ref<DataSource[]>([]);
const tableOptions = ref<DyApiTableMeta[]>([]);
const columnOptions = ref<DyApiField[]>([]);
const tableLoading = ref(false);
const refreshing = ref(false);
const inferDialogRef = ref<InstanceType<typeof dyApiInferFieldsDialog>>();
const paramEditorRef = ref<InstanceType<typeof dyApiParamEditor>>();

/** 数据源下拉选项（启用项；默认数据源用哨兵值承载选中态，提交前转空串） */
const dsOptions = computed(() => {
  return dsList.value
    .filter(ds => ds.enable)
    .map(ds => ({ value: ds.defaults ? DEFAULT_DS_VALUE : ds.name, label: ds.defaults ? "默认数据源" : ds.name }));
});

/** 流程设计画布节点元数据（场景=API，含「接口输出」节点；按需加载） */
const flowNodeTypes = ref<DfNodeTypeMeta[]>([]);
const flowPanelRef = ref<InstanceType<typeof DataFlowDesignPanel>>();

/** 流程设计画布数据源候选（与接口数据源清单同源，ds-ref 属性使用；dbType 供 SQL 补全方言推断） */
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

/** 画布变更快照写回表单（保存草稿时随设计定义提交） */
const onFlowChange = (definition: DfDefinition) => {
  form.value.flow = definition;
};

/** 当前所选数据源的数据库类型（DatabaseEnum 名，用于 SQL 方言关键字提示） */
const currentDbType = (): string | undefined => {
  const dsName = toBackendDsName(form.value.dsName);
  const hit = dsName ? dsList.value.find(ds => ds.name === dsName) : dsList.value.find(ds => ds.defaults);
  return hit?.dbType;
};

/** SQL 智能提示提供者（仅手写 SQL 类启用；数据源在补全时实时读取，无需重建） */
const sqlCompletionProvider = computed(() => {
  if (form.value.apiType !== "SQL") {
    return undefined;
  }
  return createSqlCompletionProvider(
    () => toBackendDsName(form.value.dsName),
    () => currentDbType()
  );
});

/** SQL 诊断提供者（仅手写 SQL 类启用；模板参数会先遮蔽再校验，避免误报） */
const sqlDiagnosticsProvider = computed(() => {
  if (form.value.apiType !== "SQL") {
    return undefined;
  }
  return createSqlDiagnosticsProvider(
    () => toBackendDsName(form.value.dsName),
    () => currentDbType()
  );
});

/** 加载数据源列表 */
const loadDataSources = async () => {
  try {
    dsList.value = (await datasourceApi().getList()).data || [];
  } catch (_) {
    dsList.value = [];
  }
};

/** 当前绑定的数据库对象是否为视图（视图只读，操作类型仅允许列表/详情查询） */
const isViewTable = computed(() => {
  const tableName = form.value.tableName;
  if (!tableName) {
    return false;
  }
  return tableOptions.value.some(
    item => item.name.toLowerCase() === tableName.toLowerCase() && item.tableType === "VIEW"
  );
});

/** 视图只读：操作类型残留新增/修改/删除时回退为列表查询并提示（历史配置或切表残留） */
const ensureViewCrudType = () => {
  const crudType = form.value.crudType;
  if (!isViewTable.value || !crudType || crudType === "LIST" || crudType === "DETAIL") {
    return;
  }
  form.value.crudType = "LIST";
  ElMessage.warning("数据库视图仅支持查询操作，操作类型已重置为列表查询");
};

/** 加载可绑定的表与视图清单（视图选中后由操作类型下拉限制为查询类操作） */
const loadTables = async () => {
  tableLoading.value = true;
  try {
    const list = (await dyApi().metaTables(toBackendDsName(form.value.dsName))).data || [];
    tableOptions.value = list;
    ensureViewCrudType();
  } catch (_) {
    tableOptions.value = [];
  } finally {
    tableLoading.value = false;
  }
};

/** 加载所选表的列清单（租户列下拉选项） */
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

/** 表下拉过滤关键词（自定义 filter-method 接管后需自行过滤） */
const tableFilterText = ref("");
/** 租户列下拉过滤关键词 */
const columnFilterText = ref("");

/** 表下拉选项（按名称或注释包含过滤） */
const filteredTables = computed(() => {
  const kw = tableFilterText.value.trim().toLowerCase();
  if (!kw) {
    return tableOptions.value;
  }
  return tableOptions.value.filter(item => item.name.toLowerCase().includes(kw) || (item.comment || "").toLowerCase().includes(kw));
});

/** 租户列下拉选项（按名称或注释包含过滤） */
const filteredColumns = computed(() => {
  const kw = columnFilterText.value.trim().toLowerCase();
  if (!kw) {
    return columnOptions.value;
  }
  return columnOptions.value.filter(item => item.name.toLowerCase().includes(kw) || (item.comment || "").toLowerCase().includes(kw));
});

/** 表下拉过滤回调 */
const onTableFilter = (text: string) => {
  tableFilterText.value = text;
};

/** 租户列下拉过滤回调 */
const onColumnFilter = (text: string) => {
  columnFilterText.value = text;
};

/** 响应字段作用提示（表绑定按操作类型取文案；表结构变更需重取列清单的提示统一附加） */
const fieldScopeTip = computed(() => {
  const tip = DY_FIELD_SCOPE_TIP[form.value.crudType || "LIST"];
  return `${tip}；表结构变更后请点击「重新推算」重取列清单`;
});

/** 表格插槽行收口（EP DefaultRow → DyApiField；模板内禁用 as 断言） */
const toFieldRow = (row: unknown): DyApiField => row as DyApiField;

/** 是否处于写入侧作用域（新增/修改：系统维护列不可勾选并从清单剔除；查询/删除侧不受限） */
const writeScoped = computed(() => form.value.apiType === "TABLE" && (form.value.crudType === "ADD" || form.value.crudType === "UPDATE"));

/** 勾选字段名（小写）集合（勾选状态由 form.responseFields 派生，不引入额外状态） */
const checkedFieldNames = computed(() => new Set((form.value.responseFields || []).map(item => item.name.toLowerCase())));

/** 字段是否已勾选 */
const isFieldChecked = (row: DyApiField): boolean => checkedFieldNames.value.has(row.name.toLowerCase());

/** 字段是否属写入侧固定列（系统维护列 deleted/审计列，或命中接口配置的租户列；id 除外——走强制包含+禁取消） */
const isFixedRow = (row: DyApiField): boolean => isFixedField(row, form.value.tenantColumn);

/** 勾选框是否禁用（id 恒禁取消；新增/修改时系统维护列禁勾选） */
const isFieldDisabled = (row: DyApiField): boolean => isIdField(row) || (writeScoped.value && isFixedRow(row));

/** 切换单个字段勾选（禁用行不可切换；允许取消到空，保存由 guard 拦截） */
const toggleField = (row: DyApiField) => {
  if (isFieldDisabled(row)) {
    return;
  }
  const names = new Set(checkedFieldNames.value);
  if (names.has(row.name.toLowerCase())) {
    names.delete(row.name.toLowerCase());
  } else {
    names.add(row.name.toLowerCase());
  }
  form.value.responseFields = columnOptions.value.filter(item => names.has(item.name.toLowerCase()));
};

/** 勾选按最新表结构同步后的变化提示（返回是否有变化；剔列/补 id/移除系统维护列以 warning 明细提示） */
const warnFieldChanges = (saved: string[]): boolean => {
  const stale = staleFieldNames(columnOptions.value, saved);
  const missedId = columnOptions.value.some(isIdField) && !saved.some(name => name.toLowerCase() === "id");
  const savedLower = new Set(saved.map(name => name.toLowerCase()));
  const fixedDropped = writeScoped.value
    ? columnOptions.value.filter(item => savedLower.has(item.name.toLowerCase()) && isFixedRow(item)).map(item => item.name)
    : [];
  if (stale.length === 0 && !missedId && fixedDropped.length === 0) {
    return false;
  }
  const parts: string[] = [];
  if (stale.length > 0) {
    parts.push("已剔除表中不存在的列：" + stale.join("、"));
  }
  if (fixedDropped.length > 0) {
    parts.push("已移除系统维护列：" + fixedDropped.join("、"));
  }
  if (missedId) {
    parts.push("已补入 id 列");
  }
  ElMessage.warning(parts.join("；"));
  return true;
};

/** 按候选列挑选勾选字段（null=全选），写入侧（新增/修改）自动剔除系统维护列（deleted/审计/租户，id 保留） */
const applyPick = (names?: string[] | null): DyApiField[] => {
  const picked = pickFields(columnOptions.value, names);
  return writeScoped.value ? dropFixedFields(picked, form.value.tenantColumn) : picked;
};

/** 编辑态归一化勾选字段：剔除表中已不存在的列、表有 id 列时补 id；已存清单为空（无裁剪语义）按全选呈现 */
const normalizeCheckedFields = () => {
  if (columnOptions.value.length === 0) {
    return;
  }
  const saved = (form.value.responseFields || []).map(item => item.name);
  form.value.responseFields = applyPick(saved.length === 0 ? null : saved);
  if (saved.length > 0) {
    warnFieldChanges(saved);
  }
};

/** 用户切换接口类型（程序回填不触发）：替换默认模板 + 切换页签 + 加载表清单 */
const onTypeChange = () => {
  const apiType = form.value.apiType || "SCRIPT";
  if (!form.value.script || Object.values(DY_API_DEFAULT_SCRIPTS).includes(form.value.script)) {
    form.value.script = DY_API_DEFAULT_SCRIPTS[apiType];
  }
  if (apiType === "TABLE") {
    if (tabName.value === "script" || tabName.value === "flow") {
      tabName.value = "parameter";
    }
    if (tableOptions.value.length === 0) {
      loadTables();
    }
    ensureViewCrudType();
    return;
  }
  if (apiType === "DATA_FLOW") {
    if (tabName.value === "script" || tabName.value === "debug") {
      tabName.value = "flow";
    }
    loadFlowNodeTypes();
    return;
  }
  if (tabName.value === "flow") {
    tabName.value = "parameter";
  }
};

/** 用户切换数据源（表绑定类同时重置表/租户列并重拉表清单） */
const onDsChange = () => {
  clearSqlCompletionCache();
  form.value.tableName = undefined;
  form.value.tenantColumn = undefined;
  loadTables();
  loadColumns();
};

/** 用户切换数据源（手写 SQL 类仅清理补全缓存，表/字段在补全时按新数据源重新拉取） */
const onSqlDsChange = () => {
  clearSqlCompletionCache();
};

/** 用户切换绑定表：重置租户列、视图回退查询类操作、重拉列清单，响应字段按新表全列默认全选（写入侧剔除系统维护列） */
const onTableChange = async () => {
  form.value.tenantColumn = undefined;
  ensureViewCrudType();
  await loadColumns();
  form.value.responseFields = applyPick(null);
};

/** 用户切换操作类型：归一化勾选（切到新增/修改时系统维护列从清单剔除；切回查询侧不自动回填） */
const onCrudTypeChange = () => {
  normalizeCheckedFields();
};

/** 用户切换租户列：归一化勾选（写入侧新租户列从清单剔除；清空仅按常规规则归一） */
const onTenantChange = () => {
  normalizeCheckedFields();
};

/** 采集当前响应字段的生成依据（表单域口径，数据源含默认哨兵值） */
const fieldsSnapshot = () => ({
  apiType: form.value.apiType || "SCRIPT",
  dsName: form.value.dsName,
  script: form.value.script || ""
});

/** 以当前状态重置字段推算基线（详情加载、保存重拉、推算成功后调用） */
const syncFieldsBase = () => {
  fieldsBase.value = fieldsSnapshot();
};

/** 重新推算响应字段（表绑定=重取列清单并按既有勾选保留交集；手写 SQL=示例参数做真实查询） */
const onRefreshFields = async () => {
  if (form.value.apiType === "TABLE") {
    refreshing.value = true;
    try {
      const saved = (form.value.responseFields || []).map(item => item.name);
      await loadColumns();
      if (columnOptions.value.length === 0) {
        ElMessage.warning("未取到表列清单，响应字段保持不变");
        refreshing.value = false;
        return;
      }
      // 既有勾选保留交集（新列默认不勾）、写入侧剔除系统维护列；已存清单为空按全选呈现
      form.value.responseFields = applyPick(saved.length === 0 ? null : saved);
      syncFieldsBase();
      if (!(saved.length > 0 && warnFieldChanges(saved))) {
        ElMessage.success("已按最新表结构刷新为 " + form.value.responseFields.length + " 个响应字段");
      }
    } catch (_) {
      // 失败提示由全局拦截器弹出
    }
    refreshing.value = false;
    return;
  }
  const action = await inferDialogRef.value?.open(form.value, "refresh");
  if (action === "done") {
    syncFieldsBase();
  }
};

/** 手写 SQL 类保存前是否需要推算响应字段（字段为空，或字段生成依据——类型/数据源/SQL——较基线有变化） */
const needInferFields = () => {
  if (form.value.apiType !== "SQL") {
    return false;
  }
  if (!form.value.responseFields || form.value.responseFields.length === 0) {
    return true;
  }
  const base = fieldsBase.value;
  if (!base) {
    return true;
  }
  const current = fieldsSnapshot();
  return base.apiType !== current.apiType || base.dsName !== current.dsName || base.script !== current.script;
};

/** 有草稿时用草稿定义覆盖设计字段（脚本/类型/数据源等），元数据仍取主表 */
const applyDraftDefinition = () => {
  if (!form.value.hasDraft || !form.value.draftDefinition) {
    return;
  }
  try {
    const draft = JSON.parse(form.value.draftDefinition);
    form.value.methods = draft.methods ?? [];
    form.value.apiType = draft.apiType ?? form.value.apiType;
    form.value.script = draft.script ?? "";
    form.value.timeout = draft.timeout ?? undefined;
    form.value.dsName = draft.dsName ?? undefined;
    form.value.tableName = draft.tableName ?? undefined;
    form.value.crudType = draft.crudType ?? undefined;
    form.value.tenantColumn = draft.tenantColumn ?? undefined;
    form.value.responseFields = draft.responseFields ?? [];
    form.value.params = draft.params ?? [];
    form.value.flow = draft.flow ?? form.value.flow;
    form.value.asyncEnabled = draft.asyncEnabled ?? form.value.asyncEnabled;
  } catch (e) {
    console.error("草稿定义解析失败", e);
  }
};

/** 加载接口详情（编辑态）：有草稿时叠加草稿设计内容，并重置字段推算基线 */
const loadDetail = async () => {
  form.value = (await dyApi().getById(currentId.value!)).data;
  form.value.apiType = form.value.apiType || "SCRIPT";
  form.value.perms = form.value.perms || [];
  form.value.params = form.value.params || [];
  applyDraftDefinition();
  if (form.value.apiType === "TABLE" || form.value.apiType === "SQL") {
    // 后端空值（默认数据源）转哨兵值，保证数据源下拉的选中态正常回显
    form.value.dsName = fromBackendDsName(form.value.dsName);
  }
  if (form.value.apiType === "DATA_FLOW") {
    form.value.asyncEnabled = form.value.asyncEnabled ?? false;
    await loadFlowNodeTypes();
  }
  syncFieldsBase();
};

/** 保存：仅基础校验，不编译脚本、不试运行 SQL，不影响运行中的接口；手写SQL类字段为空或依据变化时先推算响应字段 */
const onSaveDraft = async () => {
  if (saving.value) {
    return;
  }
  if (!form.value.name || form.value.name.trim() === "") {
    ElMessage.error("请输入名称");
    return;
  }
  if (!form.value.path || form.value.path.trim() === "") {
    ElMessage.error("路径不能为空");
    return;
  }
  if (!(form.value.methods || []).length) {
    ElMessage.error("请选择方法");
    return;
  }
  if (form.value.enable === undefined || form.value.enable === null) {
    ElMessage.error("请选择是否启用");
    return;
  }
  const paramError = paramEditorRef.value?.validate();
  if (paramError) {
    tabName.value = "params";
    ElMessage.error(paramError);
    return;
  }
  if (form.value.apiType === "DATA_FLOW") {
    const definition = flowPanelRef.value?.getDefinition();
    if (!definition || !definition.nodes?.length) {
      tabName.value = "flow";
      ElMessage.error("请先在「流程设计」中编排流程（至少一个节点）");
      return;
    }
    const flowError = flowPanelRef.value?.validate?.() ?? "";
    if (flowError) {
      tabName.value = "flow";
      ElMessage.error(flowError);
      return;
    }
    //匿名 + 脚本节点：脚本可读写数据库与文件，运行期写节点校验不覆盖脚本节点，保存前必须显式确认
    if (form.value.anonymous && (definition.nodes || []).some(n => n.type === "builtin:script")) {
      try {
        await ElMessageBox.confirm(
          "当前接口允许匿名访问，且数据处理流中包含脚本节点。匿名调用者无需登录即可触发脚本执行，而脚本可读写数据库与文件，存在数据泄露或被滥用的风险。请确认已评估该风险。",
          "匿名接口包含脚本节点",
          { type: "warning", confirmButtonText: "仍然保存", cancelButtonText: "返回修改" }
        );
      } catch {
        tabName.value = "flow";
        return;
      }
    }
    form.value.flow = definition;
  }
  if (needInferFields()) {
    const action = await inferDialogRef.value?.open(form.value, "save");
    if (action === "cancel") {
      return;
    }
    if (action === "done") {
      syncFieldsBase();
    }
  }
  saving.value = true;
  try {
    const payload = { ...form.value };
    payload.dsName = form.value.apiType === "TABLE" || form.value.apiType === "SQL" ? toBackendDsName(payload.dsName) : undefined;
    const res = await dyApi().saveDraft(payload);
    if (!currentId.value) {
      currentId.value = res.data || undefined;
      if (currentId.value) {
        // 新建成功后关闭"新增"页签，再跳编辑路由，避免页签语义与页头冲突
        await useTabsStore().removeTabs(route.fullPath, false);
        await router.replace(`/system/dyapi/edit/${currentId.value}`);
      }
    }
    await loadDetail();
    ElMessage.success("已保存，请在列表页发布后生效");
    mittBus.emit("dyApiChange");
  } catch (e) {
    console.error(e);
  } finally {
    saving.value = false;
  }
};

// ==================== AI 生成 ====================
const aiPanelRef = ref<InstanceType<typeof AiDevPanel>>();
const aiPanelVisible = ref(false);
/** AI 工作副本：每次改动刷新，用户点「应用」时才回填表单 */
const aiSnapshot = ref<DyApiSnapshot | null>(null);

/** AI 场景参数：读取当前表单配置深拷贝（数据源转后端口径），接收工作副本，校验条目可定位到页签 */
const aiSceneParams = computed(() => ({
  getConfig: () => {
    const config = deepClone(form.value);
    config.dsName = form.value.apiType === "SCRIPT" ? undefined : toBackendDsName(form.value.dsName);
    return config;
  },
  onSnapshot: (snapshot: DyApiSnapshot) => {
    aiSnapshot.value = snapshot;
  },
  onLocate: async (target: string) => {
    // 数据处理流类问题：切到流程设计页签；带节点 ID 时在画布上选中该节点
    if (target === "flow" || target.startsWith("flow/node:")) {
      await loadFlowNodeTypes();
      tabName.value = "flow";
      if (target.startsWith("flow/node:")) {
        const nodeId = target.slice("flow/node:".length);
        await nextTick();
        flowPanelRef.value?.selectNode?.(nodeId);
      }
      return;
    }
    tabName.value = target === "script" ? "script" : target === "params" ? "params" : "parameter";
  }
}));

/** 应用 AI 改动：只回填表单，不保存、不发布；用户检查后自行保存草稿 */
async function applyAiChanges(done?: (ok: boolean) => void) {
  const snapshot = aiSnapshot.value;
  if (!snapshot) {
    done?.(false);
    return;
  }
  try {
    const next = snapshot.config;
    form.value.name = next.name ?? form.value.name;
    form.value.path = next.path ?? form.value.path;
    form.value.methods = next.methods ?? [];
    form.value.perms = next.perms ?? [];
    form.value.remark = next.remark;
    form.value.apiType = next.apiType || "SCRIPT";
    form.value.tableName = next.tableName;
    form.value.crudType = next.crudType;
    form.value.tenantColumn = next.tenantColumn;
    form.value.timeout = next.timeout;
    form.value.anonymous = next.anonymous ?? false;
    form.value.asyncEnabled = next.asyncEnabled ?? false;
    form.value.script = next.script ?? "";
    form.value.responseFields = next.responseFields ?? [];
    form.value.params = next.params ?? form.value.params ?? [];
    // 数据源：工作副本为后端口径（空串=默认数据源），表单用哨兵值承载选中态；仅表绑定/手写SQL 使用数据源
    const useDs = form.value.apiType === "TABLE" || form.value.apiType === "SQL";
    form.value.dsName = useDs ? fromBackendDsName(next.dsName) : undefined;
    // 数据处理流：先加载节点元数据并回填流程定义，再切页签，保证画布按完整定义初始化
    if (form.value.apiType === "DATA_FLOW") {
      await loadFlowNodeTypes();
      form.value.flow = next.flow;
    }
    tabName.value = form.value.apiType === "TABLE" ? "parameter" : form.value.apiType === "DATA_FLOW" ? "flow" : "script";
    // 响应字段基线重置：避免保存时再次误弹「重新推算」
    syncFieldsBase();
    if (form.value.apiType === "TABLE") {
      await loadTables();
      await loadColumns();
      normalizeCheckedFields();
      ensureViewCrudType();
    }
    ElMessage.success("已应用到表单，请检查后保存草稿");
    done?.(true);
  } catch (e) {
    console.error(e);
    done?.(false);
  }
}

const go2List = () => {
  router.push("/system/dyapi");
};

// ==================== 版本管理 ====================
const fetchVersions = (pageNum: number, pageSize: number) =>
  dyApi().getVersions({ id: currentId.value!, pageNum, pageSize });

const restoreVersion = (version: number) =>
  dyApi()
    .restoreVersion(currentId.value!, version)
    .then(res => loadDetail().then(() => res));

const deleteVersion = (version: number) =>
  dyApi()
    .deleteVersion(currentId.value!, version)
    .then(res => loadDetail().then(() => res));
const onAlertClose = () => {
  window.localStorage.setItem(DYAPI_ALERT_CLOSED_KEY, "true");
};
onMounted(async () => {
  loading.value = true;
  try {
    if (currentId.value) {
      await loadDetail();
    }
    await loadDataSources();
    if (form.value.apiType === "TABLE") {
      await loadTables();
      await loadColumns();
      normalizeCheckedFields();
    }
    if (form.value.apiType === "DATA_FLOW") {
      await loadFlowNodeTypes();
    }
    roleData.value = (await roleApi().getSimpleRoleList()).data;
  } catch (e) {
    form.value = deepClone(defaultValue);
    /* empty */
  } finally {
    loading.value = false;
  }
});
</script>
<style lang="scss" scoped>
// .table-box 已由全局样式设置为 flex 列容器 (height: 100%, flex: 1, overflow: hidden)
.table-box {
  // el-form 填满剩余空间，提交按钮在底部
  :deep(.el-form) {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  // el-tabs--border-card 自身已是 flex column，只需补充 flex: 1 使其填满 el-form
  :deep(.el-tabs) {
    flex: 1;
    min-height: 0;
  }

  // 关键修复：.el-tabs__content 必须也是 flex 列容器，
  // 否则其子元素 .el-tab-pane 的 flex: 1 不会生效（这就是编辑器只几个像素的原因）
  :deep(.el-tabs__content) {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  // 流程设计页签是全高工作区：清掉布局层给 border-card 内容区注入的 5px 内边距，
  // 让画布铺满；试运行按钮上下留白由工具栏（52px 高、按钮垂直居中）自管，避免上 15px/下 10px 不对称
  :deep(.dy-tabs--flush > .el-tabs__content) {
    padding: 0;
  }

  // 所有 tab-pane 拉伸填满内容区（参数页内容超高时需页内滚动而非被裁剪）
  :deep(.el-tab-pane) {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  // 参数页滚动容器填满 pane 剩余高度后内部产生滚动（子选择器避免命中调试面板内部的滚动条）
  :deep(.el-tab-pane > .el-scrollbar) {
    flex: 1;
    min-height: 0;
  }

  // MonacoEditor 填满所在 tab-pane 的剩余空间（alert 占自然高度，编辑器占其余）
  :deep(.script-editor) {
    flex: 1;
    min-height: 0;
    // 覆盖 MonacoEditor 组件内部 v-bind 生成的固定高度 (400px)
    height: 100% !important;
  }

  :deep(.debug-panel) {
    flex: 1;
    min-height: 0;
  }

  // 流程设计面板填满页签剩余空间
  :deep(.df-panel) {
    flex: 1;
    min-height: 0;
  }

  .type-bar {
    display: flex;
    align-items: center;
    // 视觉对称：页面内容区(.el-main)已有 5px 上内边距，故上方只补 5px、下方补 10px，两侧共 10px
    padding: 5px 10px 10px;

    .type-label {
      margin-right: 12px;
      font-size: 14px;
      color: var(--el-text-color-regular);
    }
  }

  .resp-fields {
    width: 100%;

    .resp-fields-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;

      .tip {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .list-param-tip {
    width: 100%;
    padding: 8px 12px;
    border-radius: 4px;
    background: var(--el-fill-color-light);
    font-size: 12px;
    line-height: 20px;
    color: var(--el-text-color-secondary);

    div + div {
      margin-top: 2px;
    }

    code {
      padding: 1px 4px;
      border-radius: 3px;
      background: var(--el-fill-color-blank);
      color: var(--el-color-primary);
    }
  }

}

// el-select 下拉面板 teleport 到 body：选项节点自身带 data-v 属性，但渲染位置不在
// .table-box 内，嵌套写法编译出的祖先选择器无法匹配，会导致下拉内样式（间距/截断）静默失效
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
.version-alerts {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 430px 6px 8px;
  flex-shrink: 0;
}
// AI 入口：tooltip 需要包一层可悬停容器，禁用态按钮自身不触发鼠标事件
.ai-entry-wrap {
  display: inline-flex;
  margin-right: 12px;
  vertical-align: middle;

  .ai-entry-text {
    margin-left: 4px;
  }
}
</style>
<style lang="scss">
.ai-entry-tooltip {
  max-width: 280px;
  white-space: normal;
  line-height: 1.6;
}
</style>
