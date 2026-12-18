<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="dialogTitle"
    append-to-body
    class="query-script-editor-dialog"
    destroy-on-close
    draggable
    width="min(1180px, 96vw)"
  >
    <div class="editor-body">
      <el-form ref="formRef" :model="state.form" :rules="rules" class="meta-form" label-width="88px">
        <el-row :gutter="16">
          <el-col :md="7" :sm="12" :xs="24">
            <el-form-item label="脚本名称" prop="name">
              <el-input v-model="state.form.name" clearable maxlength="100" placeholder="请输入脚本名称" />
            </el-form-item>
          </el-col>
          <el-col :md="6" :sm="12" :xs="24">
            <el-form-item label="脚本类型" prop="scene">
              <el-select
                v-model="state.form.scene"
                :disabled="mode !== 'add'"
                placeholder="请选择脚本类型"
                style="width: 100%"
                @change="onSceneChange"
              >
                <el-option v-for="item in SCRIPT_SCENE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :md="5" :sm="12" :xs="24">
            <el-form-item prop="timeout">
              <template #label>
                <span class="icon-container">
                  超时(秒)
                  <el-tooltip
                    content="留空时按系统脚本超时配置执行：优先 open-loom.script.timeout.query，未配置再取 open-loom.script.timeout，都未配置则用系统内置默认值。"
                    effect="dark"
                    :enterable="false"
                    placement="top"
                    popper-class="query-script-tip"
                  >
                    <Icon class="cap-help-icon" icon="ep:question-filled" width="13" />
                  </el-tooltip>
                </span>
              </template>
              <el-input-number
                v-model="state.form.timeout"
                :max="86400"
                :min="1"
                controls-position="right"
                placeholder="留空则按默认值"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :md="6" :sm="12" :xs="24">
            <el-form-item label="说明" prop="description">
              <el-input v-model="state.form.description" maxlength="500" placeholder="一句话说明脚本用途（可选，便于他人理解）" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div v-if="sceneDoc" class="scene-tip">
        <div class="scene-tip-body">
          <div class="scene-tip-head" @click="sceneTipVisible = !sceneTipVisible">
            <Icon
              class="scene-tip-arrow"
              :icon="sceneTipVisible ? 'ep:caret-bottom' : 'ep:caret-right'"
              width="12"
            />
            <Icon class="scene-tip-icon" icon="ep:info-filled" width="15" />
            <span class="scene-tip-label">{{ currentSceneLabel }}</span>
            <span v-if="sceneTipVisible" class="scene-tip-usage">{{ sceneDoc.usage }}</span>
          </div>
          <template v-if="sceneTipVisible">
            <div class="scene-tip-row"><span class="scene-tip-key">入参</span>{{ sceneDoc.params }}</div>
            <div class="scene-tip-row"><span class="scene-tip-key">返回</span>{{ sceneDoc.returns }}</div>
            <div class="scene-tip-row"><span class="scene-tip-key">能力</span>{{ sceneDoc.capTip }}</div>
            <div class="scene-tip-row"><span class="scene-tip-key">限制</span>{{ sceneDoc.limits }}</div>
          </template>
        </div>
        <el-button class="scene-guide-btn" link type="primary" @click="openHelp">编写指南</el-button>
      </div>

      <div class="editor-main">
        <!-- 左侧：代码编辑区 -->
        <div class="code-pane">
          <div class="pane-title">
            <span>脚本内容</span>
            <span class="pane-hint">
              按方法体书写，必须用 return 交出查询结果；语法与能力声明在保存时由后端编译校验，超时留空按系统脚本超时配置
            </span>
          </div>
          <div class="code-wrapper">
            <MonacoEditor
              ref="monacoRef"
              v-model="state.form.content"
              height="100%"
              language="java"
              :editor-options="editorOptions"
              :minimap="false"
              :completion-provider="queryScriptContextProvider"
            />
          </div>
        </div>

        <!-- 右侧：声明区 -->
        <div class="decl-pane">
          <div class="pane-title">声明区</div>
          <el-form class="decl-form" label-position="top">
            <el-form-item label="声明返回列">
              <el-select
                v-model="state.form.declaredColumns"
                allow-create
                default-first-option
                filterable
                multiple
                placeholder="输入列名后回车"
                style="width: 100%"
              />
              <div class="form-tip">
                填写脚本实际返回的列名（模型字段键，如 name、status）。平台只保留声明列和 id，其余列会被丢弃并在试运行告警；留空则保留模型全部可见字段。选择器另允许 label / value 两个非模型列。
              </div>
            </el-form-item>
            <el-form-item label="能力勾选">
              <el-checkbox-group v-model="state.form.declaredCaps">
                <el-checkbox v-for="item in SCRIPT_CAP_OPTIONS" :key="item.value" :value="item.value">
                  {{ item.label }}（{{ item.value }}）
                  <el-tooltip :content="item.desc" effect="dark" :enterable="false" placement="top" popper-class="query-script-tip">
                    <Icon class="cap-help-icon" icon="ep:question-filled" width="13" @click.stop="() => undefined" />
                  </el-tooltip>
                </el-checkbox>
              </el-checkbox-group>
              <div class="form-tip">
                只勾选脚本愿意接收的外部输入。运行期按查询方案要求校验，未勾选却被要求提供对应输入会直接拒绝；保存时会探测代码中的
                filters / orders / keyword 标识符（含字符串键名），未勾选对应能力会拒绝保存。选择器类型的脚本必须勾选「关键字搜索」。
              </div>
            </el-form-item>
            <el-form-item label="可跨模型访问模型编码">
              <el-select
                v-model="state.form.resources"
                allow-create
                default-first-option
                filterable
                multiple
                :loading="modelsLoading"
                placeholder="请选择或输入模型编码"
                style="width: 100%"
              >
                <el-option v-for="item in modelCodeOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
              <div class="form-tip">
                选择除主模型外还要读取的模型编码（数据模型的 code，不是名称或 ID）；主模型无需填写，未声明的模型运行时会被拒绝访问；方案上也配置了可访问模型时取交集。
              </div>
            </el-form-item>
          </el-form>
        </div>
      </div>

      <!-- 试运行面板：模型与参数输入 + 结果 -->
      <div class="debug-pane">
        <div class="pane-title debug-title" @click="debugVisible = !debugVisible">
          <Icon class="debug-arrow" :icon="debugVisible ? 'ep:caret-bottom' : 'ep:caret-right'" width="12" />
          <span>试运行</span>
          <el-tag v-if="debugResult" size="small" type="success">最近一次 {{ debugResult.costMs }} ms</el-tag>
        </div>
        <div v-show="debugVisible" class="debug-body">
          <div class="debug-form">
            <div class="debug-field debug-model">
              <div class="debug-label">
                <span>数据模型</span>
                <el-tooltip
                  :content="DEBUG_FIELD_TIPS.modelId"
                  effect="dark"
                  :enterable="false"
                  placement="top"
                  popper-class="query-script-tip"
                >
                  <Icon class="cap-help-icon" icon="ep:question-filled" width="13" />
                </el-tooltip>
              </div>
              <el-select
                v-model="debugForm.modelId"
                :loading="modelsLoading"
                clearable
                filterable
                placeholder="请选择数据模型"
                style="width: 100%"
              >
                <el-option v-for="item in modelOptions" :key="item.value" :label="item.label" :value="item.value" />
              </el-select>
            </div>
            <div class="debug-field debug-num">
              <div class="debug-label">
                <span>页码</span>
                <el-tooltip
                  :content="DEBUG_FIELD_TIPS.pageNum"
                  effect="dark"
                  :enterable="false"
                  placement="top"
                  popper-class="query-script-tip"
                >
                  <Icon class="cap-help-icon" icon="ep:question-filled" width="13" />
                </el-tooltip>
              </div>
              <el-input-number v-model="debugForm.pageNum" :max="10000" :min="1" controls-position="right" />
            </div>
            <div class="debug-field debug-num">
              <div class="debug-label">
                <span>每页条数</span>
                <el-tooltip
                  :content="DEBUG_FIELD_TIPS.pageSize"
                  effect="dark"
                  :enterable="false"
                  placement="top"
                  popper-class="query-script-tip"
                >
                  <Icon class="cap-help-icon" icon="ep:question-filled" width="13" />
                </el-tooltip>
              </div>
              <el-input-number v-model="debugForm.pageSize" :max="500" :min="1" controls-position="right" />
            </div>
            <div class="debug-field debug-params">
              <div class="debug-label">
                <span>查询参数 JSON</span>
                <el-tooltip :content="paramsTip" effect="dark" :enterable="false" placement="top" popper-class="query-script-tip">
                  <Icon class="cap-help-icon" icon="ep:question-filled" width="13" />
                </el-tooltip>
              </div>
              <el-input v-model="debugForm.paramsText" clearable :placeholder="paramsPlaceholder" />
            </div>
            <div class="debug-field debug-run">
              <el-button :loading="debugging" plain type="primary" @click="runDebug">运行</el-button>
            </div>
          </div>
          <div class="form-tip">
            试运行直接执行当前编辑器内容（未保存也可），不校验方案能力、不套用方案参数默认值；返回行需带 id（选择器脚本在试运行里也按此校验），结果只展示前 20 行用于核对。
          </div>

          <template v-if="debugResult">
            <div class="debug-summary">
              <span>耗时：{{ debugResult.costMs }} ms</span>
              <span>返回行数：{{ debugResult.rows?.length ?? 0 }}</span>
              <span>total：{{ debugResult.total ?? "-" }}</span>
              <span>totalMode：{{ debugResult.totalMode || "-" }}</span>
              <span>脚本版本：{{ debugResult.scriptVersion ? `v${debugResult.scriptVersion}` : "未发布内容" }}</span>
            </div>
            <el-alert v-if="debugResult.warnings?.length" class="debug-warnings" :closable="false" show-icon type="warning">
              <template #title>列对照告警（{{ debugResult.warnings.length }}）</template>
              <div v-for="(msg, idx) in debugResult.warnings" :key="idx" class="warning-line">{{ msg }}</div>
            </el-alert>
            <pre v-if="formattedAggregate" class="debug-aggregate">{{ formattedAggregate }}</pre>
            <el-table
              v-if="debugColumns.length"
              border
              class="debug-table"
              max-height="220"
              size="small"
              :data="debugRows"
            >
              <el-table-column
                v-for="col in debugColumns"
                :key="col"
                :label="col"
                :min-width="120"
                :prop="col"
                show-overflow-tooltip
              >
                <template #default="{ row }">{{ row[col] }}</template>
              </el-table-column>
            </el-table>
            <div v-else class="debug-empty">试运行成功但未返回任何列（rows 为空）</div>
          </template>
        </div>
      </div>
    </div>

    <template #footer>
      <span class="dialog-footer">
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button icon="VideoPlay" @click="onDebugClick">试运行</el-button>
        <el-button :disabled="publishing" :loading="saving" @click="onSave(false)">保 存</el-button>
        <el-button :disabled="saving" :loading="publishing" type="primary" @click="onSave(true)">保存并发布</el-button>
      </span>
    </template>
  </el-dialog>

  <el-dialog
    v-model="helpVisible"
    append-to-body
    class="query-script-help-dialog"
    title="查询脚本编写指南"
    top="5vh"
    width="min(1040px, 96vw)"
  >
    <el-tabs v-model="helpTab" class="help-tabs">
      <el-tab-pane label="快速上手" name="start">
        <div class="help-section">
          <p class="help-p">
            脚本按 Java 方法体书写，用 <code>return</code> 交出查询结果；保存时由后端编译校验，试运行可随时验证未保存的内容。查询脚本只读，不能写库。
          </p>
          <p class="help-p">
            脚本本身不绑定数据模型：要生效需在查询方案里把取数方式选成「脚本」并选中它，主模型、分页方式、要求的能力与最大行数都由方案决定；脚本里的字段名、返回列要用试运行或运行时才能验证。
          </p>
          <div class="help-subtitle">上下文变量</div>
          <el-table class="help-table" :data="SCRIPT_CONTEXT_DOC" border size="small" stripe>
            <el-table-column label="变量" prop="name" width="96" />
            <el-table-column label="类型" prop="type" width="170" />
            <el-table-column label="说明" prop="desc" />
          </el-table>
          <p class="help-p help-p-after-table">
            需要按当前登录人过滤时，用 <code>com.open.loom.core.utils.AuthUtils.getLoginId()</code> 取当前登录人 ID（Long，无登录态时为
            null）。脚本能引用哪些类、禁用哪些包、超时怎么取，见「声明与限制」页签。
          </p>
          <div class="help-subtitle">常用写法</div>
          <div v-for="(example, index) in SCRIPT_HELP_EXAMPLES" :key="example.title" class="help-example">
            <div class="help-example-title">{{ example.title }}</div>
            <pre v-if="helpCodeHtml[index]" class="help-code" v-html="helpCodeHtml[index]"></pre>
            <pre v-else class="help-code">{{ example.code }}</pre>
          </div>
        </div>
      </el-tab-pane>
      <el-tab-pane label="read 取数 API" name="api">
        <div class="help-section">
          <p class="help-p">
            read 是唯一的取数入口，只读、没有写方法；只能读取主模型，以及「可跨模型访问模型编码」中声明的模型。
          </p>
          <el-table class="help-table" :data="READ_API_DOC" border size="small" stripe>
            <el-table-column label="方法（含入参类型）" min-width="400" prop="signature" />
            <el-table-column label="返回类型" prop="returns" width="200" />
            <el-table-column label="说明" min-width="320" prop="desc" />
          </el-table>
          <div class="help-subtitle">返回的列与能力边界</div>
          <ul class="help-list">
            <li v-for="(line, index) in READ_RESULT_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">筛选与排序</div>
          <ul class="help-list">
            <li v-for="(line, index) in SCRIPT_FILTER_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">spec 参数</div>
          <div class="help-note">
            只有 read.query / read.count 需要传 spec，类型为 <code>com.open.loom.core.query.BizReadQuerySpec</code>：用
            <code>new com.open.loom.core.query.BizReadQuerySpec()</code> 创建后按需调用
            <code>setFilters(List&lt;BizDataFilter&gt;)</code> / <code>setOrders(List&lt;BizDataOrder&gt;)</code> /
            <code>setOffset(int)</code> / <code>setLimit(int)</code>（limit 超过 10000 会被夹到 10000）。filters 元素为
            <code>com.open.loom.core.domain.bizData.BizDataFilter</code>（setField / setOp(枚举 BizDataFilterOp) / setValue /
            setValue2），orders 元素为 <code>com.open.loom.core.domain.bizData.BizDataOrder</code>（setField / setDir）；一般分页取数直接用
            read.page(modelCode, params) 更省事。
          </div>
        </div>
      </el-tab-pane>
      <el-tab-pane label="各类型契约" name="scene">
        <div class="help-section">
          <div v-for="option in SCRIPT_SCENE_OPTIONS" :key="option.value" class="help-scene">
            <div class="help-scene-title">{{ option.label }}（{{ option.value }}）</div>
            <div class="help-scene-line"><span>用途</span>{{ SCRIPT_SCENE_DOC[option.value].usage }}</div>
            <div class="help-scene-line"><span>入参</span>{{ SCRIPT_SCENE_DOC[option.value].params }}</div>
            <div class="help-scene-line"><span>返回</span>{{ SCRIPT_SCENE_DOC[option.value].returns }}</div>
            <div class="help-scene-line"><span>能力</span>{{ SCRIPT_SCENE_DOC[option.value].capTip }}</div>
            <div class="help-scene-line"><span>限制</span>{{ SCRIPT_SCENE_DOC[option.value].limits }}</div>
          </div>
        </div>
      </el-tab-pane>
      <el-tab-pane label="声明与限制" name="decl">
        <div class="help-section">
          <div class="help-subtitle">声明返回列</div>
          <p class="help-p">
            填写脚本实际返回的列名（模型字段键）。平台只保留声明列和 id，其余返回列会被丢弃并在试运行告警；留空则保留模型全部可见字段。内部字段
            deleted / comp_id / version / sort_no / create_ip / update_ip 恒不可见。
          </p>
          <div class="help-subtitle">能力勾选</div>
          <ul class="help-list">
            <li v-for="cap in SCRIPT_CAP_OPTIONS" :key="cap.value"><b>{{ cap.label }}（{{ cap.value }}）</b>：{{ cap.desc }}</li>
          </ul>
          <p class="help-p">保存时会探测代码中的 filters / orders / keyword 标识符（含字符串键名），未勾选对应能力会拒绝保存。</p>
          <div class="help-subtitle">可跨模型访问模型编码</div>
          <p class="help-p">
            填写除主模型外还要读取的模型编码（数据模型的 code，不是名称或 ID）；主模型无需填写，未声明的模型运行时会被拒绝访问。方案上也配置了可访问模型时，实际可读范围是两者的交集；外部只读模型不支持查询脚本访问。
          </p>
          <div class="help-subtitle">结果投影</div>
          <ul class="help-list">
            <li v-for="(line, index) in SCRIPT_RESULT_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">分页与总数</div>
          <ul class="help-list">
            <li v-for="(line, index) in SCRIPT_PAGING_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">钩子生效范围</div>
          <ul class="help-list">
            <li v-for="(line, index) in SCRIPT_HOOK_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">试运行、超时与沙箱</div>
          <ul class="help-list">
            <li v-for="(line, index) in SCRIPT_RUNTIME_DOC_LINES" :key="index">{{ line }}</li>
          </ul>
          <div class="help-subtitle">错误码</div>
          <ul class="help-list">
            <li v-for="item in SCRIPT_ERROR_DOC" :key="item.code"><b>{{ item.code }}</b>：{{ item.desc }}</li>
          </ul>
        </div>
      </el-tab-pane>
    </el-tabs>
    <template #footer>
      <el-button type="primary" @click="helpVisible = false">知道了</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import * as monaco from "@/components/MonacoEditor/monaco";
