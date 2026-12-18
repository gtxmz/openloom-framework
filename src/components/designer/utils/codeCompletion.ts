import * as monaco from "@/components/MonacoEditor/monaco";
import { componentRegistry } from "../components/registry";
import type { ComponentInfo } from "./componentTree";
import type { DeviceType } from "../types";

type CompletionRange = monaco.languages.CompletionItem["range"];

/** 由当前光标位置的词构造补全 range */
function getCompletionRange(model: monaco.editor.ITextModel, position: monaco.Position): CompletionRange {
  const word = model.getWordUntilPosition(position);
  return {
    startLineNumber: position.lineNumber,
    startColumn: word.startColumn,
    endLineNumber: position.lineNumber,
    endColumn: word.endColumn
  };
}

export interface ApiCompletionOptions {
  /** 是否提供 api. 方法列表及 message/dialog/notify 子方法提示，默认 true */
  enableApi?: boolean;
  /** 当前设备：用于按平台过滤组件导出方法提示（不传不过滤） */
  device?: DeviceType;
}

/** api. 方法列表排序（sortText 越小越靠前） */
const methodSortOrder: Record<string, string> = {
  getValue: "0",
  setValue: "1",
  setReadonly: "2",
  setDisabled: "3",
  setVisible: "4",
  setLoading: "5",
  setProp: "6",
  getSchema: "7",
  getProp: "8",
  callMethod: "9",
  scrollTo: "9a",
  message: "a",
  dialog: "b",
  notify: "c"
};

const SNIPPET = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
const METHOD = monaco.languages.CompletionItemKind.Method;
const PROPERTY = monaco.languages.CompletionItemKind.Property;
const VALUE = monaco.languages.CompletionItemKind.Value;

/** api.message. 子方法 */
function buildMessageSubMethods(range: CompletionRange): monaco.languages.CompletionItem[] {
  return [
    {
      label: "success",
      kind: METHOD,
      insertText: 'success("${1}")',
      insertTextRules: SNIPPET,
      detail: "成功消息",
      documentation: { value: "**message.success(msg)**\n\n显示绿色成功消息提示" },
      sortText: "0",
      range
    },
    {
      label: "warning",
      kind: METHOD,
      insertText: 'warning("${1}")',
      insertTextRules: SNIPPET,
      detail: "警告消息",
      documentation: { value: "**message.warning(msg)**\n\n显示橙色警告消息提示" },
      sortText: "1",
      range
    },
    {
      label: "info",
      kind: METHOD,
      insertText: 'info("${1}")',
      insertTextRules: SNIPPET,
      detail: "信息消息",
      documentation: { value: "**message.info(msg)**\n\n显示蓝色信息消息提示" },
      sortText: "2",
      range
    },
    {
      label: "error",
      kind: METHOD,
      insertText: 'error("${1}")',
      insertTextRules: SNIPPET,
      detail: "错误消息",
      documentation: { value: "**message.error(msg)**\n\n显示红色错误消息提示" },
      sortText: "3",
      range
    },
    {
      label: "closeAll",
      kind: METHOD,
      insertText: "closeAll()",
      detail: "关闭所有消息",
      documentation: { value: "**message.closeAll()**\n\n关闭页面上所有显示中的消息提示" },
      sortText: "4",
      range
    }
  ];
}

