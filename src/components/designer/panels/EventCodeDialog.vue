<template>
  <el-dialog
    v-model="visible"
    title="事件动作编辑器"
    width="70%"
    destroy-on-close
    draggable
    align-center
    :close-on-click-modal="false"
    class="event-code-dialog"
  >
    <div class="dialog-body">
      <!-- 左侧面板 -->
      <div class="left-panel">
        <!-- 提示信息区 -->
        <div class="hint-section">
          <div class="section-title">可用参数 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list">
            <!-- 事件回调参数（根据当前事件动态显示） -->
            <template v-if="eventParams && eventParams.length">
              <div v-for="param in eventParams" :key="param.name" class="hint-item">
                <code class="hint-code" @click="insertAtCursor(param.name)">{{ param.name }}</code>
                <span class="hint-type">{{ param.type }}</span>
                <span class="hint-desc">{{ param.description }}</span>
              </div>
            </template>
            <template v-else>
              <div class="hint-item hint-empty">该事件无回调参数</div>
            </template>
            <div class="hint-divider" />
            <div v-for="param in commonContextParams" :key="param.name" class="hint-item">
              <code class="hint-code" @click="insertAtCursor(param.name)">{{ param.name }}</code>
              <span class="hint-type">{{ param.type }}</span>
              <span class="hint-desc">{{ param.description }}</span>
            </div>
            <template v-if="rowContextParams.length">
              <div class="hint-divider" />
              <div class="hint-item hint-section-subtitle">动态行/卡片列表上下文</div>
              <div v-for="param in rowContextParams" :key="param.name" class="hint-item">
                <code class="hint-code" @click="insertAtCursor(param.name)">{{ param.name }}</code>
                <span class="hint-type">{{ param.type }}</span>
                <span class="hint-desc">{{ param.description }}</span>
              </div>
            </template>
          </div>

          <div class="section-title">组件操作 API <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">获取组件当前值</span>
              <code class="hint-code" @click="insertAtCursor('api.getValue()')"
                >api.getValue(<span class="code-params">id:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置组件值</span>
              <code class="hint-code" @click="insertAtCursor('api.setValue()')"
                >api.setValue(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">value:</span><span class="code-type">any</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置只读</span>
              <code class="hint-code" @click="insertAtCursor('api.setReadonly()')"
                >api.setReadonly(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">readonly:</span><span class="code-type">boolean</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置禁用</span>
              <code class="hint-code" @click="insertAtCursor('api.setDisabled()')"
                >api.setDisabled(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">disabled:</span><span class="code-type">boolean</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置显示/隐藏</span>
              <code class="hint-code" @click="insertAtCursor('api.setVisible()')"
                >api.setVisible(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">visible:</span><span class="code-type">boolean</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">设置加载状态</span>
              <code class="hint-code" @click="insertAtCursor('api.setLoading()')"
                >api.setLoading(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">loading:</span><span class="code-type">boolean</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">通用属性设置</span>
              <code class="hint-code" @click="insertAtCursor('api.setProp()')"
                >api.setProp(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">prop:</span><span class="code-type">string</span>,
                <span class="code-params">value:</span><span class="code-type">any</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">读取组件属性</span>
              <code class="hint-code" @click="insertAtCursor('api.getProp()')"
                >api.getProp(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">propName:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">获取组件schema</span>
              <code class="hint-code" @click="insertAtCursor('api.getSchema()')"
                >api.getSchema(<span class="code-params">id:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">调用组件暴露的方法</span>
              <code class="hint-code" @click="insertAtCursor('api.callMethod()')"
                >api.callMethod(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">method:</span><span class="code-type">string</span>, ...args)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">滚动定位到组件</span>
              <code class="hint-code" @click="insertAtCursor('api.scrollTo()')"
                >api.scrollTo(<span class="code-params">id:</span><span class="code-type">string</span>,
                <span class="code-params">options?:</span><span class="code-type">ScrollIntoViewOptions</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">延迟调用（setTimeout 内可使用 api）</span>
              <code class="hint-code" @click="insertAtCursor('setTimeout(() => {\n  \n}, 1000);')"
                >setTimeout(() =&gt; { api.xxx(); }, 1000)</code
              >
            </div>
          </div>

          <div class="hint-divider" />

          <div class="section-title">消息提示 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">普通消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message()')"
                >api.message(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">成功消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.success()')"
                >api.message.success(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">警告消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.warning()')"
                >api.message.warning(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">信息消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.info()')"
                >api.message.info(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">错误消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.error()')"
                >api.message.error(<span class="code-params">msg:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">关闭所有消息</span>
              <code class="hint-code" @click="insertAtCursor('api.message.closeAll()')">api.message.closeAll()</code>
            </div>
          </div>

          <div class="section-title">对话框 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">确认对话框（返回 Promise&lt;boolean&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.confirm()')"
                >api.dialog.confirm(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">输入对话框（返回 Promise&lt;string&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.prompt()')"
                >api.dialog.prompt(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">提示对话框（返回 Promise&lt;void&gt;）</span>
              <code class="hint-code" @click="insertAtCursor('api.dialog.alert()')"
                >api.dialog.alert(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
          </div>

          <div class="section-title">通知 <span class="section-hint">（点击插入）</span></div>
          <div class="hint-list hint-list-vertical">
            <div class="hint-item">
              <span class="hint-desc">普通通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify()')"
                >api.notify(<span class="code-params">options:</span><span class="code-type">object</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">成功通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.success()')"
                >api.notify.success(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">警告通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.warning()')"
                >api.notify.warning(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">信息通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.info()')"
                >api.notify.info(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">错误通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.error()')"
                >api.notify.error(<span class="code-params">msg:</span><span class="code-type">string</span>,
                <span class="code-params">title?:</span><span class="code-type">string</span>)</code
              >
            </div>
            <div class="hint-item">
              <span class="hint-desc">关闭所有通知</span>
              <code class="hint-code" @click="insertAtCursor('api.notify.closeAll()')">api.notify.closeAll()</code>
            </div>
          </div>

          <div class="hint-divider" />
          <div class="hint-item hint-warning">
            <span>⚠️ 如果目标组件已锁定（locked: true），set 类操作将被拦截并提示警告</span>
          </div>

          <div class="section-title">示例</div>
          <div class="code-example" v-html="highlightedExampleCode" />

          <div class="section-title" style="margin-top: 12px">callApi 说明</div>
          <div class="code-example" v-html="highlightedCallApiDoc" />

          <div class="section-title" style="margin-top: 12px">scrollTo 说明</div>
          <div class="code-example" v-html="highlightedScrollToDoc" />
        </div>

        <!-- 组件树 -->
        <div class="tree-section">
          <div class="section-title">组件列表</div>
          <el-scrollbar class="tree-scroll">
            <el-tree :data="componentTreeData" node-key="id" :props="treeProps" default-expand-all :expand-on-click-node="false">
              <template #default="{ data }">
                <span
                  class="tree-node"
                  :class="{ 'is-highlighted': highlightedTreeNodeId === data.id }"
                  @mouseenter="onTreeNodeHoverEnter(data)"
                  @mouseleave="onTreeNodeHoverLeave()"
                >
                  <el-tooltip placement="right" :show-after="400" :teleported="true">
                    <template #content>
                      <div v-if="getTooltipInfo(data.type).label">{{ getTooltipInfo(data.type).label }}</div>
                      <div>实例: {{ data.label || data.type }} | 类型: {{ data.type }} | ID: {{ data.id }}</div>
                      <div v-if="data.field">实例字段名: {{ data.field }}</div>
                      <div v-if="data.hidden">实例状态: 已隐藏</div>
                      <template v-if="getTooltipInfo(data.type).methods.length > 0">
                        <div style="margin-top: 4px; border-top: 1px solid rgba(255, 255, 255, 0.3); padding-top: 4px">
                          <div style="font-weight: bold">导出函数：</div>
                          <div v-for="m in getTooltipInfo(data.type).methods" :key="m.name">
                            {{ m.name }}({{
                              (m.params || [])
                                .map(
                                  (p: { name: any; type: any; optional?: boolean }) =>
                                    `${p.name}${p.optional ? "?" : ""}: ${p.type}`
                                )
                                .join(", ")
                            }})
                            <span v-if="m.returns"> → {{ m.returns }}</span>
                            <span v-if="m.description" style="opacity: 0.7"> — {{ m.description }}</span>
                          </div>
                        </div>
                      </template>
                    </template>
                    <span class="node-label" :class="{ 'is-hidden': data.hidden }">{{ data.label || data.type }}</span>
                  </el-tooltip>
                  <span class="node-id">{{ data.id }}</span>
                  <span v-if="data.field" class="node-field">{{ data.field }}</span>
                  <span class="node-actions">
                    <el-tooltip effect="dark" content="插入组件ID" placement="top" :enterable="false">
                      <el-button text class="insert-btn" @click.stop="insertIdAtCursor(data.id)">
                        <Icon icon="carbon:container-image-push" width="18" />
                      </el-button>
                    </el-tooltip>
                    <el-tooltip effect="dark" content="复制组件ID" placement="top" :enterable="false">
                      <el-button text class="copy-btn" @click.stop="copyId(data.id)">
                        <Icon icon="mdi:content-copy" width="14" />
                      </el-button>
                    </el-tooltip>
                  </span>
                </span>
              </template>
            </el-tree>
          </el-scrollbar>
        </div>
      </div>

      <!-- 右侧编辑器 -->
      <div class="right-panel">
        <MonacoEditor
          ref="monacoRef"
          v-model="codeContent"
          language="javascript"
          height="100%"
          :minimap="false"
          :completion-provider="completionProvider"
          :hover-provider="hoverProvider"
          @editor-ready="onEditorReady"
        />
      </div>
    </div>

    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed } from "vue";
import { ElMessage } from "element-plus";
import * as monaco from "@/components/MonacoEditor/monaco";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { CompletionProviderConfig, HoverProviderConfig } from "@/components/MonacoEditor/index.vue";
import { useDesigner } from "../hooks/useDesigner";
import { COMMON_EVENT_CONTEXT_PARAMS, type EventContextParamDef } from "../hooks/eventContext";
import { componentRegistry } from "../components/registry";
import { flattenComponentList, buildComponentTreeData, type ComponentTreeNode } from "../utils/componentTree";
import { provideApiCompletion } from "../utils/codeCompletion";
import { useComponentCodeHighlight, isWordInString } from "../hooks/useComponentCodeHighlight";
import { highlightCode } from "@/utils/codeHighlight";
import { Icon } from "@iconify/vue/dist/offline";

defineOptions({ name: "EventCodeDialog" });

const visible = defineModel<boolean>("visible", { default: false });

const props = defineProps<{
  /** 初始代码内容 */
  initialCode?: string;
  /** 当前事件的参数配置 */
  eventParams?: Array<{ name: string; type: string; description: string }>;
  /**
   * 本次事件实际可用的上下文参数。
   * 由调用方按事件能力传入，与运行时注入同源（见 hooks/eventContext.ts）；不传时按通用参数展示。
   */
  contextParams?: EventContextParamDef[];
}>();

const emit = defineEmits<{
  confirm: [code: string];
}>();

const designerStore = useDesigner();

/** 本次事件可用的上下文参数（左侧说明、代码补全、点击插入共用同一份定义） */
const contextParamDefs = computed<EventContextParamDef[]>(() => props.contextParams ?? COMMON_EVENT_CONTEXT_PARAMS);
/** 通用上下文参数 */
const commonContextParams = computed(() => contextParamDefs.value.filter(param => param.group === "common"));
/** 动态行上下文参数（为空时不展示该分组） */
const rowContextParams = computed(() => contextParamDefs.value.filter(param => param.group === "row"));

/** 预计算组件 tooltip 信息（按 type 缓存，避免模板中重复查询 registry） */
const componentTooltipInfo = computed(() => {
  const map = new Map<string, { label: string; methods: any[] }>();
  const types = new Set(flattenComponentList(designerStore.pageSchema.components, true).map(c => c.type));
  const device = designerStore.device;
  for (const type of types) {
    const config = componentRegistry.get(type, device);
    // 按当前设备过滤：仅展示当前平台渲染器真实暴露的方法（method.platform 不填默认两端可用）
    const methods = (config?.methods || []).filter((m: any) => !m.platform || m.platform.includes(device));
    map.set(type, {
      label: config?.label || "",
      methods
    });
  }
  return map;
});

/** 获取组件 tooltip 信息 */
function getTooltipInfo(type: string) {
  return componentTooltipInfo.value.get(type) || { label: "", methods: [] };
}

// 编辑器内容
const codeContent = ref("");

// MonacoEditor 组件引用
const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);

// ============================================================
// 动态示例代码（根据当前事件参数生成）
// ============================================================
const exampleCode = computed(() => {
  const lines: string[] = [];
  const params = props.eventParams || [];

  // 动态行/卡片列表行内数据联动示例
  if (rowContextParams.value.length > 0) {
    lines.push(`// 行内字段间数据联动`);
    lines.push(`row.total = row.price * row.quantity;`);
    lines.push(`console.log("行索引:", rowIndex, "字段:", field);`);
    lines.push(``);
  }

  // 根据事件参数生成 console.log 示例
  if (params.length > 0) {
    const paramNames = params.map(p => p.name);
    lines.push(`console.log(${paramNames.join(", ")});`);
  }

  // 添加 API 操作示例
  lines.push(`// 通过 api 操作其他组件`);
  lines.push(`api.setDisabled("btn_submit", true);`);
  lines.push(`api.setLoading("btn_submit", true);`);
  lines.push(`api.setProp("btn_submit", "size", "large"); // 通用属性设置`);
  lines.push(`api.callMethod("video1", "play"); // 播放视频`);
  lines.push(`api.callMethod("chart1", "setData", { seriesData: [1,2,3] }); // 设置图表数据`);
  lines.push(`api.scrollTo("input1", { behavior: "smooth", block: "center" }); // 滚动定位到组件`);
  lines.push(`// 通过 callApi 调用已定义的接口`);
  lines.push(`// 第二个参数可选，将传递给 executeApi 的 params`);
  lines.push(`// 对于配置类型接口（开启 paramsAsBody）：params 作为请求体`);
  lines.push(`// 对于代码类型接口：params 可在代码中通过 params 变量访问`);
  lines.push(`const result = await callApi("api_xxxx", { page: 1, size: 25 });`);
  lines.push(`console.log(result);`);

  return lines.join("\n");
});

/** WebStorm IntelliJ Light 风格的 JavaScript 语法高亮 */
const highlightedExampleCode = computed(() => highlightCode(exampleCode.value, "js"));

/** callApi 使用说明（高亮） */
const callApiDoc = `// callApi(apiId: string, params?: any) => Promise<any>
//
// 参数：
//   apiId  - 接口管理中定义的接口 ID
//   params - 可选，传递给接口的额外参数
//
// 配置类型接口（未开启 paramsAsBody）：
//   params 不影响请求体，仅用于缓存键
//
// 配置类型接口（开启 paramsAsBody）：
//   params 将直接作为 POST/PUT 请求体
//
// 代码类型接口：
//   params 可在代码中通过 params 变量访问
//
// 示例：
const res = await callApi("api_xxxx");
const res2 = await callApi("api_xxxx", {
  pageNum: 1,
  pageSize: 25,
  keyword: formData.searchKey
});`;

const highlightedCallApiDoc = computed(() => highlightCode(callApiDoc, "js"));

/** api.scrollTo 使用说明（高亮） */
const scrollToDoc = `// api.scrollTo(id: string, options?: ScrollIntoViewOptions)
//
// 滚动页面使组件可见
//
// 参数：
//   id      - 组件ID；动态行/卡片列表/循环容器内的重复组件
//             使用复合键 \${容器ID}_\${行索引}_\${组件ID}（行索引从 0 开始）
//   options - 可选，滚动行为，不传等同 scrollIntoView(true)（滚到元素顶部）
//             block    垂直对齐：start / center / end / nearest
//             behavior 滚动方式：auto / instant / smooth
//             inline   水平对齐：start / center / end / nearest
//
// 示例：
api.scrollTo("input1"); // 滚动到组件顶部
api.scrollTo("input1", { behavior: "smooth", block: "center" }); // 平滑滚动并居中
api.scrollTo("rows1_2_input1"); // 滚动到动态行rows1第3行(索引2)中的组件`;

const highlightedScrollToDoc = computed(() => highlightCode(scrollToDoc, "js"));

// ============================================================
// 组件数据构建（共享工具：utils/componentTree.ts）
// ============================================================

// 扁平化组件列表（computed 保持响应式）
const components = computed(() => flattenComponentList(designerStore.pageSchema.components));

// 组件树数据（递归构建，含标签/头部/底部子组件）
const componentTreeData = computed<ComponentTreeNode[]>(() => buildComponentTreeData(designerStore.pageSchema.components));

// el-tree 属性配置
const treeProps = {
  children: "children",
  label: "label"
};

// ============================================================
// Monaco Provider：自动补全
// ============================================================

const completionProvider = computed<CompletionProviderConfig>(() => ({
  triggerCharacters: ['"', "'", "(", "."],
  provideCompletionItems: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const lineContent = model.getLineContent(position.lineNumber);
    const textBefore = lineContent.substring(0, position.column - 1);

    // 1. api 相关提示统一由共享模块处理（方法列表 / message、dialog、notify 子方法 /
    //    callMethod 第二参数组件方法 / api.xxx( 第一参数组件 ID）
    const apiCompletion = provideApiCompletion(textBefore, model, position, components.value, {
      device: designerStore.device
    });
    if (apiCompletion) return apiCompletion;

    // 2. 检查是否在 callApi( 的第一个参数位置 → 提示接口 ID 列表
    const callApiMatch = textBefore.match(/callApi\(\s*(["'][^"']*)?$/);
    if (callApiMatch) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn
      };
      const hasQuote = /["']/.test(textBefore.slice(textBefore.lastIndexOf("(") + 1));
      const apis = designerStore.pageSchema.apis || [];
      return {
        suggestions: apis.map((apiDef, idx) => {
          const insertText = hasQuote ? apiDef.id : `"${apiDef.id}"`;
          const typeLabel = apiDef.type === "config" ? "配置" : "代码";
          return {
            label: `${apiDef.name} (${apiDef.id})`,
            kind: monaco.languages.CompletionItemKind.Value,
            insertText,
            detail: `${typeLabel} | ID: ${apiDef.id}`,
            documentation: {
              value: [
                `**${apiDef.name}**`,
                ``,
                `类型: \`${typeLabel}\``,
                ``,
                `ID: \`${apiDef.id}\``,
                apiDef.type === "config" && apiDef.url
                  ? `\n请求: \`${(apiDef.method || "get").toUpperCase()} ${apiDef.url}\``
                  : "",
                apiDef.type === "config" && apiDef.contentType ? `\n请求类型: \`${apiDef.contentType}\`` : ""
              ].join("\n")
            },
            sortText: String(idx),
            range
          };
        })
      };
    }

    // 3. 普通代码位置 → 提示可用参数（fallback）
    const word = model.getWordUntilPosition(position);
    const range = {
      startLineNumber: position.lineNumber,
      startColumn: word.startColumn,
      endLineNumber: position.lineNumber,
      endColumn: word.endColumn
    };

    // 动态生成事件参数的补全项
    const eventParamSuggestions = (props.eventParams || []).map((param, idx) => ({
      label: param.name,
      kind: monaco.languages.CompletionItemKind.Variable,
      insertText: param.name,
      detail: param.description,
      documentation: { value: `**${param.name}** — ${param.description}\n\n类型: \`${param.type}\`` },
      sortText: String(idx),
      range
    }));

    // 上下文参数补全项：与左侧说明、运行时注入同源（eventContext 单一定义）
    const contextParamSuggestions = contextParamDefs.value.map((param, idx) => {
      const isCallApi = param.name === "callApi";
      return {
        label: param.name,
        kind: isCallApi
          ? monaco.languages.CompletionItemKind.Function
          : monaco.languages.CompletionItemKind.Variable,
        insertText: isCallApi ? "callApi(${1})" : param.name,
        insertTextRules: isCallApi ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
        detail: param.description,
        documentation: { value: param.documentation },
        sortText: String(eventParamSuggestions.length + idx),
        range
      };
    });

    return {
      suggestions: [...eventParamSuggestions, ...contextParamSuggestions]
    };
  }
}));

// ============================================================
// Monaco Provider：悬停提示
// ============================================================

const hoverProvider = computed<HoverProviderConfig>(() => ({
  provideHover: (model: monaco.editor.ITextModel, position: monaco.Position) => {
    const word = model.getWordAtPosition(position);
    if (!word) return null;

    const lineContent = model.getLineContent(position.lineNumber);
    const inString = isWordInString(lineContent, word);
    if (!inString) return null;

    // 优先匹配组件 ID
    const comp = components.value.find(c => c.id === word.word);
    if (comp) {
      return {
        range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
        contents: [
          { value: `**${comp.label}**` },
          { value: `类型: \`${comp.type}\`` },
          { value: `ID: \`${comp.id}\`` },
          ...(comp.field ? [{ value: `字段名: \`${comp.field}\`` }] : [])
        ]
      };
    }

    // 匹配接口 ID（callApi 参数）
    const apis = designerStore.pageSchema.apis || [];
    const apiDef = apis.find(a => a.id === word.word);
    if (apiDef) {
      const typeLabel = apiDef.type === "config" ? "配置" : "代码";
      const contents: { value: string }[] = [
        { value: `**${apiDef.name}**` },
        { value: `类型: \`${typeLabel}\`` },
        { value: `ID: \`${apiDef.id}\`` }
      ];
      if (apiDef.type === "config") {
        if (apiDef.url) contents.push({ value: `请求: \`${(apiDef.method || "get").toUpperCase()} ${apiDef.url}\`` });
        if (apiDef.contentType) contents.push({ value: `请求类型: \`${apiDef.contentType}\`` });
      }
      if (apiDef.type === "code") {
        contents.push({ value: `*代码类型接口*` });
      }
      return {
        range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
        contents
      };
    }

    return null;
  }
}));

// ============================================================
// 代码校验
// ============================================================

interface CodeError {
  message: string;
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

/** AsyncFunction 构造器，用于校验用户代码是否支持 await */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/** 校验代码，返回错误列表 */
function validateCode(code: string): CodeError[] {
  const errors: CodeError[] = [];

  // 1. 语法检查
  try {
    new AsyncFunction(
      "value",
      "formData",
      "componentId",
      "containerComponentId",
      "api",
      "callApi",
      "rows",
      "row",
      "rowIndex",
      "field",
      code
    );
  } catch (e: unknown) {
    if (e instanceof SyntaxError) {
      const match = e.message.match(/\((\d+):(\d+)\)/);
      if (match) {
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: parseInt(match[1]),
          startCol: parseInt(match[2]),
          endLine: parseInt(match[1]),
          endCol: parseInt(match[2]) + 1
        });
      } else {
        errors.push({
          message: `语法错误: ${e.message}`,
          startLine: 1,
          startCol: 1,
          endLine: 1,
          endCol: 2
        });
      }
    }
  }

  // 2. 禁止重定义保留参数（含当前事件自身的回调参数：重定义会遮蔽运行时实参）
  const reservedParams = [
    "value",
    "formData",
    "componentId",
    "containerComponentId",
    "api",
    "callApi",
    "rows",
    "row",
    "rowIndex",
    "field",
    ...(props.eventParams ?? []).map(param => param.name)
  ];
  const lines = code.split("\n");

  lines.forEach((line, lineIndex) => {
    const redefinePattern = /\b(var|let|const|function)\s+([\w$]+)/g;
    for (const match of line.matchAll(redefinePattern)) {
      const varName = match[2];
      if (reservedParams.includes(varName)) {
        errors.push({
          message: `"${varName}" 是保留参数名，不能重新定义`,
          startLine: lineIndex + 1,
          startCol: (match.index ?? 0) + 1,
          endLine: lineIndex + 1,
          endCol: (match.index ?? 0) + match[0].length + 1
        });
      }
    }
  });

  // 3. 不允许使用的全局对象（沙箱限制提示）
  /*const forbiddenGlobals = ["document", "window", "eval"];
  lines.forEach((line, lineIndex) => {
    for (const name of forbiddenGlobals) {
      const pattern = new RegExp(`\\b${name}\\b`, "g");
      for (const match of line.matchAll(pattern)) {
        errors.push({
          message: `不允许使用 "${name}"（沙箱环境限制）`,
          startLine: lineIndex + 1,
          startCol: (match.index ?? 0) + 1,
          endLine: lineIndex + 1,
          endCol: (match.index ?? 0) + name.length + 1
        });
      }
    }
  });*/

  return errors;
}

/** 在编辑器中显示错误标记 */
function showErrorsInEditor(errors: CodeError[]) {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;

  const markers: monaco.editor.IMarkerData[] = errors.map(err => ({
    severity: monaco.MarkerSeverity.Error,
    message: err.message,
    startLineNumber: err.startLine,
    startColumn: err.startCol,
    endLineNumber: err.endLine,
    endColumn: err.endCol
  }));

  monaco.editor.setModelMarkers(model, "event-code-validator", markers);
}

/** 清除编辑器中的错误标记 */
function clearErrors() {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const model = editor.getModel();
  if (!model) return;
  monaco.editor.setModelMarkers(model, "event-code-validator", []);
}

// ============================================================
// 功能 3/4：组件树 ↔ 代码双向高亮联动（共享 composable）
// ============================================================

const {
  highlightedTreeNodeId,
  setupCursorListener,
  onTreeNodeHoverEnter,
  onTreeNodeHoverLeave,
  insertIdAtCursor,
  resetHighlight
} = useComponentCodeHighlight(() => monacoRef.value?.getEditor() ?? null, components);

/** MonacoEditor 编辑器创建完成回调：挂载光标监听（对话框为 destroy-on-close 惰性渲染，
 * 不能在 watch(visible) 中按固定时序取实例，否则取到 null 导致监听器永远未挂载） */
function onEditorReady(editor: monaco.editor.IStandaloneCodeEditor) {
  setupCursorListener(editor);
}

// ============================================================
// 对话框生命周期
// ============================================================

// 打开对话框时初始化代码内容（光标监听由 editorReady 回调挂载，不依赖时序）
watch(visible, async val => {
  if (val) {
    codeContent.value = props.initialCode || "";
    // 清除之前的错误标记
    clearErrors();
  } else {
    // 对话框关闭时清理状态
    resetHighlight();
    clearErrors();
  }
});

// 实时校验代码（debounce 500ms）
let validateTimer: ReturnType<typeof setTimeout> | null = null;

watch(codeContent, newCode => {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = setTimeout(() => {
    if (!newCode.trim()) {
      clearErrors();
      return;
    }
    const errors = validateCode(newCode);
    showErrorsInEditor(errors);
  }, 500);
});

/** 复制组件 ID 到剪贴板 */
async function copyId(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    ElMessage.success("已复制组件 ID: " + id);
  } catch {
    ElMessage.error("复制失败");
  }
}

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

/** 取消 */
function handleCancel() {
  visible.value = false;
}

/** 确定 */
function handleConfirm() {
  const errors = validateCode(codeContent.value);
  if (errors.length > 0) {
    showErrorsInEditor(errors);
    ElMessage.warning(`代码存在 ${errors.length} 个错误，请修正后再保存`);
    return;
  }
  clearErrors();
  emit("confirm", codeContent.value);
  visible.value = false;
}
</script>

<style scoped lang="scss">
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
  border-bottom: 1px solid #ebeef5;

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

  .hint-empty {
    color: #909399;
    font-size: 13px;
    font-style: italic;
    padding: 4px 0;
  }

  .hint-warning {
    color: #e6a23c;
    font-size: 12px;
    padding: 4px 0;
    font-style: italic;
  }

  .hint-section-subtitle {
    color: #409eff;
    font-size: 12px;
    font-weight: 600;
    margin-top: 2px;
    margin-bottom: 4px;
  }

  .hint-divider {
    height: 1px;
    background: #ebeef5;
    margin: 8px 0;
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

.tree-section {
  height: 400px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    padding: 8px 12px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;
  }

  .tree-scroll {
    flex: 1;
    overflow: auto;

    :deep(.el-scrollbar__wrap) {
      overflow-x: auto;
    }
  }

  :deep(.el-tree) {
    background: transparent;
    padding: 4px 0;
    min-width: 100%;
    display: inline-block;

    .el-tree-node__content {
      height: 28px;
      padding-right: 8px;
    }
  }

  :deep(.el-scrollbar__view) {
    min-width: 100%;
    display: inline-block;
  }
}

.tree-node {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  cursor: pointer;
  border-radius: 3px;
  transition: background 0.15s;
  box-sizing: border-box;

  &.is-highlighted {
    background: var(--el-color-primary-light-7, #d9ecff);
  }

  &:hover {
    background: var(--el-color-primary-light-8, #ecf5ff);
  }

  .node-label {
    color: #303133;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 1;
    min-width: 0;

    &.is-hidden {
      opacity: 0.45;
      text-decoration: line-through;
    }
  }

  .node-id {
    color: #a8abb2;
    font-size: 11px;
    font-family: "Consolas", monospace;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .node-field {
    color: #67c23a;
    font-size: 11px;
    font-family: "Consolas", monospace;
    flex-shrink: 0;
    white-space: nowrap;
    background: rgba(103, 194, 58, 0.1);
    padding: 0 3px;
    border-radius: 2px;
  }

  .node-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;

    .insert-btn,
    .copy-btn {
      padding: 2px;
      min-height: auto;
      color: #909399;
      opacity: 0;
      transition:
        opacity 0.2s,
        color 0.2s;
      margin-left: 10px;
      &:hover {
        color: #409eff;
      }
    }
  }

  &:hover .node-actions .insert-btn,
  &:hover .node-actions .copy-btn {
    opacity: 1;
  }
}

.right-panel {
  flex: 1;
  min-width: 0;
  display: flex;

  :deep(.editorContainer) {
    flex: 1;
    height: 100% !important;
  }
}
.code-params {
  color: #909090;
}
.code-type {
  color: #ff8c00;
}
</style>

<!-- 对话框高度控制（需要穿透 scoped 修改 el-dialog 内部结构），总高恒为 94vh，配合 align-center 垂直居中且不产生滚动条 -->
<style lang="scss">
.event-code-dialog {
  display: flex;
  flex-direction: column;
  height: 94vh;

  .el-dialog__header,
  .el-dialog__footer {
    flex-shrink: 0;
  }

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
