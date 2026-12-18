/**
 * vue-sfc 智能补全
 * <p>语言级、模块级幂等注册（不放 MonacoEditor 的 completionProvider，避免双实例重复候选）：</p>
 * <ul>
 *   <li>template：组件标签（来自可用组件清单）、指令/修饰符、标签属性（精选属性 + 常用绑定）</li>
 *   <li>script：Vue API 静态清单与 @open-loom.com/sdk 成员</li>
 * </ul>
 * <p>PC / 移动端切换时通过 {@link setOnlineCompletionPlatform} 过滤平台专属组件。</p>
 */

import * as monaco from "@/components/MonacoEditor/monaco";
import { COMPONENT_CATALOG, getCatalogProps } from "../componentsCatalog";
import { ONLINE_VUE_LANGUAGE_ID, VUE_SFC_LANGUAGE_ID } from "./vueSfcLanguage";
import { ensureOnlineCompDts } from "./onlineCompDts";
import { provideScriptCompletions, provideScriptHover } from "./vueSfcScriptService";
import { isOnlineVolarReady } from "./volar/volarClient";
import type { PlatformType } from "../../types";

let providerRegistered = false;
let platformFilter: PlatformType = "pc";

/** 设置补全平台（编辑页 PC / 移动端 tab 切换时调用） */
export function setOnlineCompletionPlatform(next: PlatformType): void {
  platformFilter = next;
}

/** Vue API 静态补全（单测会断言全部存在于 vue 的导出中） */
export const VUE_API_SNIPPETS: Array<{ label: string; insertText: string; detail: string }> = [
  { label: "ref", insertText: "ref($0)", detail: "创建响应式引用" },
  { label: "shallowRef", insertText: "shallowRef($0)", detail: "创建浅层响应式引用" },
  { label: "reactive", insertText: "reactive({ $0 })", detail: "创建响应式对象" },
  { label: "readonly", insertText: "readonly($0)", detail: "创建只读代理" },
  { label: "computed", insertText: "computed(() => $0)", detail: "创建计算属性" },
  { label: "watch", insertText: "watch($0, value => { $1 })", detail: "侦听响应式数据" },
  { label: "watchEffect", insertText: "watchEffect(() => { $0 })", detail: "自动追踪依赖的副作用" },
  { label: "onMounted", insertText: "onMounted(() => { $0 })", detail: "挂载完成回调" },
  { label: "onBeforeUnmount", insertText: "onBeforeUnmount(() => { $0 })", detail: "卸载前回调" },
  { label: "nextTick", insertText: "nextTick(() => { $0 })", detail: "DOM 更新后执行" },
  { label: "defineProps", insertText: "defineProps({ $0 })", detail: "声明组件 props" },
  { label: "defineEmits", insertText: "defineEmits([$0])", detail: "声明组件事件" },
  { label: "defineExpose", insertText: "defineExpose({ $0 })", detail: "暴露组件方法/属性" },
  { label: "toRef", insertText: "toRef($0, $1)", detail: "把响应式对象的属性转为 ref" },
  { label: "toRefs", insertText: "toRefs($0)", detail: "把响应式对象转为 ref 集合" },
  { label: "unref", insertText: "unref($0)", detail: "读取 ref 的值" },
  { label: "isRef", insertText: "isRef($0)", detail: "判断是否为 ref" },
  { label: "provide", insertText: "provide($0, $1)", detail: "向后代提供依赖" },
  { label: "inject", insertText: "inject($0)", detail: "注入祖先提供的依赖" },
  { label: "markRaw", insertText: "markRaw($0)", detail: "标记对象不做响应式转换" }
];

