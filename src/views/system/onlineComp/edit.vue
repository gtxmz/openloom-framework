<template>
  <div class="online-comp-edit">
    <div class="edit-header">
      <div class="header-left">
        <el-button link type="primary" @click="goBack">
          <Icon icon="ep:arrow-left" width="15" />
          <span class="back-text">返回列表</span>
        </el-button>
        <span class="title">{{ form.id ? "编辑在线组件" : "新增在线组件" }}</span>
        <el-tag v-if="form.id" :type="form.status === 'PUBLISHED' ? 'success' : 'info'" size="small">
          {{ form.status === "PUBLISHED" ? `已发布 v${form.version ?? 0}` : "草稿" }}
        </el-tag>
        <el-tag v-if="form.hasDraft" type="warning" size="small">有草稿</el-tag>
      </div>
      <div class="header-actions">
        <div class="action-group">
          <el-dropdown
            ref="exampleDropdownRef"
            trigger="click"
            popper-class="online-example-dropdown"
            :tabindex="-1"
          >
            <!-- 触发器插槽只能有一个子节点：用 span 承接 ElOnlyChild 注入的 role=button，
                 避免覆盖 el-tooltip 自身的 role prop（合法值不含 button） -->
            <span>
              <el-tooltip :enterable="false" content="插入示例模板（覆盖源码与元数据）" effect="dark" placement="top">
                <el-button :loading="applyingExample">
                  <Icon icon="ep:files" width="15" />
                  <span class="btn-text">示例模板</span>
                </el-button>
              </el-tooltip>
            </span>
            <template #dropdown>
              <div class="example-panel">
                <el-input v-model="exampleKeyword" placeholder="搜索名称、编码或说明" clearable size="small" />
                <el-scrollbar max-height="320px">
                  <div
                    v-for="item in filteredExampleMeta"
                    :key="item.key"
                    class="example-item"
                    @click="onExampleClick(item.key)"
                  >
                    <span class="example-name">
                      {{ item.name }}
                      <el-tag size="small" effect="plain" type="info">{{ examplePlatformText(item.platform) }}</el-tag>
                    </span>
                    <span class="example-desc">{{ item.description }}</span>
                  </div>
                  <el-empty v-if="!filteredExampleMeta.length" description="没有匹配的示例" :image-size="50" />
                </el-scrollbar>
              </div>
            </template>
          </el-dropdown>
          <el-tooltip :enterable="false" content="查看模板中可用的全局组件与常用属性" effect="dark" placement="top">
            <el-button @click="catalogRef?.open()">
              <Icon icon="ep:grid" width="15" />
              <span class="btn-text">可用组件</span>
            </el-button>
          </el-tooltip>
          <el-tooltip :enterable="false" content="可视化配置属性面板、事件、插槽与默认 Schema" effect="dark" placement="top">
            <el-button @click="openMetaEditor">
              <Icon icon="ep:setting" width="15" />
              <span class="btn-text">元数据配置</span>
              <el-tag size="small" type="info" class="btn-tag">{{ metaCount }}</el-tag>
            </el-button>
          </el-tooltip>
          <el-tooltip
            :enterable="false"
            :content="aiEntryTip"
            effect="dark"
            placement="top"
            popper-class="ai-entry-tooltip"
          >
            <el-button :disabled="!form.id" @click="aiPanelVisible = true">
              <Icon icon="ep:magic-stick" width="15" />
              <span class="btn-text">AI 生成</span>
            </el-button>
          </el-tooltip>
        </div>
        <div class="action-divider" />
        <div class="action-group">
          <el-tooltip :enterable="false" content="编译当前源码并刷新预览（不保存）" effect="dark" placement="top">
            <el-button :loading="previewing" :disabled="!form.code" @click="handleRefreshPreview">
              <Icon icon="ep:refresh" width="15" />
              <span class="btn-text">刷新预览</span>
            </el-button>
          </el-tooltip>
          <el-button :loading="saving" :disabled="publishing" @click="handleSaveDraft">保存草稿</el-button>
          <el-button type="primary" :loading="publishing" :disabled="saving" @click="handlePublish">发布</el-button>
        </div>
      </div>
    </div>

    <div class="edit-meta">
      <el-form ref="metaFormRef" :model="form" :rules="metaRules" label-width="80px" inline>
        <el-form-item label="组件编码" prop="code">
          <el-input
            v-model="form.code"
            :disabled="!!form.id"
            placeholder="如 tree-filter"
            style="width: 150px"
            @blur="normalizeCode"
          />
        </el-form-item>
        <el-form-item label="组件名称" prop="name">
          <el-input v-model="form.name" placeholder="物料显示名称" style="width: 150px" />
        </el-form-item>
        <el-form-item label="适用平台">
          <el-tooltip
            :enterable="false"
            :disabled="!platformLockReason"
            :content="platformLockReason"
            effect="dark"
            placement="top"
            popper-class="platform-lock-tooltip"
          >
            <el-radio-group v-model="platformMode" :disabled="!!metaError">
              <el-radio-button value="all">双端</el-radio-button>
              <el-radio-button value="pc" :disabled="!canPickPlatform('pc')">仅 PC</el-radio-button>
              <el-radio-button value="mobile" :disabled="!canPickPlatform('mobile')">仅移动端</el-radio-button>
            </el-radio-group>
          </el-tooltip>
        </el-form-item>
        <el-form-item label="物料分组">
          <el-input v-model="form.groupName" placeholder="缺省为「在线组件」" style="width: 140px" />
        </el-form-item>
        <el-form-item label="图标">
          <SelectIcon
            v-model:icon-value="form.icon"
            readonly
            placeholder="点击右侧选择图标"
            platform="pc"
            style="width: 150px"
          />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort" :min="0" :step="10" controls-position="right" style="width: 110px" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enable" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.description" placeholder="组件用途说明（可选）" style="width: 240px" />
        </el-form-item>
      </el-form>
      <div class="code-tip">
        设计器中的组件类型为 <code>x-online-{{ form.code || "…" }}</code>
      </div>
    </div>

    <div class="edit-body">
      <div class="source-pane">
        <div class="source-toolbar">
          <el-tabs v-model="activeSource" class="source-tabs">
            <el-tab-pane v-if="platformMode !== 'mobile'" label="PC 端源码" name="pc" />
            <el-tab-pane v-if="platformMode !== 'pc'" label="移动端源码" name="mobile" />
          </el-tabs>
          <div class="source-toolbar__right">
            <span class="meta-summary" :class="{ error: !!metaError }">
              <Icon :icon="metaError ? 'ep:warning-filled' : 'ep:circle-check-filled'" width="13" />
              {{ metaError ? "元数据 JSON 有误" : metaSummary }}
            </span>
            <el-button size="small" plain @click="openMetaEditor">
              <Icon icon="ep:setting" width="13" />
              <span class="btn-text">元数据</span>
            </el-button>
          </div>
        </div>
        <div v-show="activeSource === 'pc'" class="monaco-wrap">
          <MonacoEditor
            ref="pcEditorRef"
            v-model="form.sourcePc"
            :language="ONLINE_VOLAR_LANGUAGE_ID"
            height="100%"
            :editor-options="sfcEditorOptions"
            @editor-ready="editor => onEditorReady('pc', editor)"
          />
        </div>
        <div v-show="activeSource === 'mobile'" class="monaco-wrap">
          <MonacoEditor
            ref="mobileEditorRef"
            v-model="form.sourceMobile"
            :language="ONLINE_VOLAR_LANGUAGE_ID"
            height="100%"
            :editor-options="sfcEditorOptions"
            @editor-ready="editor => onEditorReady('mobile', editor)"
          />
        </div>
        <div class="editor-statusbar">
          <div class="editor-statusbar__group">
            <span class="status-dot" :class="`is-${volarStatus}`"></span>
            <span class="status-server">Vue Language Server</span>
            <el-tooltip
              :disabled="volarStatus !== 'failed'"
              :content="volarFailure || '语言服务启动失败'"
              placement="top"
            >
              <span class="status-state" :class="`is-${volarStatus}`">{{ volarStatusText }}</span>
            </el-tooltip>
            <span class="status-sep" aria-hidden="true">·</span>
            <span>Vue LS {{ EDITOR_RUNTIME.vueLanguageService }}</span>
            <span class="status-sep" aria-hidden="true">·</span>
            <span>TypeScript {{ EDITOR_RUNTIME.typescript }}</span>
          </div>
          <div class="editor-statusbar__group">
            <el-tooltip content="Volar 类型诊断：错误 / 警告" placement="top">
              <span class="status-metrics" :class="{ 'has-error': markerCounts.volar.error > 0 }">
                <Icon icon="ep:circle-close" width="12" />{{ markerCounts.volar.error }}
                <Icon icon="ep:warning" width="12" />{{ markerCounts.volar.warning }}
              </span>
            </el-tooltip>
            <el-tooltip content="编译期诊断：错误 + 警告" placement="top">
              <span class="status-metrics" :class="{ 'has-error': markerCounts.compile.error > 0 }">
                编译 {{ markerCounts.compile.error + markerCounts.compile.warning }}
              </span>
            </el-tooltip>
            <span>Ln {{ cursorPosition.line }}, Col {{ cursorPosition.column }}</span>
          </div>
        </div>
        <div class="source-hint">
          仅允许具名导入 <code>import { ... } from "vue"</code> 与 <code>@open-loom.com/sdk</code>；Element Plus / 框架组件在 PC
          端模板中直接使用，Vant 组件在移动端模板中直接使用（平台已全局注册）。输入 <code>&lt;</code> 可唤出可用组件补全；
          脚本区由 Volar 提供模板与脚本的语义补全、诊断，<code>emit("…")</code> 的事件名补全依赖 TS 类型推断，建议使用
          <code>&lt;script setup lang="ts"&gt;</code>。
        </div>
      </div>

      <div class="preview-pane">
        <div class="preview-header">
          <span class="preview-title">预览</span>
          <el-radio-group v-if="platformMode === 'all'" v-model="previewDevice" size="small">
            <el-radio-button value="pc">PC</el-radio-button>
            <el-radio-button value="mobile">移动端</el-radio-button>
          </el-radio-group>
          <span v-else class="preview-device-fixed">{{ platformMode === "pc" ? "PC 端预览" : "移动端预览" }}</span>
        </div>
        <div v-if="compileErrorMessage" class="compile-error">
          <div class="compile-error-title">
            <Icon icon="ep:warning-filled" width="15" />
            <span>{{ compileErrorMessage }}</span>
          </div>
          <div v-if="compileIssues.length" class="compile-error-body">
            <div
              v-for="(issue, index) in compileIssues"
              :key="index"
              class="compile-issue"
              @click="focusIssue(compileIssuePlatform, issue.line)"
            >
              <span class="issue-line">{{ issue.line ? `第 ${issue.line} 行` : "编译错误" }}</span>
              <span class="issue-message">{{ issue.message }}</span>
            </div>
          </div>
        </div>
        <div class="preview-stage">
          <PageRenderer
            v-if="previewAvailable && previewSchema"
            :key="previewKey"
            :schema="previewSchema"
            :device="previewDevice"
            mode="preview"
          />
          <div v-else class="preview-empty">
            <Icon :icon="form.code ? 'ep:video-play' : 'ep:edit-pen'" width="28" />
            <span>{{ form.code ? "点击「刷新预览」编译并查看组件效果" : "请先填写组件编码" }}</span>
          </div>
        </div>
      </div>
    </div>

    <OnlineMetaEditor ref="metaEditorRef" v-model="metaText" :code="form.code" />
    <ComponentCatalogDrawer ref="catalogRef" :platform="activeSource" @insert="handleCatalogInsert" />
    <AiDevPanel
      ref="aiPanelRef"
      v-model:visible="aiPanelVisible"
      scene-key="onlineComp"
      biz-type="onlineComp"
      :biz-id="form.id ?? ''"
      :title="form.name || form.code"
      :params="aiSceneParams"
      @apply="applyAiChanges"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onActivated, onBeforeUnmount, onMounted, reactive, ref, nextTick, watch } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import SelectIcon from "@/components/SelectIcon/index.vue";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import type { ComponentSchema, PageSchema, PropConfigItem } from "@/components/designer/types";