import { Icon } from "@iconify/vue/offline";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import { createContextCompletionProvider, type ContextCompletionItem } from "@/components/MonacoEditor/contextCompletion";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { bizQueryScriptApi } from "@/api/modules/system/bizQueryScript";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import {
  buildScriptTemplate,
  DEBUG_FIELD_TIPS,
  READ_API_DOC,
  READ_RESULT_DOC_LINES,
  SCRIPT_CAP_OPTIONS,
  SCRIPT_CONTEXT_DOC,
  SCRIPT_ERROR_DOC,
  SCRIPT_FILTER_DOC_LINES,
  SCRIPT_HELP_EXAMPLES,
  SCRIPT_HOOK_DOC_LINES,
  SCRIPT_PAGING_DOC_LINES,
  SCRIPT_RESULT_DOC_LINES,
  SCRIPT_RUNTIME_DOC_LINES,
  SCRIPT_SCENE_DOC,
  SCRIPT_SCENE_LABEL,
  SCRIPT_SCENE_OPTIONS
} from "./queryScriptConst";

defineOptions({ name: "BizQueryScriptEditor" });

const props = defineProps<{
  /** 设计页当前业务ID：新脚本绑定到该业务（只读带入，不在弹窗里改选） */
  businessId?: string;
  /** 设计器当前选中的数据模型ID，作为试运行的默认模型 */
  defaultModelId?: string;
}>();