/** @open-loom.com/sdk 成员补全（以 sdk.ts 的实际导出为准） */
const SDK_MEMBERS: Array<{ label: string; insertText: string; detail: string }> = [
  { label: "http.get", insertText: 'http.get("$0")', detail: "平台 HTTP GET（返回 ResultData）" },
  { label: "http.post", insertText: 'http.post("$0", {})', detail: "平台 HTTP POST（返回 ResultData）" },
  { label: "http.put", insertText: 'http.put("$0", {})', detail: "平台 HTTP PUT（返回 ResultData）" },
  { label: "http.delete", insertText: 'http.delete("$0")', detail: "平台 HTTP DELETE（返回 ResultData）" },
  { label: "http.download", insertText: 'http.download("$0")', detail: "下载二进制数据（返回 BlobPart）" },
  { label: "perm.row", insertText: "perm.row($0)", detail: "读取行权限 { create, update, delete }" },
  { label: "perm.canCreateRow", insertText: "perm.canCreateRow($0)", detail: "是否可新增/复制行" },
  { label: "perm.canDeleteRow", insertText: "perm.canDeleteRow($0)", detail: "是否可删除行" },
  { label: "perm.isRowLocked", insertText: "perm.isRowLocked($0, row)", detail: "已保存行是否锁定" },
  { label: "perm.isColumnWritable", insertText: "perm.isColumnWritable($0, field)", detail: "列是否可写" },
  { label: "perm.isColumnHidden", insertText: "perm.isColumnHidden($0, field)", detail: "列是否隐藏" },
  { label: "ui.success", insertText: 'ui.success("$0")', detail: "成功提示（自动适配 PC/移动端）" },
  { label: "ui.error", insertText: 'ui.error("$0")', detail: "错误提示" },
  { label: "ui.warning", insertText: 'ui.warning("$0")', detail: "警告提示" },
  { label: "ui.info", insertText: 'ui.info("$0")', detail: "信息提示" },
  { label: "ui.confirm", insertText: 'ui.confirm("$0")', detail: "确认框（返回 Promise）" },
  { label: "ui.notify", insertText: 'ui.notify("success", "$0")', detail: "通知（类型/内容/标题/时长）" },
  { label: "biz.query", insertText: "biz.query({ modelId, pageNum: 1, pageSize: 20 })", detail: "业务数据分页查询（filters/orders 白名单校验）" },
  { label: "biz.detail", insertText: "biz.detail({ modelId, id })", detail: "业务数据详情（含子表行）" },
  { label: "biz.save", insertText: "biz.save({ modelId, data, startFlow })", detail: "新增业务数据并发起工作流" },
  { label: "biz.edit", insertText: "biz.edit({ modelId, dataId, workflowId, data })", detail: "流程编辑提交（审批通过后生效）" },
  { label: "biz.remove", insertText: "biz.remove({ modelId, dataId, workflowId })", detail: "删除流程提交（审批通过后删除）" },
  { label: "biz.saveDraft", insertText: "biz.saveDraft({ businessId, workflowId, data })", detail: "保存发起草稿（不写业务主表）" },
  { label: "biz.options", insertText: "biz.options({ modelId, field })", detail: "字段库内去重值（下拉候选）" },
  { label: "biz.lookup", insertText: "biz.lookup({ planId, keyword })", detail: "选择器查询（LOOKUP 查询方案）" },
  { label: "biz.changes", insertText: "biz.changes({ modelId, dataId })", detail: "业务数据变更记录分页" },
  { label: "biz.startForm", insertText: "biz.startForm({ businessId })", detail: "发起表单（视图结构与模型字段）" },
  { label: "biz.viewSchema", insertText: "biz.viewSchema({ businessId, code })", detail: "运行态视图 schema" },
  { label: "file.upload", insertText: 'file.upload(file, { context: $0 })', detail: "上传文件，返回文件 ID" },
  { label: "file.remove", insertText: "file.remove(fileId, { context: $0 })", detail: "删除文件" },
  { label: "file.url", insertText: "file.url(rawUrl, $0)", detail: "附件预览/下载地址（自动追加上下文）" },
  { label: "flow.taskPage", insertText: "flow.taskPage({ state: \"PENDING\", pageNum: 1, pageSize: 20 })", detail: "我的待办/已办分页" },
  { label: "flow.ccPage", insertText: "flow.ccPage({ pageNum: 1, pageSize: 20 })", detail: "抄送事宜分页" },
  { label: "flow.taskForm", insertText: "flow.taskForm({ taskId })", detail: "任务处理表单（表单+权限+进度+意见）" },
  { label: "flow.instanceDetail", insertText: "flow.instanceDetail({ instanceId })", detail: "实例详情表单（只读）" },
  { label: "flow.instancePage", insertText: "flow.instancePage({ pageNum: 1, pageSize: 20 })", detail: "我发起的实例分页" },
  { label: "flow.instanceByData", insertText: "flow.instanceByData({ modelId, dataId })", detail: "业务数据最新实例摘要" },
  { label: "flow.instanceListByData", insertText: "flow.instanceListByData({ modelId, dataId })", detail: "业务数据全部实例列表" },
  { label: "flow.progress", insertText: "flow.progress({ instanceId })", detail: "流程进度（节点状态）" },
  { label: "flow.recordPage", insertText: "flow.recordPage({ instanceId })", detail: "处理意见/操作记录分页" },
  { label: "flow.workflowOptions", insertText: "flow.workflowOptions({ businessId })", detail: "业务下的工作流下拉选项" },
  { label: "flow.approve", insertText: "flow.approve({ taskId, instanceId, data })", detail: "批准（保存并推进流程）" },
  { label: "flow.reject", insertText: "flow.reject({ taskId, instanceId, comment })", detail: "退回" },
  { label: "flow.transfer", insertText: "flow.transfer({ taskId, instanceId, assigneeIds })", detail: "转办（单人）" },
  { label: "flow.addSign", insertText: "flow.addSign({ taskId, instanceId, assigneeIds })", detail: "加签（会签多人）" },
  { label: "flow.cc", insertText: "flow.cc({ taskId, instanceId, assigneeIds })", detail: "抄送（多人）" },
  { label: "flow.save", insertText: "flow.save({ taskId, instanceId, data })", detail: "保存表单（不推进流程）" },
  { label: "flow.void", insertText: "flow.void({ taskId, instanceId, comment })", detail: "作废（实例终止）" },
  { label: "flow.submit", insertText: "flow.submit({ taskId, instanceId, data })", detail: "重提交（被退回后重新提交）" },
  { label: "flow.cancelDraft", insertText: "flow.cancelDraft({ taskId, instanceId })", detail: "删除开始节点任务对应实例" },
  { label: "flow.probePrevAssignees", insertText: "flow.probePrevAssignees({ $0 })", detail: "探测下一节点人员" },
  { label: "flow.triggerEvent", insertText: "flow.triggerEvent({ eventName, instanceId })", detail: "触发等待事件" },
  { label: "ai.chatStream", insertText: "ai.chatStream({ appId, content }, { onDelta, onDone, onError })", detail: "AI 流式问答（返回 { done, stop }）" }
];