import { compileOnlineSfc, OnlineCompileError } from "@/components/designer/online/compiler";
import {
  clearOnlineArtifactCache,
  setOnlineDraftArtifact
} from "@/components/designer/online/artifactLoader";
import { buildOnlineComponentType } from "@/components/designer/online/constants";
import type { OnlineArtifact, OnlineCompileIssue, OnlineMaterialMeta } from "@/components/designer/online/types";
import { validateMaterialMeta } from "@/components/designer/online/metaValidate";
import { registerOnlineCompEditorLanguage } from "@/components/designer/online/editor/registerOnlineCompEditorLanguage";
import { setOnlineCompletionPlatform } from "@/components/designer/online/editor/vueSfcCompletions";
import {
  attachVolarModel,
  detachVolarModel,
  getOnlineVolarFailure,
  getOnlineVolarStatus,
  onOnlineVolarStatusChange,
  ONLINE_VOLAR_LANGUAGE_ID,
  ONLINE_VOLAR_MARKER_OWNER,
  type OnlineVolarStatus
} from "@/components/designer/online/editor/volar/volarClient";
import { EDITOR_RUNTIME } from "@/components/designer/online/editor/generated/editorDts";
import {
  createOnlineSfcDiagnostics,
  ONLINE_SFC_MARKER_OWNER,
  type OnlineSfcDiagnostics
} from "@/components/designer/online/editor/vueSfcDiagnostics";
import * as monaco from "@/components/MonacoEditor/monaco";
import {
  canChangePlatform,
  platformModeToList,
  resolvePlatform,
  type OnlinePlatformMode
} from "@/components/designer/online/utils/platformMode";
import { onlineCompApi } from "@/api/modules/system/onlineComp";
import { useTabsStore } from "@/stores/modules/tabs";
import { router } from "@/routers";
import { ONLINE_COMP_EXAMPLE_META, examplePlatformText, loadOnlineCompExample } from "./examples";
import { filterExamples } from "./examples/filter";
import OnlineMetaEditor from "./components/OnlineMetaEditor.vue";
import ComponentCatalogDrawer from "./components/ComponentCatalogDrawer.vue";
import AiDevPanel from "@/ai/ui/AiDevPanel.vue";
import type { OnlineCompSnapshot } from "@/ai/scenes/onlineComp";
// 副作用导入：向 AI 内核注册在线组件场景
import "@/ai/scenes";