const emits = defineEmits<{ (e: "onDataChange"): void }>();

const formRef = ref<FormInstance>();
const monacoRef = ref<InstanceType<typeof MonacoEditor>>();
const showDialog = ref(false);
const mode = ref<"add" | "update" | "debug">("add");
const saving = ref(false);
const publishing = ref(false);
// 空内容时主题给当前行的浅色高亮会形似输入框，这里只保留行号高亮
const editorOptions: monaco.editor.IStandaloneEditorConstructionOptions = {
  padding: { top: 8, bottom: 8 },
  renderLineHighlight: "gutter"
};

/** read 门面方法的片段参数占位（键与 READ_API_DOC 签名中的方法名一致） */
const READ_METHOD_ARGS: Record<string, string> = {
  page: "${1:modelCode}, ${2:params}",
  row: "${1:modelCode}, ${2:id}",
  rows: "${1:modelCode}, ${2:ids}",
  query: "${1:modelCode}, ${2:spec}",
  count: "${1:modelCode}, ${2:spec}"
};

/**
 * 查询脚本上下文补全
 * <p>变量说明取 SCRIPT_CONTEXT_DOC、方法说明取 READ_API_DOC，与左侧编写指南同源，避免两处文案漂移；
 * 输入 `read.` 即出五个取数方法，选中后按参数占位补全。</p>
 */
