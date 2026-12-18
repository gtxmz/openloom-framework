<template>
  <div class="design-script">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="scriptRequestApi"
      :show-search="false"
      :tool-button="['refresh']"
      @row-dblclick="onScriptDblClick"
    >
      <template #tableHeader>
        <el-button v-if="!viewOnly" type="primary" circle plain @click="openCreateDialog">
          <Icon icon="ep:plus" width="20" />
        </el-button>
      </template>
    </ProTable>

    <!-- 脚本编辑对话框（左：上下文说明面板 / 右：MonacoEditor / JAVA） -->
    <el-dialog
      v-model="editorVisible"
      :title="`编辑脚本：${currentScript?.name ?? ''}`"
      append-to-body
      width="70%"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
      class="script-editor-dialog"
    >
      <div v-if="currentScript" class="dialog-body">
        <!-- 左侧说明面板 -->
        <div class="left-panel">
          <div class="hint-section">
            <div class="section-title">脚本引擎</div>
            <div class="text-block">
              <div>执行引擎 liquor-eval：Java 语法代码片段，支持多语句（分号结尾）。</div>
              <div>语法错误在保存脚本时即被预编译拦截；同一业务同一事件可配置多个脚本，按创建顺序逐个执行。</div>
            </div>

            <div class="section-title">触发时机</div>
            <ScriptTriggerMatrix />

            <div class="section-title">注入上下文 <span class="section-hint">（点击插入）</span></div>
            <div class="hint-list">
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('businessId')">businessId</code>
                <span class="hint-type">Long</span>
                <span class="hint-desc">业务ID</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('modelId')">modelId</code>
                <span class="hint-type">Long</span>
                <span class="hint-desc">数据模型ID</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('dataId')">dataId</code>
                <span class="hint-type">Long</span>
                <span class="hint-desc">业务数据行ID（发起场景提交时已生成）</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('instanceId')">instanceId</code>
                <span class="hint-type">Long</span>
                <span class="hint-desc">流程实例ID；发起场景 beforeSubmit 时为 null</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('nodeId')">nodeId</code>
                <span class="hint-type">String</span>
                <span class="hint-desc">当前流程节点ID；仅流程场景有值</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('data')">data</code>
                <span class="hint-type">Map</span>
                <span class="hint-desc">业务行数据：beforeSubmit/taskNode 可写，修改随本次落库/回存生效；afterSave 为只读快照</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('db')">db</code>
                <span class="hint-type">EasyEntityQuery</span>
                <span class="hint-desc">数据库句柄，支持 easy-query 全部读写 API</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('log')">log</code>
                <span class="hint-type">Logger</span>
                <span class="hint-desc">日志记录器（写入服务端日志文件）</span>
              </div>
              <div class="hint-item">
                <code class="hint-code" @click="insertAtCursor('flowScriptAssistant')">flowScriptAssistant</code>
                <span class="hint-type">Assistant</span>
                <span class="hint-desc">人员查询与站内消息助手（方法见下）</span>
              </div>
              <div class="hint-item hint-warning">
                <span>⚠️ db 是完整句柄：可直写任意表、绕过白名单/审计/乐观锁；直写随调用方事务提交，脚本异常时（ignoreException 关闭）一并回滚，开启则照常提交无法回滚</span>
              </div>
            </div>

            <div class="section-title">flowScriptAssistant 方法 <span class="section-hint">（点击插入）</span></div>
            <div class="hint-list hint-list-vertical">
              <div class="hint-item">
                <span class="hint-desc">获取用户姓名（不存在返回 null）</span>
                <code class="hint-code" @click="insertAtCursor('flowScriptAssistant.getUserName()')"
                  >flowScriptAssistant.getUserName(<span class="code-params">userId:</span><span class="code-type">Long</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">批量获取用户简要信息（ID/账号/姓名）</span>
                <code class="hint-code" @click="insertAtCursor('flowScriptAssistant.getUsers()')"
                  >flowScriptAssistant.getUsers(<span class="code-params">userIds:</span><span class="code-type">List&lt;Long&gt;</span>)</code
                >
              </div>
              <div class="hint-item">
                <span class="hint-desc">发送站内消息（每批 99 人自动分批；routePath 为点击跳转的前端路由，可传 null）</span>
                <code class="hint-code" @click="insertAtCursor('flowScriptAssistant.sendSiteMessage()')"
                  >flowScriptAssistant.sendSiteMessage(<span class="code-params">userIds:</span><span class="code-type">List&lt;Long&gt;</span>,
                  <span class="code-params">title:</span><span class="code-type">String</span>,
                  <span class="code-params">content:</span><span class="code-type">String</span>,
                  <span class="code-params">routePath:</span><span class="code-type">String</span>)</code
                >
              </div>
            </div>

            <div class="section-title">事件语义与异常处理</div>
            <div class="text-block">
              <div>脚本与主流程在同一事务内执行。</div>
              <div>
                「忽略异常」开启：脚本异常仅记 error 日志，继续执行后续脚本，主流程不受影响；脚本内已执行的 db
                直写随事务正常提交。
              </div>
              <div>
                「忽略异常」关闭：脚本异常中断（后续脚本不再执行）并抛出，主流程整体回滚，脚本内已执行的 db
                直写一并回滚（beforeSubmit 阻断提交；taskNode 中断流程推进，流程停在当前人工节点并报错给办理人）。
              </div>
              <div>afterSave 为旁路事件，忽略异常固定开启；其中 data 为只读快照，对它的修改不落库，下游写库请用 db。</div>
            </div>

            <div class="section-title">示例：beforeSubmit 校验并补全</div>
            <div class="code-example" v-html="highlightedBeforeSubmitExample" />

            <div class="section-title" style="margin-top: 12px">示例：afterSave 发送通知</div>
            <div class="code-example" v-html="highlightedAfterSaveExample" />
          </div>
        </div>

        <!-- 右侧：脚本信息表单 + 编辑器 -->
        <div class="right-panel">
          <div class="editor-meta">
            <div class="meta-row">
              <div class="meta-item">
                <span class="meta-label">脚本名称</span>
                <el-input v-model="currentScript.name" maxlength="50" placeholder="请输入脚本名称" class="meta-name" />
              </div>
              <div class="meta-item">
                <span class="meta-label icon-container">
                  触发事件
                  <IconHelp>
                    <div v-for="item in eventOptions" :key="item.value" class="tip-line">
                      <b>{{ item.label }}</b
                      >（{{ item.value }}）：{{ item.tip }}
                    </div>
                    <div class="tip-line">选择原则：事情没做成单据就不该往下走选“提交前”，流程推进到任务节点时要做事选“任务节点”，只是顺便做一件事选“保存后”</div>
                    <div class="tip-line">
                      触发事件取值由后端固定提供，仅支持以上三种；需扩展其他时机（如 beforeSave、afterSubmit）时要先由后端实现同名钩子
                    </div>
                  </IconHelp>
                </span>
                <el-select v-model="currentScript.event" placeholder="请选择触发事件" class="meta-event">
                  <el-option v-for="item in eventOptions" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </div>
              <div class="meta-item">
                <span class="meta-label icon-container">
                  忽略异常
                  <IconHelp>
                    <div class="tip-line">开启：脚本异常仅记录日志，主流程不受影响</div>
                    <div class="tip-line">关闭：脚本异常中断主流程并整体回滚（提交前阻断提交、任务节点流程停在当前人工节点），校验类脚本建议关闭</div>
                    <div class="tip-line">保存后事件不阻断主流程，忽略异常固定为开启、不可修改</div>
                  </IconHelp>
                </span>
                <el-switch v-model="currentScript.ignoreException" :disabled="currentScript.event === 'afterSave'" />
              </div>
            </div>
            <div class="meta-row">
              <div class="meta-item meta-item-grow">
                <span class="meta-label">描述</span>
                <el-input v-model="currentScript.description" type="textarea" :rows="2" maxlength="500" placeholder="请输入描述" />
              </div>
              <div class="meta-item">
                <span class="meta-label icon-container">
                  执行超时
                  <IconHelp>脚本执行超时时间（秒），超过即中断（异常处理同脚本异常）；留空按场景默认（10 秒）</IconHelp>
                </span>
                <el-input-number v-model="currentScript.timeout" :min="1" :max="86400" :step="1" placeholder="默认" class="meta-timeout" />
              </div>
            </div>
          </div>
          <div class="editor-wrapper">
            <MonacoEditor
              ref="monacoRef"
              v-model="scriptContent"
              language="java"
              height="100%"
              :minimap="false"
              :editor-options="scriptEditorOptions"
              :completion-provider="scriptContextProvider"
              analysis-scene="BIZ"
            />
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="editorVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="saveScript">确定</el-button>
      </template>
    </el-dialog>

    <!-- 新增脚本对话框 -->
    <el-dialog
      v-model="createVisible"
      title="新增脚本"
      append-to-body
      width="560px"
      destroy-on-close
      draggable
      :close-on-click-modal="false"
    >
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="100px">
        <el-form-item label="脚本名称" prop="name">
          <el-input v-model="createForm.name" placeholder="请输入脚本名称" />
        </el-form-item>
        <el-form-item prop="event">
          <template #label>
            <span class="icon-container">
              触发事件
              <IconHelp>
                <div v-for="item in eventOptions" :key="item.value" class="tip-line">
                  <b>{{ item.label }}</b
                  >（{{ item.value }}）：{{ item.tip }}
                </div>
                <div class="tip-line">选择原则：事情没做成单据就不该往下走选“提交前”，流程推进到任务节点时要做事选“任务节点”，只是顺便做一件事选“保存后”</div>
                <div class="tip-line">
                  触发事件取值由后端固定提供，仅支持以上三种；需扩展其他时机（如 beforeSave、afterSubmit）时要先由后端实现同名钩子
                </div>
              </IconHelp>
            </span>
          </template>
          <el-select v-model="createForm.event" placeholder="请选择触发事件" style="width: 100%">
            <el-option v-for="item in eventOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item prop="ignoreException">
          <template #label>
            <span class="icon-container">
              忽略异常
              <IconHelp>
                <div class="tip-line">开启：脚本异常仅记录日志，主流程不受影响</div>
                <div class="tip-line">关闭：脚本异常中断主流程并整体回滚（提交前阻断提交、任务节点流程停在当前人工节点），校验类脚本建议关闭</div>
                <div class="tip-line">保存后事件不阻断主流程，忽略异常固定为开启、不可修改</div>
              </IconHelp>
            </span>
          </template>
          <el-switch v-model="createForm.ignoreException" :disabled="createForm.event === 'afterSave'" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="createForm.description" type="textarea" :rows="2" placeholder="请输入描述" />
        </el-form-item>
        <el-form-item label="是否启用" prop="enable">
          <el-switch v-model="createForm.enable" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button :loading="creating" type="primary" @click="saveNewScript">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from "element-plus";
import * as monaco from "@/components/MonacoEditor/monaco";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { createContextCompletionProvider } from "@/components/MonacoEditor/contextCompletion";
import ScriptTriggerMatrix from "@/components/ScriptTriggerMatrix/index.vue";
import { highlightCode } from "@/utils/codeHighlight";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { deepClone } from "@/utils/dataUtil";
import { Icon } from "@iconify/vue/offline";
import IconHelp from "@/components/IconHelp/index.vue";

defineOptions({ name: "BizDesignScript" });

const props = defineProps<{ businessId: string; moduleSystem?: boolean }>();

// 系统模块内脚本只读：新增/编辑/删除入口隐藏
const viewOnly = computed(() => props.moduleSystem === true);

const proTableRef = ref<ProTableInstance>();
const editorVisible = ref(false);
const saving = ref(false);
const currentScript = ref<BizScript>();
const scriptContent = ref("");
const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);