/** api.dialog. 子方法 */
function buildDialogSubMethods(range: CompletionRange): monaco.languages.CompletionItem[] {
  return [
    {
      label: "confirm",
      kind: METHOD,
      insertText: 'confirm("${1}")',
      insertTextRules: SNIPPET,
      detail: "确认对话框（返回 Promise<boolean>）",
      documentation: {
        value:
          '**dialog.confirm(msg, title?)**\n\n弹出确认对话框\n\n- `msg`: 提示内容\n- `title`: 标题（可选，默认“提示”）\n\n**返回值**: `Promise<boolean>`\n- 点击确定 → `true`\n- 点击取消 → `false`\n\n**示例**：\n```js\nconst ok = await api.dialog.confirm("确认删除吗？");\nif (ok) { /* 执行删除 */ }\n```'
      },
      sortText: "0",
      range
    },
    {
      label: "prompt",
      kind: METHOD,
      insertText: 'prompt("${1}")',
      insertTextRules: SNIPPET,
      detail: "输入对话框（返回 Promise<string>）",
      documentation: {
        value:
          '**dialog.prompt(msg, title?)**\n\n弹出输入对话框\n\n- `msg`: 提示内容\n- `title`: 标题（可选，默认“提示”）\n\n**返回值**: `Promise<string>`\n\n**示例**：\n```js\nconst name = await api.dialog.prompt("请输入名称");\n```'
      },
      sortText: "1",
      range
    },
    {
      label: "alert",
      kind: METHOD,
      insertText: 'alert("${1}")',
      insertTextRules: SNIPPET,
      detail: "提示对话框（返回 Promise<void>）",
      documentation: {
        value:
          "**dialog.alert(msg, title?)**\n\n弹出提示对话框（仅“确定”按钮）\n\n- `msg`: 提示内容\n- `title`: 标题（可选，默认“提示”）"
      },
      sortText: "2",
      range
    }
  ];
}

/** api.notify. 子方法 */
function buildNotifySubMethods(range: CompletionRange): monaco.languages.CompletionItem[] {
  return [
    {
      label: "success",
      kind: METHOD,
      insertText: 'success("${1}")',
      insertTextRules: SNIPPET,
      detail: "成功通知",
      documentation: {
        value: "**notify.success(msg, title?)**\n\n显示绿色成功通知\n\n- `msg`: 通知内容\n- `title`: 标题（可选，默认“成功”）"
      },
      sortText: "0",
      range
    },
    {
      label: "warning",
      kind: METHOD,
      insertText: 'warning("${1}")',
      insertTextRules: SNIPPET,
      detail: "警告通知",
      documentation: {
        value: "**notify.warning(msg, title?)**\n\n显示橙色警告通知\n\n- `msg`: 通知内容\n- `title`: 标题（可选，默认“警告”）"
      },
      sortText: "1",
      range
    },
    {
      label: "info",
      kind: METHOD,
      insertText: 'info("${1}")',
      insertTextRules: SNIPPET,
      detail: "信息通知",
      documentation: {
        value: "**notify.info(msg, title?)**\n\n显示蓝色信息通知\n\n- `msg`: 通知内容\n- `title`: 标题（可选，默认“信息”）"
      },
      sortText: "2",
      range
    },
    {
      label: "error",
      kind: METHOD,
      insertText: 'error("${1}")',
      insertTextRules: SNIPPET,
      detail: "错误通知",
      documentation: {
        value: "**notify.error(msg, title?)**\n\n显示红色错误通知\n\n- `msg`: 通知内容\n- `title`: 标题（可选，默认“错误”）"
      },
      sortText: "3",
      range
    },
    {
      label: "closeAll",
      kind: METHOD,
      insertText: "closeAll()",
      detail: "关闭所有通知",
      documentation: { value: "**notify.closeAll()**\n\n关闭页面上所有显示中的通知" },
      sortText: "4",
      range
    }
  ];
}