const queryScriptContextItems: ContextCompletionItem[] = [
  ...SCRIPT_CONTEXT_DOC.map(item => ({
    insertText: item.name,
    detail: item.type,
    documentation: item.desc
  })),
  ...READ_API_DOC.flatMap(item => {
    const start = "read.".length;
    const method = item.signature.slice(start, item.signature.indexOf("("));
    const args = READ_METHOD_ARGS[method];
    if (!args) return [];
    return [
      {
        insertText: `read.${method}(${args})`,
        label: `read.${method}`,
        kind: "method" as const,
        snippet: true,
        detail: item.returns,
        documentation: `${item.desc}\n\n@returns ${item.returns}`
      }
    ];
  })
];

const queryScriptContextProvider = createContextCompletionProvider(queryScriptContextItems);

const createEmptyForm = (): QueryScript => ({
  id: undefined,
  businessId: props.businessId ?? "",
  scene: "QUERY_PAGE",
  name: "",
  description: "",
  content: "",
  timeout: undefined,
  resources: [],
  declaredColumns: [],
  declaredCaps: [],
  currentVersion: 0,
  status: "DRAFT"
});

const [state, reset] = useResettableReactive<{ form: QueryScript }>({ form: createEmptyForm() });

const rules = reactive<FormRules<QueryScript>>({
  name: [{ required: true, message: "请输入脚本名称", trigger: "blur" }],
  scene: [{ required: true, message: "请选择脚本类型", trigger: "change" }]
});