/** 指令补全 */
const DIRECTIVES: Array<{ label: string; insertText: string; detail: string }> = [
  { label: "v-if", insertText: 'v-if="$0"', detail: "条件渲染" },
  { label: "v-else-if", insertText: 'v-else-if="$0"', detail: "条件分支" },
  { label: "v-else", insertText: "v-else", detail: "条件兜底分支" },
  { label: "v-for", insertText: 'v-for="item in $0"', detail: "列表渲染" },
  { label: "v-show", insertText: 'v-show="$0"', detail: "按条件显示（保留 DOM）" },
  { label: "v-model", insertText: 'v-model="$0"', detail: "双向绑定" },
  { label: "v-html", insertText: 'v-html="$0"', detail: "渲染 HTML 字符串" },
  { label: "v-text", insertText: 'v-text="$0"', detail: "渲染文本" },
  { label: "v-slot", insertText: 'v-slot="$0"', detail: "具名插槽" },
  { label: "v-memo", insertText: 'v-memo="$0"', detail: "缓存子树渲染" },
  { label: "v-once", insertText: "v-once", detail: "只渲染一次" },
  { label: "v-pre", insertText: "v-pre", detail: "跳过编译" },
  { label: "v-cloak", insertText: "v-cloak", detail: "编译完成前隐藏" }
];