// 空内容时 vs 主题给当前行加的浅灰边框盒会紧贴上方分隔线、形似残破输入框，故本弹窗仅保留行号高亮，并给编辑区上下留白
const scriptEditorOptions: monaco.editor.IStandaloneEditorConstructionOptions = {
  padding: { top: 8, bottom: 8 },
  renderLineHighlight: "gutter"
};

/**
 * 业务脚本上下文补全
 * <p>覆盖左栏「注入上下文」与「flowScriptAssistant 方法」两段说明：
 * 输入变量名或输入 `flowScriptAssistant.` 即出候选，选中后按片段补全参数占位；
 * Java 关键字与基础片段仍由 MonacoEditor 内置 provider 提供，两者结果自动合并。</p>
 */
const scriptContextProvider = createContextCompletionProvider(
  [
    { insertText: "businessId", detail: "Long", documentation: "业务ID" },
    { insertText: "modelId", detail: "Long", documentation: "数据模型ID" },
    { insertText: "dataId", detail: "Long", documentation: "业务数据行ID（发起场景提交时已生成）" },
    { insertText: "instanceId", detail: "Long", documentation: "流程实例ID；发起场景 beforeSubmit 时为 null" },
    { insertText: "nodeId", detail: "String", documentation: "当前流程节点ID；仅流程场景有值" },
    {
      insertText: "data",
      detail: "Map",
      documentation:
        "业务行数据：beforeSubmit / taskNode 可写，修改随本次落库或回存生效；afterSave 为只读快照。键必须在模型字段白名单内，否则随提交被丢弃"
    },
    { insertText: "db", detail: "EasyEntityQuery", documentation: "数据库句柄，支持 easy-query 全部读写 API" },
    { insertText: "log", detail: "Logger", documentation: "日志记录器（写入服务端日志文件）" },
    {
      insertText: "flowScriptAssistant",
      detail: "Assistant",
      documentation: "人员查询与站内消息助手（方法见下）"
    },
    {
      insertText: "log.info(${1:message})",
      label: "log.info",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 info 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    },
    {
      insertText: "log.warn(${1:message})",
      label: "log.warn",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 warn 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    },
    {
      insertText: "log.error(${1:message})",
      label: "log.error",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation: "记录 error 级日志\n@param message 日志内容（支持 {} 占位与参数）"
    },
    {
      insertText: "flowScriptAssistant.getUserName(${1:userId})",
      label: "flowScriptAssistant.getUserName",
      kind: "method",
      snippet: true,
      detail: "String",
      documentation: "获取用户姓名（不存在返回 null）\n@param userId 用户ID（Long）"
    },
    {
      insertText: "flowScriptAssistant.getUsers(${1:userIds})",
      label: "flowScriptAssistant.getUsers",
      kind: "method",
      snippet: true,
      detail: "List<Map>",
      documentation: "批量获取用户简要信息（ID / 账号 / 姓名）\n@param userIds 用户ID集合（List<Long>）"
    },
    {
      insertText: "flowScriptAssistant.sendSiteMessage(${1:userIds}, ${2:title}, ${3:content}, ${4:routePath})",
      label: "flowScriptAssistant.sendSiteMessage",
      kind: "method",
      snippet: true,
      detail: "void",
      documentation:
        "发送站内消息（每批 99 人自动分批）\n@param userIds 接收人ID集合（List<Long>）\n@param title 消息标题（String）\n@param content 消息正文（String）\n@param routePath 点击跳转的前端路由，可传 null（String）"
    }
  ],
  [".", "$"]
);