/** api. 方法列表（14 项） */
function buildApiMethods(range: CompletionRange): monaco.languages.CompletionItem[] {
  return [
    {
      label: "getValue",
      kind: METHOD,
      insertText: "getValue(${1})",
      insertTextRules: SNIPPET,
      detail: "获取组件当前值",
      documentation: {
        value:
          "**getValue(id: string)**\n\n获取组件当前值\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 定位某一行（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n\n**返回值**: 组件当前值"
      },
      sortText: methodSortOrder.getValue,
      range
    },
    {
      label: "setValue",
      kind: METHOD,
      insertText: "setValue(${1})",
      insertTextRules: SNIPPET,
      detail: "设置组件值",
      documentation: {
        value:
          "**setValue(id: string, value: any)**\n\n设置组件值\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 定位某一行（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `value`: 新值"
      },
      sortText: methodSortOrder.setValue,
      range
    },
    {
      label: "setReadonly",
      kind: METHOD,
      insertText: "setReadonly(${1})",
      insertTextRules: SNIPPET,
      detail: "设置只读",
      documentation: {
        value:
          "**setReadonly(id: string, readonly: boolean)**\n\n设置组件只读状态\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `readonly`: true 只读 / false 取消只读"
      },
      sortText: methodSortOrder.setReadonly,
      range
    },
    {
      label: "setDisabled",
      kind: METHOD,
      insertText: "setDisabled(${1})",
      insertTextRules: SNIPPET,
      detail: "设置禁用",
      documentation: {
        value:
          "**setDisabled(id: string, disabled: boolean)**\n\n设置组件禁用状态\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `disabled`: true 禁用 / false 启用"
      },
      sortText: methodSortOrder.setDisabled,
      range
    },
    {
      label: "setVisible",
      kind: METHOD,
      insertText: "setVisible(${1})",
      insertTextRules: SNIPPET,
      detail: "设置显示/隐藏",
      documentation: {
        value:
          "**setVisible(id: string, visible: boolean)**\n\n设置组件显示/隐藏\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `visible`: true 显示 / false 隐藏"
      },
      sortText: methodSortOrder.setVisible,
      range
    },
    {
      label: "setLoading",
      kind: METHOD,
      insertText: "setLoading(${1})",
      insertTextRules: SNIPPET,
      detail: "设置加载状态",
      documentation: {
        value:
          "**setLoading(id: string, loading: boolean)**\n\n设置组件加载状态\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `loading`: true 加载中 / false 正常"
      },
      sortText: methodSortOrder.setLoading,
      range
    },
    {
      label: "setProp",
      kind: METHOD,
      insertText: "setProp(${1})",
      insertTextRules: SNIPPET,
      detail: "通用属性设置",
      documentation: {
        value:
          '**setProp(id: string, prop: string, value: any)**\n\n设置组件的任意属性（运行时状态，不修改 schema）\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行操作（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `prop`: 属性名（如 `"loading"`, `"size"`, `"type"` 等）\n- `value`: 属性值\n\n与 setReadonly/setDisabled/setLoading 等专用方法等效，后执行的覆盖先前的'
      },
      sortText: methodSortOrder.setProp,
      range
    },
    {
      label: "getSchema",
      kind: METHOD,
      insertText: "getSchema(${1})",
      insertTextRules: SNIPPET,
      detail: "获取组件schema",
      documentation: {
        value:
          "**getSchema(id: string)**\n\n获取组件的schema对象\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 定位某一行（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n\n**返回值**: ComponentSchema 对象"
      },
      sortText: methodSortOrder.getSchema,
      range
    },
    {
      label: "getProp",
      kind: METHOD,
      insertText: "getProp(${1})",
      insertTextRules: SNIPPET,
      detail: "读取组件属性",
      documentation: {
        value:
          "**getProp(id: string, propName: string)**\n\n读取组件属性值（优先运行时状态，回退到 schema.props）\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内重复组件支持复合键 `${容器ID}_${行索引}_${组件ID}` 按行读取（负索引 -N 表示倒数第 N 行，-1 为最后一行）\n- `propName`: 属性名（如 `\"readonly\"`, `\"disabled\"`, `\"visible\"`, `\"loading\"` 等）\n\n**示例**：\n- `api.getProp('input1', 'readonly')` 获取只读状态\n- `api.getProp('input1', 'disabled')` 获取禁用状态\n- `api.getProp('input1', 'visible')` 获取可见状态"
      },
      sortText: methodSortOrder.getProp,
      range
    },
    {
      label: "callMethod",
      kind: METHOD,
      insertText: "callMethod(${1})",
      insertTextRules: SNIPPET,
      detail: "调用组件暴露的方法",
      documentation: {
        value:
          "**callMethod(id: string, methodName: string, ...args: any[])**\n\n调用组件通过 defineExpose 暴露的方法\n\n- `id`: 组件ID\n- `methodName`: 方法名\n- `...args`: 方法参数\n\n**常用场景**：\n- `api.callMethod('video1', 'play')` 播放视频\n- `api.callMethod('video1', 'pause')` 暂停视频\n- `api.callMethod('video1', 'stop')` 停止视频\n- `api.callMethod('chart1', 'getData')` 获取图表数据\n- `api.callMethod('chart1', 'setData', { xAxisData: [...], seriesData: [...] })` 设置图表数据\n- `api.callMethod('chart1', 'fetchData')` 重新获取图表数据"
      },
      sortText: methodSortOrder.callMethod,
      range
    },
    {
      label: "scrollTo",
      kind: METHOD,
      insertText: "scrollTo(${1})",
      insertTextRules: SNIPPET,
      detail: "滚动定位到组件",
      documentation: {
        value:
          "**scrollTo(id: string, options?: ScrollIntoViewOptions)**\n\n滚动页面使组件可见\n\n- `id`: 组件ID（动态行/卡片列表/循环容器内的重复组件使用复合键 `${容器ID}_${行索引}_${组件ID}`，行索引从 0 开始（负索引 -N 表示倒数第 N 行，-1 为最后一行））\n- `options`: 可选，滚动行为 `{ block, behavior, inline }`，不传等同 scrollIntoView(true)（滚到元素顶部）\n\n**示例**：\n- `api.scrollTo('input1')` 滚动到组件顶部\n- `api.scrollTo('input1', { behavior: 'smooth', block: 'center' })` 平滑滚动并居中"
      },
      sortText: methodSortOrder.scrollTo,
      range
    },
    {
      label: "message",
      kind: PROPERTY,
      insertText: "message",
      detail: "消息提示（PC: ElMessage / 移动端: Vant Toast，自动适配）",
      documentation: {
        value:
          "**message** — 消息提示\n\n- `api.message(msg)` 普通消息\n- `api.message.success(msg)` 成功\n- `api.message.warning(msg)` 警告\n- `api.message.info(msg)` 信息\n- `api.message.error(msg)` 错误\n- `api.message.closeAll()` 关闭所有\n\n支持 ElMessageOptions 对象作为参数"
      },
      sortText: methodSortOrder.message,
      range
    },
    {
      label: "dialog",
      kind: PROPERTY,
      insertText: "dialog",
      detail: "对话框（PC: ElMessageBox / 移动端: Vant Dialog，自动适配）",
      documentation: {
        value:
          "**dialog** — 对话框\n\n- `api.dialog.confirm(msg, title?)` 确认框，返回 `true/false`\n- `api.dialog.prompt(msg, title?)` 输入框，返回输入内容\n- `api.dialog.alert(msg, title?)` 提示框\n\ntitle 参数可省略，默认为“提示”"
      },
      sortText: methodSortOrder.dialog,
      range
    },
    {
      label: "notify",
      kind: PROPERTY,
      insertText: "notify",
      detail: "通知（PC: ElNotification / 移动端: Vant Notify，自动适配）",
      documentation: {
        value:
          "**notify** — 通知\n\n- `api.notify(options)` 普通通知\n- `api.notify.success(msg, title?)` 成功\n- `api.notify.warning(msg, title?)` 警告\n- `api.notify.info(msg, title?)` 信息\n- `api.notify.error(msg, title?)` 错误\n- `api.notify.closeAll()` 关闭所有\n\ntitle 参数可省略，默认分别为“成功/警告/信息/错误”"
      },
      sortText: methodSortOrder.notify,
      range
    }
  ];
}