defineOptions({ name: "OnlineCompEdit" });

const CODE_PATTERN = /^[a-z][a-z0-9-]{1,49}$/;

/** 基础信息表单校验：必填与编码格式（元数据等业务校验仍在 validateForm 中） */
const metaRules: FormRules = {
  code: [
    { required: true, whitespace: true, message: "请填写组件编码", trigger: "blur" },
    {
      pattern: CODE_PATTERN,
      message: "组件编码只能由小写字母、数字和短横线组成，且以字母开头（2-50 位）",
      trigger: "blur"
    }
  ],
  name: [{ required: true, whitespace: true, message: "请填写组件名称", trigger: "blur" }]
};

const DEFAULT_SOURCE_PC = `<template>
  <div class="online-demo">
    <div class="online-demo__side">
      <slot name="tree"></slot>
    </div>
    <div class="online-demo__main">
      <slot></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

defineProps({
  title: { type: String, default: "在线组件" }
});

const count = ref(0);
<\/script>

<style scoped>
.online-demo {
  display: flex;
  gap: 12px;
  min-height: 120px;
}
.online-demo__side {
  width: 180px;
  flex-shrink: 0;
  padding-right: 8px;
  border-right: 1px dashed #dcdfe6;
}
.online-demo__main {
  flex: 1;
  min-width: 0;
}
</style>
`;

const DEFAULT_META = JSON.stringify(
  {
    isContainer: true,
    slots: [
      { key: "tree", label: "左侧树" },
      { key: "default", label: "右侧内容", default: true }
    ],
    defaultSchema: { props: {} },
    propConfigs: [],
    eventConfigs: [],
    methods: []
  },
  null,
  2
);

const route = useRoute();
const compId = ref<string | undefined>(route.params.id as string);

const form = reactive<OnlineComp>({
  id: undefined,
  code: "",
  name: "",
  icon: "",
  groupName: "",
  description: "",
  meta: DEFAULT_META,
  sourcePc: DEFAULT_SOURCE_PC,
  sourceMobile: "",
  artifactPc: "",
  artifactMobile: "",
  enable: true,
  sort: 10,
  status: "DRAFT",
  version: 0
});

const metaFormRef = ref<FormInstance>();
const metaText = ref(DEFAULT_META);
const activeSource = ref<"pc" | "mobile">("pc");
const previewDevice = ref<"pc" | "mobile">("pc");
const previewAvailable = ref(false);
const previewKey = ref(0);
const aiPanelVisible = ref(false);

/** AI 生成入口提示：未保存草稿时无法关联业务对象 */
const aiEntryTip = computed(() =>
  form.id ? "通过对话分析与修改组件；生成结果校验通过后可一键应用到草稿" : "请先保存草稿后再使用 AI 生成"
);

/** AI 工作副本：每次改动都会刷新，用户点「应用改动到草稿」时才写回编辑区 */
const aiSnapshot = ref<OnlineCompSnapshot | null>(null);

/** 定位到 PC 源码编辑器指定行列（AI 校验条目 path 形如 line:<行>[:<列>]） */
function locateSourceLine(path: string) {
  const match = /^line:(\d+)(?::(\d+))?$/.exec(path);
  if (!match) return;
  const lineNumber = Number(match[1]);
  const column = match[2] ? Number(match[2]) : 1;
  activeSource.value = "pc";
  nextTick(() => {
    const editor = pcEditorRef.value?.getEditor();
    if (!editor) return;
    editor.setPosition({ lineNumber, column });
    editor.revealLineInCenter(lineNumber);
    editor.focus();
  });
}

/** AI 场景参数：面板按需读取当前 PC 端源码与元数据，并接收改动后的工作副本 */
const aiSceneParams = computed(() => ({
  getSource: () => form.sourcePc ?? "",
  getMeta: () => metaText.value,
  getCode: () => form.code,
  onLocate: (path: string) => locateSourceLine(path),
  onSnapshot: (snapshot: OnlineCompSnapshot) => {
    aiSnapshot.value = snapshot;
  }
}));

/** 应用 AI 改动：写回源码与元数据，并立即编译保存草稿 */
async function applyAiChanges(done?: (ok: boolean) => void) {
  const snapshot = aiSnapshot.value;
  if (!snapshot) {
    done?.(false);
    return;
  }
  form.sourcePc = snapshot.source;
  metaText.value = snapshot.meta;
  form.meta = snapshot.meta;
  try {
    await persistDraft();
    ElMessage.success("AI 改动已应用到草稿");
    done?.(true);
  } catch (e) {
    if (!(e instanceof OnlineCompileError)) {
      console.error(e);
    }
    done?.(false);
  }
}