// 示例代码（Java 语法的 liquor 脚本）
const beforeSubmitExample = `// 提交前：校验必填并补全字段（对 data 的修改随本次提交落库）
if (data.get("amount") == null) {
    throw new RuntimeException("金额不能为空");
}
// 补全字段：键必须在模型字段白名单内，否则随提交被丢弃
data.put("status", "待审批");
log.info("提交前脚本已执行, dataId={}", dataId);`;

const afterSaveExample = `// 保存后：发送站内通知（旁路操作，脚本需保证幂等；对 data 的修改不落库）
flowScriptAssistant.sendSiteMessage(
    java.util.List.of((Long) data.get("createBy")),
    "单据已保存",
    "单据 " + data.get("billNo") + " 已保存成功",
    null);
// 下游写库用 db 句柄（随调用方事务提交），例如：
// var row = db.queryable(...)...`;

const highlightedBeforeSubmitExample = computed(() => highlightCode(beforeSubmitExample, "java"));
const highlightedAfterSaveExample = computed(() => highlightCode(afterSaveExample, "java"));

// 脚本表格列配置
const columns = reactive<ColumnProps<BizScript>[]>([
  { prop: "name", label: "脚本名称", minWidth: 150 },
  {
    prop: "event",
    label: "触发事件",
    minWidth: 130,
    render: scope => <el-tag type="info">{eventLabelMap[scope.row.event] ?? scope.row.event}</el-tag>
  },
  { prop: "description", label: "描述", minWidth: 200, showOverflowTooltip: true },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    render: scope => <el-tag type={scope.row.enable ? "success" : "danger"}>{scope.row.enable ? "启用" : "禁用"}</el-tag>
  },
  {
    prop: "operation",
    label: "操作",
    width: 80,
    fixed: "right",
    render: scope => {
      if (viewOnly.value) {
        return <span>-</span>;
      }
      return (
        <>
          <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => onScriptDblClick(scope.row)} />
          <el-button class="minBtn" icon="Delete" link type="danger" onClick={() => deleteScript(scope.row)} />
        </>
      );
    }
  }
]);