const dialogTitle = computed(() => {
  if (mode.value === "add") return "新增查询脚本";
  if (mode.value === "debug") return "试运行查询脚本";
  return "编辑查询脚本";
});

// 当前脚本类型的契约提示与编写指南弹窗
const sceneDoc = computed(() => SCRIPT_SCENE_DOC[state.form.scene]);
const currentSceneLabel = computed(() => SCRIPT_SCENE_LABEL[state.form.scene] ?? state.form.scene);
/** 契约提示默认展开，可点击标题行收起 */
const sceneTipVisible = ref(true);
const helpVisible = ref(false);
const helpTab = ref("start");

/** 编写指南代码示例的 Java 高亮结果（按示例下标存放，未生成时回退纯文本） */
const helpCodeHtml = ref<string[]>([]);

/** 打开指南：首次打开时用 monaco 词法着色，避免为示例再引入高亮库 */
const openHelp = () => {
  helpVisible.value = true;
  if (helpCodeHtml.value.length) return;
  void Promise.all(
    SCRIPT_HELP_EXAMPLES.map(async example => {
      try {
        return await monaco.editor.colorize(example.code, "java", { tabSize: 2 });
      } catch {
        return "";
      }
    })
  ).then(htmls => {
    helpCodeHtml.value = htmls;
  });
};