/** api.callMethod 第二参数 → 按组件 ID 反查其 defineExpose 暴露的方法 */
function buildCallMethodSuggestions(
  match: RegExpMatchArray,
  components: ComponentInfo[],
  range: CompletionRange,
  device?: DeviceType
): monaco.languages.CompletionItem[] | null {
  const targetComp = components.find(c => c.id === match[1]);
  const allMethods = targetComp ? componentRegistry.get(targetComp.type, device)?.methods : undefined;
  // 按当前设备过滤：仅提示当前平台渲染器真实暴露的方法（method.platform 不填默认两端可用）
  const compMethods = device ? allMethods?.filter(m => !m.platform || m.platform.includes(device)) : allMethods;
  if (!compMethods?.length) return null;
  const hasQuote = !!match[2];
  return compMethods.map((m, idx) => {
    const paramDoc = (m.params || [])
      .map(p => `- \`${p.name}\`${p.optional ? "（可选）" : ""} (${p.type}): ${p.description}`)
      .join("\n");
    const doc =
      `**${m.name}** — ${m.label}\n\n` +
      (m.description ? `${m.description}\n\n` : "") +
      (paramDoc ? `**参数**：\n${paramDoc}\n\n` : "") +
      (m.returns ? `**返回值**: ${m.returns}` : "");
    return {
      label: m.name,
      kind: METHOD,
      insertText: hasQuote ? m.name : `"${m.name}"`,
      detail: `${m.label}${m.returns ? ` | 返回 ${m.returns}` : ""}`,
      documentation: { value: doc },
      sortText: String(idx).padStart(2, "0"),
      range
    };
  });
}