// 请求当前业务的脚本列表
const scriptRequestApi = () => bizDesignApi().getScriptList(props.businessId);

// ===================== 新增脚本 =====================

const createVisible = ref(false);
const creating = ref(false);
const createFormRef = ref<FormInstance>();

// 触发事件（固定枚举，取值需与后端实现的钩子一一对应）
const eventOptions = [
  {
    label: "提交前",
    value: "beforeSubmit",
    tip: "单据提交流入审批流程前执行，用于业务校验与数据补全；与主流程同一事务，可中断提交并回滚"
  },
  {
    label: "任务节点",
    value: "taskNode",
    tip: "流程中的任务节点被执行时调用（执行节点上勾选的本事件脚本），data 可写随回存生效；异常未忽略时中断流程推进并整体回滚，流程停在当前人工节点"
  },
  {
    label: "保存后",
    value: "afterSave",
    tip: "数据落库成功后执行，用于通知、同步下游、写日志等旁路操作；不应阻断保存，脚本需保证幂等，忽略异常固定为开启"
  }
];

// 触发事件值 → 中文标签映射
const eventLabelMap: Record<string, string> = Object.fromEntries(eventOptions.map(item => [item.value, item.label]));

const initCreateForm = (): BizScript => ({
  id: "",
  businessId: props.businessId,
  name: "",
  event: "",
  content: "",
  description: "",
  enable: true,
  ignoreException: false
});