/** 常用事件与绑定 */
const COMMON_BINDINGS: Array<{ label: string; insertText: string; detail: string }> = [
  { label: ":disabled", insertText: 'disabled="$0"', detail: "绑定 disabled" },
  { label: ":readonly", insertText: 'readonly="$0"', detail: "绑定 readonly" },
  { label: ":loading", insertText: 'loading="$0"', detail: "绑定 loading" },
  { label: ":class", insertText: 'class="$0"', detail: "绑定 class" },
  { label: ":style", insertText: 'style="$0"', detail: "绑定 style" },
  { label: ":modelValue", insertText: 'modelValue="$0"', detail: "绑定 modelValue" },
  { label: "@click", insertText: 'click="$0"', detail: "点击事件" },
  { label: "@change", insertText: 'change="$0"', detail: "值变化事件" },
  { label: "@input", insertText: 'input="$0"', detail: "输入事件" },
  { label: "@update:modelValue", insertText: 'update:modelValue="$0"', detail: "v-model 更新事件" }
];

/** 指令修饰符 */
const MODIFIERS = [
  "stop",
  "prevent",
  "once",
  "capture",
  "self",
  "passive",
  "enter",
  "esc",
  "tab",
  "space",
  "ctrl",
  "alt",
  "shift",
  "meta",
  "exact",
  "left",
  "right",
  "middle",
  "trim",
  "number",
  "lazy"
];

/** 通用 HTML 属性 */
const COMMON_ATTRIBUTES = ["class", "style", "id", "ref", "key", "title", "slot"];

/** 判断光标是否位于指定块内（按开闭标签计数，兼容嵌套 template） */
function isInsideBlock(before: string, block: "template" | "script" | "style"): boolean {
  if (block === "template") {
    const opens = (before.match(/<template(?=[\s>])/g) ?? []).length;
    const closes = (before.match(/<\/template\s*>/g) ?? []).length;
    return opens > closes;
  }
  const opens = (before.match(new RegExp(`<${block}(?=[\\s>])`, "g")) ?? []).length;
  const closes = (before.match(new RegExp(`</${block}\\s*>`, "g")) ?? []).length;
  return opens > closes;
}

/** 生成补全范围 */
function makeRange(position: monaco.Position, startColumn: number, endColumn: number): monaco.IRange {
  return {
    startLineNumber: position.lineNumber,
    startColumn,
    endLineNumber: position.lineNumber,
    endColumn
  };
}

/** 组件标签补全 */
function componentSuggestions(position: monaco.Position, range: monaco.IRange): monaco.languages.CompletionItem[] {
  return COMPONENT_CATALOG.filter(item => item.usage !== "avoid" && item.platforms.includes(platformFilter)).map(
    (item, index) => ({
      label: item.name,
      kind: monaco.languages.CompletionItemKind.Class,
      detail: `${item.source === "element-plus" ? "Element Plus" : item.source === "vant" ? "Vant" : "框架组件"} · ${item.category}`,
      documentation: { value: `${item.title}${item.note ? `\n\n${item.note}` : ""}` },
      insertText: item.snippet,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      sortText: `0${String(index).padStart(4, "0")}`,
      range
    })
  );
}