/** vue-sfc 编辑器的统一选项：2 空格缩进与自动闭合，贴合 SFC 写法 */
const sfcEditorOptions = {
  tabSize: 2,
  insertSpaces: true,
  detectIndentation: false,
  autoClosingBrackets: "languageDefined",
  autoClosingQuotes: "languageDefined",
  autoIndent: "full",
  tabCompletion: "on"
} as any;

const metaEditorRef = ref<InstanceType<typeof OnlineMetaEditor>>();
const catalogRef = ref<InstanceType<typeof ComponentCatalogDrawer>>();
const aiPanelRef = ref<InstanceType<typeof AiDevPanel>>();
const pcEditorRef = ref<InstanceType<typeof MonacoEditor>>();
const mobileEditorRef = ref<InstanceType<typeof MonacoEditor>>();

const saving = ref(false);
const publishing = ref(false);
const previewing = ref(false);

const tabsStore = useTabsStore();

/** 已保存内容快照（JSON 字符串），用于未保存离开提示 */
const baseline = ref("");

function snapshot() {
  return JSON.stringify({
    code: form.code,
    name: form.name,
    icon: form.icon,
    groupName: form.groupName,
    description: form.description,
    sort: form.sort,
    enable: form.enable,
    metaText: metaText.value,
    sourcePc: form.sourcePc,
    sourceMobile: form.sourceMobile
  });
}

const isDirty = computed(() => baseline.value !== "" && snapshot() !== baseline.value);
/** AI 是否正在生成：离开会中断本次生成（已产生的步骤仍保留在记录中） */
const aiRunning = computed(() => aiPanelRef.value?.isRunning === true);

/** 离开确认文案：未保存与 AI 运行中分别提示，二者叠加时合并说明 */
function leaveConfirmMessage(action: "关闭" | "离开"): string | null {
  if (!isDirty.value && !aiRunning.value) return null;
  if (isDirty.value && aiRunning.value) {
    return `AI 正在生成且当前编辑内容尚未保存，${action}会中断本次生成（已产生的步骤会保留）并丢失未保存的修改，确定要${action}吗？`;
  }
  if (aiRunning.value) {
    return `AI 正在生成，${action}会中断本次生成（已产生的步骤会保留），确定要${action}吗？`;
  }
  return `当前编辑内容尚未保存，确定要${action}吗？`;
}

/** 载入或保存成功后重置基线，避免刚加载就被判为有未保存修改 */
function takeBaseline() {
  baseline.value = snapshot();
}

/** 页签关闭守卫：未保存或 AI 生成中时原生确认，取消则阻止关闭 */
async function tabCloseGuard(): Promise<boolean> {
  const message = leaveConfirmMessage("关闭");
  return message === null ? true : window.confirm(message);
}

/** 浏览器关闭/刷新提醒（文案由浏览器控制，无法自定义） */
function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (!isDirty.value && !aiRunning.value) return;
  e.preventDefault();
  e.returnValue = "";
}

onBeforeRouteLeave(() => {
  const message = leaveConfirmMessage("离开");
  return message === null ? true : window.confirm(message);
});

let guardPath = route.fullPath;
const registerTabGuard = () => tabsStore.addBeforeCloseGuard(guardPath, tabCloseGuard);

/** 首次保存后路由从 /edit 变为 /edit/{id}，把页签守卫迁移到新路径 */
function moveTabGuard(path: string) {
  if (path === guardPath) return;
  tabsStore.removeBeforeCloseGuard(guardPath);
  guardPath = path;
  registerTabGuard();
}

const compileIssues = ref<OnlineCompileIssue[]>([]);
const compileIssuePlatform = ref<"pc" | "mobile">("pc");
const compileErrorMessage = ref("");

const editors: Partial<Record<"pc" | "mobile", any>> = {};
const diagnosticsMap = new Map<"pc" | "mobile", OnlineSfcDiagnostics>();
/** Volar 使用的 file:// 虚拟模型，销毁时解除同步 */
const volarModels: Partial<Record<"pc" | "mobile", any>> = {};

/** 语言服务状态与诊断计数，供底部状态栏展示 */
const volarStatus = ref<OnlineVolarStatus>(getOnlineVolarStatus());
const volarFailure = ref(getOnlineVolarFailure());
const cursorPositions = reactive<Record<"pc" | "mobile", { line: number; column: number }>>({
  pc: { line: 1, column: 1 },
  mobile: { line: 1, column: 1 }
});
const markerCounts = reactive({
  volar: { error: 0, warning: 0 },
  compile: { error: 0, warning: 0 }
});
const cursorPosition = computed(() => cursorPositions[activeSource.value]);

const volarStatusText = computed(() => {
  switch (volarStatus.value) {
    case "starting":
      return "启动中…";
    case "ready":
      return "就绪";
    case "failed":
      return "未启动（已回退静态提示）";
    default:
      return "未启动";
  }
});

/** 按 owner 统计当前页签模型的诊断数量 */
function countMarkers(owner: string) {
  const model = activeSource.value === "pc" ? volarModels.pc : volarModels.mobile;
  if (!model) return { error: 0, warning: 0 };
  const markers = monaco.editor.getModelMarkers({ resource: model.uri, owner });
  return {
    error: markers.filter(item => item.severity === monaco.MarkerSeverity.Error).length,
    warning: markers.filter(item => item.severity === monaco.MarkerSeverity.Warning).length
  };
}

function refreshMarkerCounts() {
  markerCounts.volar = countMarkers(ONLINE_VOLAR_MARKER_OWNER);
  markerCounts.compile = countMarkers(ONLINE_SFC_MARKER_OWNER);
}

const stopVolarStatus = onOnlineVolarStatusChange((status, message) => {
  volarStatus.value = status;
  volarFailure.value = message;
});
const markerListener = monaco.editor.onDidChangeMarkers(() => refreshMarkerCounts());
watch(activeSource, () => refreshMarkerCounts());

// 注册 vue-sfc 词法/补全（模块级幂等），确保模板与脚本都有 Vue 语义高亮与提示
registerOnlineCompEditorLanguage(getCurrentInstance()?.appContext.app);
setOnlineCompletionPlatform(activeSource.value);
watch(activeSource, value => setOnlineCompletionPlatform(value));