const createForm = reactive<BizScript>(initCreateForm());

// 保存后为旁路事件：忽略异常固定开启（与后端保存时强制一致），切到该事件时自动置 true 并禁用开关
watch(
    () => createForm.event,
    event => {
      if (event === "afterSave") createForm.ignoreException = true;
    }
);
watch(
    () => currentScript.value?.event,
    event => {
      if (event === "afterSave" && currentScript.value) currentScript.value.ignoreException = true;
    }
);

const createRules = reactive<FormRules>({
  name: [{ required: true, message: "请输入脚本名称", trigger: "blur" }],
  event: [{ required: true, message: "请选择触发事件", trigger: "change" }]
});

// 打开新增脚本对话框
const openCreateDialog = () => {
  Object.assign(createForm, initCreateForm());
  createVisible.value = true;
};

// 保存新脚本（脚本内容可后续双击行编辑）
const saveNewScript = () => {
  createFormRef.value?.validate(valid => {
    if (!valid) return;
    creating.value = true;
    bizDesignApi()
      .addOrUpdateScript(deepClone(createForm))
      .then(() => {
        ElMessage.success("新增成功！");
        createVisible.value = false;
        proTableRef.value?.getTableList();
      })
      .finally(() => (creating.value = false));
  });
};

// 删除脚本
const deleteScript = (row: BizScript) => {
  ElMessageBox.confirm(`确定删除脚本【${row.name}】？`, "警告", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    bizDesignApi()
      .deleteScript(row.id)
      .then(() => {
        ElMessage.success("删除成功！");
        proTableRef.value?.getTableList();
      });
  });
};

// 双击脚本行，打开编辑器
const onScriptDblClick = (row: BizScript) => {
  if (viewOnly.value) return;
  currentScript.value = deepClone(row);
  scriptContent.value = row.content ?? "";
  editorVisible.value = true;
};

// 保存脚本
const saveScript = () => {
  if (!currentScript.value || saving.value) return;
  if (!currentScript.value.name?.trim()) {
    ElMessage.warning("请输入脚本名称");
    return;
  }
  saving.value = true;
  currentScript.value.content = scriptContent.value;
  bizDesignApi()
    .addOrUpdateScript(currentScript.value)
    .then(() => {
      ElMessage.success("保存成功！");
      editorVisible.value = false;
      proTableRef.value?.getTableList();
    })
    .finally(() => (saving.value = false));
};