// 新建时若用户未改动模板，切换类型同步换模板，避免残留其他场景的示例
const previousScene = ref<BizQueryScriptScene>("QUERY_PAGE");
const onSceneChange = (scene: BizQueryScriptScene) => {
  if (mode.value !== "add") return;
  if (!state.form.content?.trim() || state.form.content === buildScriptTemplate(previousScene.value)) {
    state.form.content = buildScriptTemplate(scene);
  }
  previousScene.value = scene;
};

// ==================== 试运行 ====================

const debugVisible = ref(false);
const debugging = ref(false);

/** 数据模型全量列表（已排除外部只读模型）：试运行按模型ID选，跨模型访问按模型编码选 */
const modelList = ref<BizDataModelListItem[]>([]);
const modelOptions = computed(() =>
  modelList.value.map(model => ({ value: model.id, label: `${model.name}（${model.code}）` }))
);
const modelCodeOptions = computed(() =>
  modelList.value.map(model => ({ value: model.code, label: `${model.name}（${model.code}）` }))
);
const modelsLoading = ref(false);

const loadModelOptions = async () => {
  if (modelList.value.length) return;
  modelsLoading.value = true;
  try {
    const { data } = await bizDesignApi().getAllDataModelList();
    modelList.value = (data ?? []).filter(model => model.storageType !== "EXTERNAL");
  } catch {
    // 失败提示由全局拦截器统一弹出，下拉保持为空
  } finally {
    modelsLoading.value = false;
  }
};
const debugResult = ref<QueryScriptDebugResult>();
const debugForm = reactive<{ modelId: string; pageNum: number; pageSize: number; paramsText: string }>({
  modelId: "",
  pageNum: 1,
  pageSize: 20,
  paramsText: ""
});

/** 计算脚本的试运行入参是业务行字段值，提示与占位符需与其他场景区分 */
const paramsTip = computed(() =>
  state.form.scene === "CALC" ? DEBUG_FIELD_TIPS.calcParamsText : DEBUG_FIELD_TIPS.paramsText
);
const paramsPlaceholder = computed(() =>
  state.form.scene === "CALC" ? '填写业务行字段值，如 {"amount":100,"recordId":1}' : '可选，JSON 对象，如 {"keyword":"A"}'
);

const debugRows = computed(() => (debugResult.value?.rows ?? []).slice(0, 20));
const debugColumns = computed(() => {
  const first = debugResult.value?.rows?.[0];
  return first && typeof first === "object" ? Object.keys(first) : [];
});
const formattedAggregate = computed(() => {
  const aggregate = debugResult.value?.aggregate;
  if (aggregate === undefined || aggregate === null) return "";
  try {
    return JSON.stringify(aggregate, null, 2);
  } catch {
    return String(aggregate);
  }
});

const onDebugClick = () => {
  debugVisible.value = true;
  if (!debugForm.modelId?.trim()) {
    ElMessage.info("请选择数据模型后运行");
    return;
  }
  runDebug();
};

/** 解析参数 JSON：空串表示不传参，非对象直接拦截 */
const parseParams = (): Record<string, any> | undefined | null => {
  const text = debugForm.paramsText?.trim();
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
};

const runDebug = async () => {
  if (!debugForm.modelId?.trim()) {
    ElMessage.warning("请选择数据模型");
    return;
  }
  const params = parseParams();
  if (params === null) {
    ElMessage.error("查询参数需为合法的 JSON 对象");
    return;
  }
  debugging.value = true;
  try {
    const { data } = await bizQueryScriptApi().debug({
      scriptId: state.form.id,
      content: state.form.content,
      scene: state.form.scene,
      modelId: debugForm.modelId.trim(),
      declaredColumns: [...(state.form.declaredColumns ?? [])],
      declaredCaps: [...(state.form.declaredCaps ?? [])],
      resources: [...(state.form.resources ?? [])],
      params,
      pageNum: debugForm.pageNum,
      pageSize: debugForm.pageSize
    });
    debugResult.value = data;
  } catch {
    // 失败提示由全局拦截器统一弹出
  } finally {
    debugging.value = false;
  }
};

// ==================== 保存 / 保存并发布 ====================

// 只提交契约字段，避免把详情回带的 currentVersion/status 等写回后端 DTO
const buildPayload = (): QueryScript => ({
  id: state.form.id,
  businessId: state.form.businessId,
  scene: state.form.scene,
  name: state.form.name.trim(),
  description: state.form.description,
  content: state.form.content,
  timeout: state.form.timeout ?? undefined,
  resources: [...(state.form.resources ?? [])],
  declaredColumns: [...(state.form.declaredColumns ?? [])],
  declaredCaps: [...(state.form.declaredCaps ?? [])]
});