// 源码变化后重新排队诊断（debounce 与竞态在诊断模块内处理）
watch(
  () => [form.sourcePc, form.sourceMobile],
  () => {
    diagnosticsMap.get("pc")?.schedule();
    diagnosticsMap.get("mobile")?.schedule();
  }
);

onBeforeUnmount(() => {
  diagnosticsMap.forEach(diagnostics => diagnostics.dispose());
  diagnosticsMap.clear();
  detachVolarModel(volarModels.pc);
  detachVolarModel(volarModels.mobile);
  stopVolarStatus();
  markerListener.dispose();
});

const metaError = computed(() => {
  if (!metaText.value.trim()) return "元数据不能为空";
  try {
    const parsed = JSON.parse(metaText.value);
    if (!parsed || typeof parsed !== "object") return "元数据必须是 JSON 对象";
    return "";
  } catch (e: any) {
    return `JSON 格式错误：${e?.message ?? e}`;
  }
});

const parsedMeta = computed<OnlineMaterialMeta>(() => {
  if (metaError.value) return {};
  return JSON.parse(metaText.value) as OnlineMaterialMeta;
});

/** 当前编辑内容适用的平台（唯一真源是元数据 platform，缺省按源码推断） */
const platformMode = computed<OnlinePlatformMode>({
  get: () => resolvePlatform(metaText.value, form.sourcePc, form.sourceMobile),
  set: value => {
    if (metaError.value) return;
    const list: Array<"pc" | "mobile"> =
      value === "all" ? ["pc", "mobile"] : platformModeToList(value) ?? ["pc", "mobile"];
    const next: OnlineMaterialMeta = { ...parsedMeta.value, platform: list };
    metaText.value = JSON.stringify(next, null, 2);
    form.meta = metaText.value;
  }
});

/** 已发布组件的生效平台（未发布返回 all，表示不限制） */
const publishedPlatform = computed<OnlinePlatformMode>(() => {
  if (!form.id || (form.version ?? 0) <= 0) return "all";
  return form.platform === "pc" || form.platform === "mobile" ? form.platform : "all";
});

const platformLocked = computed(() => !!form.id && (form.version ?? 0) > 0);

/** 平台只可放宽不可收窄：返回被禁用项原因，空串表示可选 */
const platformLockReason = computed(() => {
  if (!platformLocked.value) return "";
  if (publishedPlatform.value === "all") {
    return "组件已发布为双端，改为单端会使另一端已引用页面失效；如需拆分请新建组件";
  }
  const label = publishedPlatform.value === "pc" ? "PC 端" : "移动端";
  return `组件已发布为${label}，切换为另一单端会使已引用页面失效；如需切换请新建组件`;
});

function canPickPlatform(mode: OnlinePlatformMode): boolean {
  if (!platformLocked.value) return true;
  return canChangePlatform(publishedPlatform.value, mode);
}

/** 平台收窄后页签与预览设备回落到可用端 */
watch(platformMode, mode => {
  if (mode === "pc") {
    if (activeSource.value !== "pc") activeSource.value = "pc";
    if (previewDevice.value !== "pc") previewDevice.value = "pc";
  } else if (mode === "mobile") {
    if (activeSource.value !== "mobile") activeSource.value = "mobile";
    if (previewDevice.value !== "mobile") previewDevice.value = "mobile";
  }
});

/** 头部徽标：属性 + 事件 + 方法总数 */
const metaCount = computed(() => {
  const meta = parsedMeta.value;
  return (meta.propConfigs?.length ?? 0) + (meta.eventConfigs?.length ?? 0) + (meta.methods?.length ?? 0);
});

/** 源码区摘要（元数据不合法时改由错误态文案替代） */
const metaSummary = computed(() => {
  const meta = parsedMeta.value;
  return `${meta.propConfigs?.length ?? 0} 属性 · ${meta.eventConfigs?.length ?? 0} 事件 · ${meta.slots?.length ?? 0} 插槽`;
});

/** 预览 Schema：把当前组件作为页面唯一组件，按声明的槽位填充占位内容 */
const previewSchema = computed<PageSchema | null>(() => {
  const code = form.code?.trim();
  if (!code || !CODE_PATTERN.test(code)) return null;
  const slots: Record<string, ComponentSchema[]> = {};
  for (const slot of parsedMeta.value.slots || []) {
    if (!slot?.key) continue;
    slots[slot.key] = [
      {
        id: `__online_preview_slot_${slot.key}__`,
        type: "alert",
        label: slot.label || slot.key,
        props: {
          title: `插槽：${slot.label || slot.key}`,
          type: "info",
          showIcon: false,
          closable: false
        }
      }
    ];
  }
  return {
    pageName: form.name || "在线组件预览",
    pageProps: { padding: "12px" },
    components: [
      {
        id: "__online_preview__",
        type: buildOnlineComponentType(code),
        label: form.name,
        props: { ...(parsedMeta.value.defaultSchema?.props || {}) },
        slots
      }
    ]
  };
});

function onEditorReady(platform: "pc" | "mobile", editor: any) {
  editors[platform] = editor;
  // 切到 file:// 虚拟模型：Volar 的类型服务靠绝对路径解析 node_modules 声明
  volarModels[platform] = attachVolarModel(editor, platform);
  editor.onDidChangeCursorPosition((event: any) => {
    cursorPositions[platform] = { line: event.position.lineNumber, column: event.position.column };
  });
  // 每个平台的编辑器独立诊断：只分析自己的源码，结果以 online-sfc owner 挂在对应 model 上
  diagnosticsMap.get(platform)?.dispose();
  const diagnostics = createOnlineSfcDiagnostics(editor, {
    getSource: () => (platform === "pc" ? form.sourcePc : form.sourceMobile) ?? ""
  });
  diagnosticsMap.set(platform, diagnostics);
  diagnostics.schedule();
  refreshMarkerCounts();
}

function openMetaEditor() {
  metaEditorRef.value?.open();
}

/** 从组件清单插入片段（经编辑器统一入口，保留 $0 / ${1:...} 占位符） */
function handleCatalogInsert(snippet: string, name?: string) {
  const component = activeSource.value === "pc" ? pcEditorRef.value : mobileEditorRef.value;
  if (!component) {
    ElMessage.warning("源码编辑器尚未就绪");
    return;
  }
  if (!component.insertSnippet(snippet)) {
    ElMessage.warning("当前编辑器不支持片段插入");
    return;
  }
  ElMessage.success(name ? `已插入 <${name}>` : "已插入组件片段");
}