/** 在编辑器当前光标位置插入文本，如果文本包含括号对，则将光标移到左括号右侧 */
function insertAtCursor(text: string) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const position = editor.getPosition();
  if (position === null) {
    return;
  }
  editor.executeEdits("insert-hint", [
    {
      range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
      text,
      forceMoveMarkers: true
    }
  ]);
  // 如果文本包含括号对，将光标移到左括号右侧
  const parenIndex = text.indexOf("(");
  if (parenIndex !== -1 && text.includes(")")) {
    const newColumn = position.column + parenIndex + 1;
    editor.setPosition(new monaco.Position(position.lineNumber, newColumn));
  }
  editor.focus();
}
</script>

<style lang="scss" scoped>
.design-script {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.tip-line {
  max-width: 420px;
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 1.5;

  &:last-child {
    margin-bottom: 0;
  }
}

.dialog-body {
  display: flex;
  height: 100%;
  gap: 0;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}

.left-panel {
  width: 380px;
  flex-shrink: 0;
  border-right: 1px solid #dcdfe6;
  display: flex;
  flex-direction: column;
  background: #fafafa;
}

.hint-section {
  flex: 1;
  overflow-y: auto;
  padding: 14px;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    margin-bottom: 8px;
    margin-top: 12px;

    &:first-child {
      margin-top: 0;
    }

    .section-hint {
      font-size: 11px;
      font-weight: 400;
      color: #909399;
    }
  }

  .text-block {
    font-size: 13px;
    line-height: 1.7;
    color: #606266;
    margin-bottom: 4px;
  }

  .hint-list {
    margin-bottom: 4px;
  }

  .hint-item {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin-bottom: 4px;
    font-size: 14px;
    line-height: 1.6;
  }

  .hint-list-vertical .hint-item {
    flex-direction: column;
    gap: 2px;
    margin-bottom: 8px;
  }

  .hint-code {
    flex-shrink: 0;
    font-family: monospace;
    font-size: 14px;
    color: #409eff;
    background: #ecf5ff;
    padding: 0 4px;
    border-radius: 2px;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.15s;

    &:hover {
      background: #d9ecff;
    }
  }

  .hint-type {
    flex-shrink: 0;
    font-family: monospace;
    font-size: 12px;
    color: #909399;
    font-style: italic;
  }

  .hint-warning {
    color: #e6a23c;
    font-size: 12px;
    padding: 4px 0;
    font-style: italic;
  }

  .hint-desc {
    color: #606266;
    font-size: 14px;
  }

  .code-example {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 13px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-all;
    padding: 10px 12px;
    margin: 0;
    border-radius: 4px;
    border: 1px solid #c9c9c9;
    background: #ffffff;
    color: #080808;

    :deep(.hl-keyword) {
      color: #0033b3;
      font-weight: 600;
    }
    :deep(.hl-string) {
      color: #067d17;
    }
    :deep(.hl-comment) {
      color: #8c8c8c;
      font-style: italic;
    }
    :deep(.hl-number) {
      color: #1750eb;
    }
    :deep(.hl-literal) {
      color: #0033b3;
    }
    :deep(.hl-function) {
      color: #00627a;
    }
    :deep(.hl-property) {
      color: #871094;
    }
    :deep(.hl-dot) {
      color: #080808;
    }
  }
}

.right-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;

  .editor-meta {
    flex-shrink: 0;
    padding: 12px 14px 2px;
    border-bottom: 1px solid #dcdfe6;

    .meta-row {
      display: flex;
      gap: 24px;
      margin-bottom: 10px;
    }

    .meta-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .meta-item-grow {
      flex: 1;
      min-width: 0;

      .el-textarea {
        flex: 1;
      }
    }

    .meta-label {
      flex-shrink: 0;
      font-size: 13px;
      color: #606266;
      white-space: nowrap;
    }

    .meta-name {
      width: 220px;
    }

    .meta-event {
      width: 170px;
    }

    .meta-timeout {
      width: 130px;
    }
  }

  .editor-wrapper {
    flex: 1;
    min-height: 0;

    :deep(.editorContainer) {
      height: 100% !important;
    }
  }
}

.code-params {
  color: #909090;
}

.code-type {
  color: #ff8c00;
}
</style>

<!-- 对话框高度控制（需要穿透 scoped 修改 el-dialog 内部结构） -->
<style lang="scss">
.script-editor-dialog {
  --el-dialog-margin-top: 3vh;
  margin-bottom: 3vh;

  .el-dialog__body {
    height: calc(94vh - 124px);
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