const onSave = (publishAfterSave: boolean) => {
  formRef.value?.validate(async valid => {
    if (!valid) return;
    if (!state.form.content?.trim()) {
      ElMessage.warning("请输入查询脚本内容");
      return;
    }
    const loading = publishAfterSave ? publishing : saving;
    loading.value = true;
    try {
      // 后端返回脚本ID（Long 全局序列化为字符串）：新增后「保存并发布」直接据此续接发布
      const { data: savedId } = await bizQueryScriptApi().addOrUpdate(buildPayload());
      const id = savedId || state.form.id;
      if (publishAfterSave) {
        if (!id) {
          ElMessage.warning("保存成功，但未获取到脚本ID，请在列表中手动发布");
        } else {
          await bizQueryScriptApi().publish({ id });
          ElMessage.success("保存并发布成功");
        }
      } else {
        ElMessage.success("保存成功");
        // 连续保存时记住新增得到的 id，避免重复新增
        if (id) state.form.id = id;
      }
      emits("onDataChange");
      showDialog.value = false;
    } catch {
      // 编译错误/能力未声明等失败提示由全局拦截器统一弹出
    } finally {
      loading.value = false;
    }
  });
};

// ==================== 打开弹窗 ====================

/**
 * 打开编辑器
 *
 * @param dialogMode add=新增 update=编辑 debug=编辑并展开试运行面板
 * @param row 列表行（编辑/试运行必传）
 */