/** api.xxx( 第一参数位置 → 组件 ID 列表 */
function buildComponentIdSuggestions(
  textBefore: string,
  components: ComponentInfo[],
  range: CompletionRange
): monaco.languages.CompletionItem[] {
  // 判断是否已有引号：如果 ( 后面已经存在引号则插入文本不再加引号
  const hasQuote = /["']/.test(textBefore.slice(textBefore.lastIndexOf("(") + 1));
  return components.map(comp => ({
    label: `${comp.label} (${comp.id})`,
    kind: VALUE,
    insertText: hasQuote ? comp.id : `"${comp.id}"`,
    detail: `${comp.type} | ID: ${comp.id}`,
    documentation: {
      value: `**${comp.label}**\n\n类型: \`${comp.type}\`\n\nID: \`${comp.id}\`${comp.field ? `\n\n字段名: \`${comp.field}\`` : ""}`
    },
    range
  }));
}

/**
 * 设计器代码编辑器共用的 api 对象补全分支（按优先级依次匹配）：
 * 1. api.message. / api.dialog. / api.notify. 子方法
 * 2. api. 方法列表（enableApi !== false 时）
 * 3. api.callMethod("组件ID", 第二参数 → 该组件通过 defineExpose 暴露的方法
 * 4. api.xxx( 第一参数位置 → 组件 ID
 *
 * @returns 命中分支时返回补全列表；未命中返回 null（调用方继续自己的特有分支/兜底提示）
 */
export function provideApiCompletion(
  textBefore: string,
  model: monaco.editor.ITextModel,
  position: monaco.Position,
  components: ComponentInfo[],
  options?: ApiCompletionOptions
): { suggestions: monaco.languages.CompletionItem[] } | null {
  const enableApi = options?.enableApi !== false;
  const range = getCompletionRange(model, position);

  if (enableApi) {
    if (textBefore.match(/api\.message\.(\w*)$/)) return { suggestions: buildMessageSubMethods(range) };
    if (textBefore.match(/api\.dialog\.(\w*)$/)) return { suggestions: buildDialogSubMethods(range) };
    if (textBefore.match(/api\.notify\.(\w*)$/)) return { suggestions: buildNotifySubMethods(range) };
    if (textBefore.match(/api\.(\w*)$/)) return { suggestions: buildApiMethods(range) };
  }

  // api.callMethod("组件ID", 第二参数位置 → 提示该组件通过 defineExpose 暴露的所有方法
  const callMethodMatch = textBefore.match(/api\.callMethod\(\s*["']([^"']+)["']\s*,\s*(["'][^"']*)?$/);
  if (callMethodMatch) {
    const suggestions = buildCallMethodSuggestions(callMethodMatch, components, range, options?.device);
    if (suggestions) return { suggestions };
  }

  // api.xxx( 的第一个参数位置 → 提示组件 ID（无组件时跳过，交由调用方兜底）
  const apiCallMatch = textBefore.match(/api\.\w+\(\s*(["'][^"']*)?$/);
  if (apiCallMatch && components.length) {
    return { suggestions: buildComponentIdSuggestions(textBefore, components, range) };
  }

  return null;
}