/** 编码小写化并去空格，降低保存时才报错的概率 */
function normalizeCode() {
  if (!form.code) return;
  form.code = form.code.trim().toLowerCase().replace(/\s+/g, "-");
}

function goBack() {
  router.push("/system/onlineComp");
}

/** 插入示例模板：覆盖双端源码与元数据，保留已填的编码与名称 */
const applyingExample = ref(false);
const exampleKeyword = ref("");
const filteredExampleMeta = computed(() => filterExamples(ONLINE_COMP_EXAMPLE_META, exampleKeyword.value));
const exampleDropdownRef = ref<{ handleClose: () => void }>();

/** 下拉不包裹 el-dropdown-item，点击后手动收起再插入 */
function onExampleClick(key: string) {
  exampleDropdownRef.value?.handleClose();
  void applyExample(key);
}

async function applyExample(key: string) {
  if (applyingExample.value) return;
  const metaItem = ONLINE_COMP_EXAMPLE_META.find(item => item.key === key);
  if (!metaItem) return;
  try {
    await ElMessageBox.confirm(
      `将用示例「${metaItem.name}」覆盖当前 PC/移动端源码与元数据（组件编码与名称保持不变），是否继续？`,
      "插入示例模板",
      { type: "warning", confirmButtonText: "覆盖并插入", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  applyingExample.value = true;
  try {
    const example = await loadOnlineCompExample(key);
    if (!example) return;
    if (!form.code) form.code = example.code;
    if (!form.name) form.name = example.name;
    form.sourcePc = example.sourcePc;
    form.sourceMobile = example.sourceMobile;
    const exampleMode = resolvePlatform(example.meta, example.sourcePc, example.sourceMobile);
    if (platformLocked.value && !canChangePlatform(publishedPlatform.value, exampleMode)) {
      // 已发布组件的平台不可收窄：保留生效平台，缺失端由用户补齐后再发布
      const exampleMeta = (JSON.parse(example.meta) || {}) as OnlineMaterialMeta;
      const keep: Array<"pc" | "mobile"> =
        publishedPlatform.value === "all" ? ["pc", "mobile"] : platformModeToList(publishedPlatform.value) ?? ["pc", "mobile"];
      metaText.value = JSON.stringify({ ...exampleMeta, platform: keep }, null, 2);
      ElMessage.warning("示例平台与组件已发布平台不兼容，已保留原平台；请补齐缺失端源码后再发布");
    } else {
      metaText.value = example.meta;
    }
    form.meta = metaText.value;
    // 单端示例自动切到对应平台，避免落到空源码页签
    const target = exampleMode === "pc" ? "pc" : exampleMode === "mobile" ? "mobile" : example.sourcePc ? "pc" : "mobile";
    activeSource.value = platformMode.value === "pc" ? "pc" : platformMode.value === "mobile" ? "mobile" : target;
    previewDevice.value = activeSource.value;
    previewAvailable.value = false;
    clearCompileError();
    ElMessage.success("示例已插入，点击「刷新预览」查看效果");
  } finally {
    applyingExample.value = false;
  }
}

function clearCompileError() {
  compileIssues.value = [];
  compileErrorMessage.value = "";
}

function focusIssue(platform: "pc" | "mobile", line?: number) {
  if (!line) return;
  activeSource.value = platform;
  nextTick(() => {
    const editor = editors[platform];
    if (!editor) return;
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();
  });
}

/** 编译失败：记录明细并定位到首个错误行 */
function handleCompileError(error: unknown, platform: "pc" | "mobile") {
  compileIssuePlatform.value = platform;
  if (error instanceof OnlineCompileError) {
    compileIssues.value = error.issues || [];
    compileErrorMessage.value = platform === "pc" ? `PC 端编译失败` : `移动端编译失败`;
    const first = compileIssues.value.find(issue => issue.line);
    if (first?.line) focusIssue(platform, first.line);
    return;
  }
  compileIssues.value = [];
  compileErrorMessage.value = `编译失败：${(error as any)?.message ?? error}`;
}

async function validateForm(): Promise<boolean> {
  //基础信息走表单校验，未通过时定位到对应项并显示红框与行内提示
  const valid = await metaFormRef.value?.validate().catch(() => false);
  if (!valid) return false;
  if (metaError.value) {
    ElMessage.error(`组件元数据不正确：${metaError.value}`);
    return false;
  }
  // 与 AI 验收共用同一份完整性规则：缺 name/label/type 等直接阻断，避免存进设计器后属性面板缺项
  const metaIssues = validateMaterialMeta(parsedMeta.value);
  const metaErrors = metaIssues.filter(item => item.level === "error");
  if (metaErrors.length) {
    ElMessage.error(`组件元数据不完整：${metaErrors.slice(0, 3).map(item => item.message).join("；")}`);
    return false;
  }
  const metaWarnings = metaIssues.filter(item => item.level === "warning");
  if (metaWarnings.length) {
    ElMessage.warning(`${metaWarnings.map(item => item.message).join("；")}（不阻断保存）`);
  }
  if (parsedMeta.value.defaultSchema?.input === true && !parsedMeta.value.respondsTo?.includes("disabled")) {
    ElMessage.warning(
      '表单类组件建议在元数据声明 respondsTo 含 "disabled"，否则节点字段权限的只读可能不生效（不阻断保存）'
    );
  }
  const styleWarnings = validateStyleConfigs(parsedMeta.value.styleConfigs || []);
  if (styleWarnings.length) {
    ElMessage.warning(`${styleWarnings.join("；")}（不阻断保存）`);
  }
  return true;
}

/** 样式配置项名称校验：非法 / 重复只提醒不阻断（草稿允许先存） */
function validateStyleConfigs(list: PropConfigItem[]): string[] {
  const warnings: string[] = [];
  const cssName = /^[a-z][a-zA-Z0-9]*$/;
  const bad = list.find(item => item?.name && !cssName.test(item.name));
  if (bad) {
    warnings.push(`样式配置项「${bad.name}」不是合法的 CSS 属性名（camelCase），该项不会在设计器生效`);
  }
  const names = list.map(item => item?.name).filter((name): name is string => !!name);
  const duplicated = names.find((name, index) => names.indexOf(name) !== index);
  if (duplicated) {
    warnings.push(`样式配置项「${duplicated}」重复，后一项会覆盖前一项`);
  }
  return warnings;
}

/** 编译当前编辑器中的双端源码（保存与预览共用；允许缺端，不可内容有误） */
async function compileAll(): Promise<{ pc?: OnlineArtifact; mobile?: OnlineArtifact }> {
  clearCompileError();
  const result: { pc?: OnlineArtifact; mobile?: OnlineArtifact } = {};
  if (form.sourcePc?.trim()) {
    try {
      result.pc = await compileOnlineSfc(form.sourcePc, form.code);
    } catch (e) {
      handleCompileError(e, "pc");
      throw e;
    }
  }
  if (form.sourceMobile?.trim()) {
    try {
      result.mobile = await compileOnlineSfc(form.sourceMobile, form.code);
    } catch (e) {
      handleCompileError(e, "mobile");
      throw e;
    }
  }
  return result;
}

/** 编译 + 保存草稿，返回组件 ID 与本轮产物 */
async function persistDraft(): Promise<{ id: string; artifacts: { pc?: OnlineArtifact; mobile?: OnlineArtifact } }> {
  const artifacts = await compileAll();
  const payload: OnlineComp = {
    id: form.id,
    code: form.code,
    name: form.name,
    icon: form.icon,
    groupName: form.groupName,
    description: form.description,
    meta: metaText.value,
    sourcePc: form.sourcePc,
    sourceMobile: form.sourceMobile,
    artifactPc: artifacts.pc ? JSON.stringify(artifacts.pc) : "",
    artifactMobile: artifacts.mobile ? JSON.stringify(artifacts.mobile) : "",
    compilerVersion: artifacts.pc?.compilerVersion ?? artifacts.mobile?.compilerVersion,
    enable: form.enable,
    sort: form.sort
  };
  let id = form.id;
  if (id) {
    await onlineCompApi().saveDraft(payload);
  } else {
    const res = await onlineCompApi().saveDraft(payload);
    id = res.data;
    form.id = id;
    form.status = "DRAFT";
    // 新增保存后切换为编辑态，刷新页面仍可继续编辑
    await router.replace(`/system/onlineComp/edit/${id}`);
    moveTabGuard(route.fullPath);
  }
  form.meta = metaText.value;
  form.artifactPc = payload.artifactPc;
  form.artifactMobile = payload.artifactMobile;
  form.compilerVersion = payload.compilerVersion;
  form.hasDraft = true;
  form.draftUpdateTime = new Date().toISOString();
  // 登记本地草稿产物，保证预览与最新编译结果一致
  if (artifacts.pc) setOnlineDraftArtifact(form.code, "pc", artifacts.pc);
  if (artifacts.mobile) setOnlineDraftArtifact(form.code, "mobile", artifacts.mobile);
  previewAvailable.value = true;
  previewKey.value += 1;
  takeBaseline();
  return { id: id as string, artifacts };
}

async function handleSaveDraft() {
  if (saving.value || publishing.value) return;
  if (!(await validateForm())) return;
  saving.value = true;
  try {
    await persistDraft();
    ElMessage.success("已保存草稿，发布后正式页面才会生效");
  } catch (e) {
    if (!(e instanceof OnlineCompileError)) {
      console.error(e);
    }
  } finally {
    saving.value = false;
  }
}

/** 发布前按平台校验：双端必须两端齐备，单端只校验本端 */
function assertPublishReady(): boolean {
  const mode = platformMode.value;
  const missing: string[] = [];
  if (mode !== "mobile" && !form.sourcePc?.trim()) missing.push("PC 端源码");
  if (mode !== "pc" && !form.sourceMobile?.trim()) missing.push("移动端源码");
  if (!missing.length) return true;
  const label = mode === "all" ? "双端" : mode === "pc" ? "PC 端" : "移动端";
  ElMessage.error(`${label}组件缺少${missing.join("、")}，请补齐后重新保存并发布`);
  activeSource.value = mode === "mobile" ? "mobile" : "pc";
  return false;
}

async function handlePublish() {
  if (publishing.value || saving.value) return;
  if (!(await validateForm())) return;
  if (!assertPublishReady()) return;
  publishing.value = true;
  try {
    await persistDraft();
    const res = await onlineCompApi().publish(form.id!);
    const publishedVersion = Number(res.data ?? 0);
    if (publishedVersion > 0) {
      form.status = "PUBLISHED";
      form.version = publishedVersion;
      form.latestVersion = Math.max(form.latestVersion ?? 0, publishedVersion);
      form.hasDraft = false;
      form.draftUpdateTime = undefined;
      // 生效平台随发布定版，作为后续平台变更的锁定基准
      form.platform = resolvePlatform(metaText.value, form.sourcePc, form.sourceMobile);
      ElMessage.success(`发布成功，当前版本 v${publishedVersion}，已对运行中的页面生效`);
    } else {
      ElMessage.info("内容未变化，无需发布");
    }
    takeBaseline();
    clearOnlineArtifactCache();
  } catch (e) {
    if (!(e instanceof OnlineCompileError)) {
      console.error(e);
    }
  } finally {
    publishing.value = false;
  }
}

/** 刷新预览：编译当前源码（不保存），登记为本地草稿产物后重挂载预览 */
async function handleRefreshPreview() {
  if (previewing.value) return;
  if (!form.code || !CODE_PATTERN.test(form.code)) {
    ElMessage.warning("请先填写合法的组件编码");
    return;
  }
  if (!form.sourcePc?.trim() && !form.sourceMobile?.trim()) {
    ElMessage.warning("请先编写至少一端源码");
    return;
  }
  previewing.value = true;
  try {
    const artifacts = await compileAll();
    if (artifacts.pc) setOnlineDraftArtifact(form.code, "pc", artifacts.pc);
    if (artifacts.mobile) setOnlineDraftArtifact(form.code, "mobile", artifacts.mobile);
    previewAvailable.value = true;
    previewKey.value += 1;
  } catch (e) {
    if (!(e instanceof OnlineCompileError)) {
      console.error(e);
    }
  } finally {
    previewing.value = false;
  }
}

async function loadDetail(id: string) {
  try {
    const res = await onlineCompApi().getById(id);
    const data = res.data;
    if (!data) {
      ElMessage.error("在线组件不存在");
      goBack();
      return;
    }
    compId.value = id;
    const hasDraft = Boolean(data.hasDraft);
    form.id = data.id || id;
    form.code = data.code;
    form.name = data.name;
    form.icon = data.icon || "";
    form.groupName = data.groupName || "";
    form.description = data.description || "";
    // 有草稿时优先载入草稿内容；无草稿回退到当前生效内容
    form.sourcePc = (hasDraft ? data.draftSourcePc : data.sourcePc) || "";
    form.sourceMobile = (hasDraft ? data.draftSourceMobile : data.sourceMobile) || "";
    form.artifactPc = data.artifactPc || "";
    form.artifactMobile = data.artifactMobile || "";
    form.compilerVersion = data.compilerVersion;
    form.status = data.status;
    form.version = data.version ?? 0;
    form.maxVersion = data.maxVersion ?? 0;
    form.latestVersion = data.latestVersion ?? Math.max(data.version ?? 0, data.maxVersion ?? 0);
    form.hasDraft = hasDraft;
    form.draftUpdateTime = data.draftUpdateTime;
    form.platform = data.platform;
    form.enable = data.enable ?? true;
    form.sort = data.sort ?? 10;
    metaText.value = (hasDraft ? data.draftMeta : data.meta) || data.meta || DEFAULT_META;
    form.meta = data.meta || metaText.value;
    previewAvailable.value = true;
    previewKey.value += 1;
    clearCompileError();
    takeBaseline();
  } catch (e) {
    console.error(e);
    ElMessageBox.alert("在线组件详情加载失败，请返回列表重试", "提示", { type: "error" });
  }
}

onMounted(() => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  registerTabGuard();
  if (compId.value) {
    void loadDetail(compId.value);
  } else {
    takeBaseline();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  tabsStore.removeBeforeCloseGuard(guardPath);
});

// keep-alive 下同一组件实例承载不同 id：路由 id 变化时重新加载
watch(
  () => route.params.id,
  id => {
    const next = typeof id === "string" ? id : "";
    if (!next || next === compId.value) return;
    compId.value = next;
    void loadDetail(next);
  }
);

onActivated(() => {
  const id = route.params.id as string | undefined;
  if (id && id !== compId.value) {
    compId.value = id;
    void loadDetail(id);
  }
});
</script>

<style scoped lang="scss">
.online-comp-edit {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  box-sizing: border-box;
  background: var(--el-bg-color-page);
}

.edit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  background: var(--el-bg-color);
  border-radius: 6px;
  flex-shrink: 0;

  .header-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .back-text {
    margin-left: 2px;
  }

  .title {
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    white-space: nowrap;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .action-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .action-divider {
    width: 1px;
    height: 20px;
    margin: 0 2px;
    background: var(--el-border-color-lighter);
  }

  .btn-text {
    margin-left: 4px;
  }

  .btn-tag {
    margin-left: 6px;
  }
}

.edit-meta {
  padding: 6px 12px 0;
  background: var(--el-bg-color);
  border-radius: 6px;
  flex-shrink: 0;

  :deep(.el-form-item) {
    margin-bottom: 8px;
    margin-right: 16px;
  }

  .code-tip {
    padding-bottom: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);

    code {
      padding: 1px 4px;
      border-radius: 3px;
      background: var(--el-fill-color-light);
      color: var(--el-color-primary);
    }
  }
}

.edit-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 8px;
  overflow: hidden;
}

.source-pane,
.preview-pane {
  flex: 1 1 50%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  border-radius: 6px;
  padding: 8px 12px;
}

.source-pane {
  overflow-y: auto;
}

.source-tabs {
  flex: 0 0 auto;

  :deep(.el-tabs__header) {
    margin: 0;
  }
}

.source-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  margin-bottom: 6px;
}