const acceptParams = async (dialogMode: "add" | "update" | "debug", row?: QueryScriptVO) => {
  mode.value = dialogMode;
  reset();
  previousScene.value = "QUERY_PAGE";
  showDialog.value = true;
  helpVisible.value = false;
  helpTab.value = "start";
  debugResult.value = undefined;
  debugVisible.value = dialogMode === "debug";
  debugForm.modelId = props.defaultModelId ?? "";
  debugForm.pageNum = 1;
  debugForm.pageSize = 20;
  debugForm.paramsText = "";
  void loadModelOptions();
  if (dialogMode === "add") {
    state.form.businessId = props.businessId ?? "";
    state.form.content = buildScriptTemplate(state.form.scene);
  } else if (row) {
    // 列表行不含脚本内容/声明区，先用行数据占位再异步取详情补全（带防竞态判断）
    state.form.id = row.id;
    state.form.name = row.name;
    state.form.scene = row.scene;
    const { data } = await bizQueryScriptApi().getById({ id: row.id });
    if (showDialog.value && state.form.id === data.id) {
      Object.assign(state.form, {
        id: data.id,
        businessId: data.businessId ?? props.businessId ?? "",
        scene: data.scene,
        name: data.name,
        description: data.description ?? "",
        content: data.content ?? "",
        timeout: data.timeout,
        resources: data.resources ?? [],
        declaredColumns: data.declaredColumns ?? [],
        declaredCaps: data.declaredCaps ?? [],
        currentVersion: data.currentVersion,
        status: data.status
      });
    }
  }
  formRef.value?.clearValidate();
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.form-tip {
  width: 100%;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
}

.scene-tip {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: flex-start;
  padding: 6px 10px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-regular);
  background-color: var(--el-color-primary-light-9);
  border-radius: 4px;

  .scene-tip-icon {
    flex: none;
    margin-top: 2px;
    color: var(--el-color-primary);
  }

  .scene-tip-body {
    flex: 1;
    min-width: 0;
  }

  .scene-tip-row + .scene-tip-row {
    margin-top: 2px;
  }

  .scene-tip-head + .scene-tip-row {
    margin-top: 2px;
  }

  .scene-tip-head {
    display: flex;
    align-items: flex-start;
    cursor: pointer;
    user-select: none;

    &:hover .scene-tip-arrow {
      color: var(--el-color-primary);
    }
  }

  .scene-tip-arrow {
    flex: none;
    margin: 3px 4px 0 0;
    color: var(--el-text-color-secondary);
  }

  .scene-tip-usage {
    flex: 1;
    min-width: 0;
  }

  .scene-tip-label {
    margin-right: 6px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .scene-tip-key {
    display: inline-block;
    width: 32px;
    color: var(--el-text-color-secondary);
  }

  .scene-guide-btn {
    flex: none;
    height: 20px;
    padding: 0;
  }
}

.cap-help-icon {
  margin-left: 2px;
  color: var(--el-text-color-placeholder);
  vertical-align: -2px;
  cursor: help;

  &:hover {
    color: var(--el-color-primary);
  }
}

.help-tabs {
  :deep(.el-tabs__content) {
    max-height: 66vh;
    overflow-y: auto;
  }
}

.help-section {
  padding-right: 6px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.help-p {
  margin: 0 0 10px;
}

.help-p-after-table {
  margin-top: 8px;
}

.help-list {
  padding-left: 18px;
  margin: 0 0 10px;

  li + li {
    margin-top: 4px;
  }

  li::marker {
    color: var(--el-text-color-placeholder);
  }
}

.help-note {
  padding: 8px 12px;
  line-height: 1.7;
  background-color: var(--el-fill-color-lighter);
  border-left: 3px solid var(--el-color-primary-light-5);
  border-radius: 0 4px 4px 0;
}

.help-section code {
  padding: 1px 5px;
  font-family: "JetBrains Mono", "Consolas", monospace;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
  border-radius: 4px;
}

.help-subtitle {
  padding-left: 8px;
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  color: var(--el-text-color-primary);
  border-left: 3px solid var(--el-color-primary);
}

.help-scene + .help-scene {
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px dashed var(--el-border-color);
}

.help-scene-title {
  margin-bottom: 4px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.help-scene-line {
  display: flex;
  gap: 6px;
  align-items: flex-start;

  span {
    flex: none;
    width: 36px;
    color: var(--el-text-color-secondary);
  }
}

.help-scene-line + .help-scene-line {
  margin-top: 3px;
}

.help-example + .help-example {
  margin-top: 8px;
}

.help-example-title {
  margin-bottom: 4px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.help-code {
  padding: 10px 12px;
  margin: 0;
  overflow: auto;
  font-family: "JetBrains Mono", "Consolas", monospace;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--el-text-color-primary);
  background-color: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.help-table {
  :deep(.el-table__header th) {
    font-weight: 600;
    background-color: var(--el-fill-color-light);
  }

  :deep(.el-table__cell) {
    vertical-align: middle;
  }
}

.help-list {
  padding-left: 18px;
  margin: 0 0 8px;

  li + li {
    margin-top: 4px;
  }
}

.editor-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;
}

.meta-form {
  flex: none;
}

.editor-main {
  display: flex;
  flex: 1 1 0;
  gap: 12px;
  min-width: 0;
  min-height: 240px;
}

.code-pane,
.decl-pane,
.debug-pane {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  overflow: hidden;
}

.code-pane {
  flex: 1;
  min-width: 0;
}

.pane-title {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 6px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  background-color: var(--el-fill-color-light);

  .pane-hint {
    overflow: hidden;
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.code-wrapper {
  flex: 1;
  min-height: 0;

  :deep(.editorContainer) {
    height: 100% !important;
  }
}

.decl-pane {
  flex: none;
  width: 300px;
  overflow-y: auto;

  .decl-form {
    padding: 10px 12px 0;
  }

  .el-checkbox {
    margin-right: 10px;
  }
}

.debug-pane {
  flex: none;
  max-height: 46%;
  min-height: 0;
}

.debug-title {
  justify-content: flex-start;
  cursor: pointer;

  .debug-arrow {
    flex: none;
    color: var(--el-text-color-secondary);
  }

  &:hover .debug-arrow {
    color: var(--el-color-primary);
  }
}

.debug-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  padding: 10px 12px;
  overflow-y: auto;

  > * {
    flex: none;
  }
}

.debug-form {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;

  .debug-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .debug-label {
    display: flex;
    gap: 2px;
    align-items: center;
    font-size: 12px;
    line-height: 18px;
    color: var(--el-text-color-regular);
  }

  .debug-model {
    width: 280px;
  }

  .debug-num {
    width: 130px;

    :deep(.el-input-number) {
      width: 100%;
    }
  }

  .debug-params {
    flex: 1;
    min-width: 200px;
  }

  .debug-run {
    flex: none;
  }
}

.debug-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.debug-warnings {
  .warning-line {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.7;
  }
}

.debug-aggregate {
  max-height: 140px;
  padding: 8px 10px;
  margin: 0;
  overflow: auto;
  font-family: "JetBrains Mono", "Consolas", monospace;
  font-size: 12px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 4px;
}

.debug-table {
  flex: none;
}

.debug-empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 900px) {
  .editor-main {
    flex-direction: column;
    overflow-y: auto;
  }

  .decl-pane {
    width: 100%;
    flex: none;
  }

  .code-wrapper {
    height: 300px;
    min-height: 300px;
  }
}
</style>

<!-- 对话框高度控制（需要穿透 scoped 修改 el-dialog 内部结构） -->
<style lang="scss">
.query-script-editor-dialog {
  --el-dialog-margin-top: 3vh;
  margin-bottom: 3vh;

  .el-dialog__body {
    height: calc(94vh - 128px);
    padding: 12px 16px;
    overflow: hidden;
  }
}

/* 长帮助文案需要换行：tooltip 通过 popper-class 挂到 body 上，故用全局样式 */
.query-script-tip.el-popper {
  max-width: 340px;
  line-height: 1.6;
  white-space: normal;
  word-break: break-word;
}
</style>