/** 模板内补全（标签名 / 指令 / 属性 / 修饰符） */
function templateSuggestions(
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  linePrefix: string
): monaco.languages.CompletionList {
  const word = model.getWordUntilPosition(position);

  // 1) 标签名补全：光标前形如 `<ElB`
  const tagStart = /<([A-Za-z][\w-]*)?$/.exec(linePrefix);
  if (tagStart) {
    const typedLength = tagStart[1]?.length ?? 0;
    const range = makeRange(position, position.column - typedLength - 1, position.column);
    return { suggestions: componentSuggestions(position, range) };
  }

  // 2) 属性区补全：光标位于本行最后一个未闭合的开始标签内
  const lastLt = linePrefix.lastIndexOf("<");
  const lastGt = linePrefix.lastIndexOf(">");
  const tagText = lastLt >= 0 ? linePrefix.slice(lastLt) : "";
  const inOpenTag = lastLt > lastGt && !tagText.startsWith("</") && !tagText.startsWith("<!--");
  if (!inOpenTag) return { suggestions: [] };
  // 引号内是属性值，不提示属性
  const quoteCount = (tagText.match(/"/g) ?? []).length;
  if (quoteCount % 2 === 1) return { suggestions: [] };

  const beforeWord = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);

  // 2.1) 指令修饰符：`@click.st` / `v-model.tr`
  if (/\.$/.test(beforeWord)) {
    const range = makeRange(position, word.startColumn - 1, position.column);
    return {
      suggestions: MODIFIERS.map((modifier, index) => ({
        label: `.${modifier}`,
        kind: monaco.languages.CompletionItemKind.Keyword,
        detail: "指令修饰符",
        insertText: `.${modifier}`,
        sortText: `2${String(index).padStart(3, "0")}`,
        range
      }))
    };
  }

  const tagName = /<([A-Za-z][\w.-]*)/.exec(tagText)?.[1] ?? "";
  const customProps = getCatalogProps(tagName);
  const suggestions: monaco.languages.CompletionItem[] = [];
  let seq = 0;

  const push = (label: string, insertText: string, detail: string, startColumn: number, kind?: monaco.languages.CompletionItemKind) => {
    suggestions.push({
      label,
      kind: kind ?? monaco.languages.CompletionItemKind.Keyword,
      detail,
      insertText,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      sortText: `1${String(seq++).padStart(4, "0")}`,
      range: makeRange(position, startColumn, word.endColumn)
    });
  };

  const sigil = beforeWord.endsWith(":")
    ? ":"
    : beforeWord.endsWith("@")
      ? "@"
      : beforeWord.endsWith("#")
        ? "#"
        : beforeWord.endsWith("v-")
          ? "v-"
          : "";
  const sigilColumn = word.startColumn - (sigil === "v-" ? 2 : sigil ? 1 : 0);

  if (sigil === ":") {
    for (const binding of COMMON_BINDINGS.filter(item => item.label.startsWith(":"))) {
      push(binding.label, binding.insertText, binding.detail, sigilColumn);
    }
    for (const prop of customProps) {
      push(`:${prop}`, `${prop}="$0"`, "组件属性", sigilColumn);
    }
    push(":key", 'key="$0"', "列表 key", sigilColumn);
    push(":ref", 'ref="$0"', "模板引用", sigilColumn);
    return { suggestions };
  }

  if (sigil === "@") {
    for (const binding of COMMON_BINDINGS.filter(item => item.label.startsWith("@"))) {
      push(binding.label, binding.insertText, binding.detail, sigilColumn);
    }
    push("@blur", 'blur="$0"', "失焦事件", sigilColumn);
    push("@focus", 'focus="$0"', "聚焦事件", sigilColumn);
    return { suggestions };
  }

  if (sigil === "#") {
    push("#default", "default", "默认插槽", sigilColumn);
    push("#header", "header", "具名插槽（按组件实际插槽名替换）", sigilColumn);
    return { suggestions };
  }

  if (sigil === "v-") {
    for (const directive of DIRECTIVES) {
      push(directive.label, directive.insertText, directive.detail, sigilColumn);
    }
    return { suggestions };
  }

  // 无前缀：指令 + 常用绑定 + 组件属性 + 通用属性
  for (const directive of DIRECTIVES) {
    push(directive.label, directive.insertText, directive.detail, sigilColumn);
  }
  for (const binding of COMMON_BINDINGS) {
    push(binding.label, binding.insertText, binding.detail, sigilColumn);
  }
  for (const prop of customProps) {
    push(`:${prop}`, `${prop}="$0"`, "组件属性", sigilColumn);
  }
  for (const attribute of COMMON_ATTRIBUTES) {
    push(attribute, `${attribute}="$0"`, "HTML 属性", sigilColumn);
  }
  return { suggestions };
}

/** 脚本内补全（Vue API / sdk 成员） */
function scriptSuggestions(
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  linePrefix: string
): monaco.languages.CompletionList {
  const word = model.getWordUntilPosition(position);
  const range = makeRange(position, word.startColumn, word.endColumn);

  // sdk. 成员访问
  if (/\bsdk\.\w*$/.test(linePrefix)) {
    return {
      suggestions: SDK_MEMBERS.map((member, index) => ({
        label: member.label,
        kind: monaco.languages.CompletionItemKind.Method,
        detail: member.detail,
        insertText: member.insertText,
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        sortText: `0${String(index).padStart(3, "0")}`,
        range
      }))
    };
  }

  const suggestions: monaco.languages.CompletionItem[] = VUE_API_SNIPPETS.map((api, index) => ({
    label: api.label,
    kind: monaco.languages.CompletionItemKind.Function,
    detail: api.detail,
    insertText: api.insertText,
    insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    sortText: `1${String(index).padStart(3, "0")}`,
    range
  }));
  suggestions.push({
    label: "sdk",
    kind: monaco.languages.CompletionItemKind.Variable,
    detail: "@open-loom.com/sdk 平台 SDK（需具名导入 onlineComponentSdk as sdk）",
    insertText: "sdk",
    sortText: "0000",
    range
  });
  suggestions.push({
    label: 'import { ... } from "vue"',
    kind: monaco.languages.CompletionItemKind.Snippet,
    detail: "具名导入 Vue API（离线组件仅允许 vue 与 @open-loom.com/sdk）",
    insertText: 'import { $0 } from "vue";',
    insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    sortText: "0001",
    range
  });
  return { suggestions };
}

/** 合并补全候选：语言服务优先，静态清单按 label 去重后补在后面 */
export function mergeScriptSuggestions(
  primary: monaco.languages.CompletionItem[],
  secondary: monaco.languages.CompletionItem[]
): monaco.languages.CompletionItem[] {
  const seen = new Set<string>();
  const merged: monaco.languages.CompletionItem[] = [];
  for (const item of [...primary, ...secondary]) {
    const label = typeof item.label === "string" ? item.label : String(item.label);
    const key = label.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/** 注册 vue-sfc 补全与悬浮提示（全局只注册一次） */
export function registerVueSfcCompletions(): void {
  if (providerRegistered) return;
  providerRegistered = true;
  ensureOnlineCompDts();
  // 在线组件专用 id 也挂静态补全：Volar 启动完成前先兜底，就绪后由 isOnlineVolarReady 让位
  for (const languageId of [VUE_SFC_LANGUAGE_ID, ONLINE_VUE_LANGUAGE_ID]) {
    monaco.languages.registerCompletionItemProvider(languageId, {
      triggerCharacters: ["<", ":", "@", "#", "."],
      provideCompletionItems: async (model, position) => {
        if (isOnlineVolarReady()) return { suggestions: [] };
        const before = model.getValue().slice(0, model.getOffsetAt(position));
        const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
        if (isInsideBlock(before, "script")) {
          // 脚本区：Monaco TS 语言服务（真实 JS/TS 语义）+ Vue/SDK 静态清单兜底
          const [service, fallback] = await Promise.all([
            provideScriptCompletions(model, position),
            Promise.resolve(scriptSuggestions(model, position, linePrefix))
          ]);
          const primary = service?.suggestions ?? [];
          const secondary = fallback.suggestions.map(item => ({
            ...item,
            sortText: `9${item.sortText ?? ""}`
          }));
          return { suggestions: mergeScriptSuggestions(primary, secondary) };
        }
        if (isInsideBlock(before, "template")) return templateSuggestions(model, position, linePrefix);
        return { suggestions: [] };
      }
    });
    monaco.languages.registerHoverProvider(languageId, {
      provideHover: (model, position) => (isOnlineVolarReady() ? null : provideScriptHover(model, position))
    });
  }
}