.source-toolbar__right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.meta-summary {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &.error {
    color: var(--el-color-danger);
  }
}

.monaco-wrap {
  flex: 1;
  min-height: 160px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
}

.editor-statusbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
  padding: 2px 8px;
  font-size: 12px;
  line-height: 20px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
}

.editor-statusbar__group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.status-server {
  color: var(--el-text-color-regular);
}

.status-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--el-text-color-placeholder);

  &.is-starting {
    background: var(--el-color-primary);
    animation: status-pulse 1.2s ease-in-out infinite;
  }

  &.is-ready {
    background: var(--el-color-success);
  }

  &.is-failed {
    background: var(--el-color-danger);
  }
}

@keyframes status-pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.35;
  }
}

.status-state.is-failed {
  color: var(--el-color-danger);
}

.status-sep {
  color: var(--el-text-color-placeholder);
}

.status-metrics {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  cursor: default;

  &.has-error {
    color: var(--el-color-danger);
  }

  :deep(svg) {
    vertical-align: -2px;
  }
}

.source-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;

  code {
    padding: 1px 4px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}

.preview-pane {
  .preview-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    flex-shrink: 0;
  }

  .preview-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .preview-device-fixed {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .compile-error {
    margin-bottom: 6px;
    padding: 8px 10px;
    border: 1px solid var(--el-color-danger-light-5);
    border-radius: 4px;
    background: var(--el-color-danger-light-9);
    flex-shrink: 0;

    .compile-error-title {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 13px;
      font-weight: 600;
      color: var(--el-color-danger);
    }

    .compile-error-body {
      margin-top: 6px;
      max-height: 120px;
      overflow: auto;
    }

    .compile-issue {
      display: flex;
      gap: 8px;
      padding: 3px 4px;
      border-radius: 3px;
      font-size: 12px;
      line-height: 1.5;
      color: var(--el-text-color-regular);
      cursor: pointer;

      &:hover {
        background: var(--el-color-danger-light-8);
      }
    }

    .issue-line {
      flex-shrink: 0;
      color: var(--el-color-danger);
    }

    .issue-message {
      word-break: break-all;
    }
  }

  .preview-stage {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 8px;
    border: 1px dashed var(--el-border-color);
    border-radius: 4px;
  }

  .preview-empty {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 13px;
    color: var(--el-text-color-placeholder);

    .el-icon {
      font-size: 28px;
      color: var(--el-text-color-placeholder);
    }
  }
}
</style>

<style lang="scss">
.platform-lock-tooltip {
  max-width: 320px;
  white-space: normal;
  line-height: 1.6;
}

.ai-entry-tooltip {
  max-width: 260px;
  white-space: normal;
  line-height: 1.6;
}

.online-example-dropdown {
  .example-panel {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 340px;
    padding: 10px 12px;
  }

  .example-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-width: 320px;
    padding: 6px;
    border-radius: 4px;
    cursor: pointer;

    &:hover {
      background: var(--el-fill-color-light);
    }
  }

  .example-name {
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  .example-desc {
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    white-space: normal;
  }
}
</style>
