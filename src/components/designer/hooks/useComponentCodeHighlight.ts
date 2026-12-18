import { ref, type Ref } from "vue";
import * as monaco from "@/components/MonacoEditor/monaco";
import type { ComponentInfo } from "../utils/componentTree";

/** 检查 word 是否在字符串引号内（词前后字符均为引号） */
export function isWordInString(lineContent: string, word: { startColumn: number; endColumn: number }): boolean {
  const charBefore = lineContent[word.startColumn - 2];
  const charAfter = lineContent[word.endColumn - 1];
  return (charBefore === '"' || charBefore === "'") && (charAfter === '"' || charAfter === "'");
}

/**
 * 组件列表 ↔ 代码编辑器双向高亮联动 composable（事件编辑器/代码属性编辑器/接口代码编辑器共用）：
 * - 代码中光标/选中引号内的组件 ID → 组件列表对应项高亮（highlightedTreeNodeId）
 * - 组件列表 hover → 代码中用 decoration 高亮所有引用该 ID 的位置（inlineClassName: component-id-highlight，
 *   样式定义在 MonacoEditor 组件的全局 style 中）
 * 同时提供 insertIdAtCursor：在编辑器光标位置插入组件 ID（自动检测引号，有选中则替换）。
 *
 * @param getEditor 实时获取 Monaco 编辑器实例（光标监听须在 editorReady 回调中挂载，
 *   不能在 watch(visible) 中按固定时序取实例——destroy-on-close 惰性渲染会取到 null）
 * @param components 当前页面组件列表（响应式）
 */
export function useComponentCodeHighlight(
  getEditor: () => monaco.editor.IStandaloneCodeEditor | null,
  components: Ref<ComponentInfo[]>
) {
  /** 当前高亮的组件列表节点 ID（由代码光标位置驱动） */
  const highlightedTreeNodeId = ref<string | null>(null);
  let highlightDecorationsCollection: monaco.editor.IEditorDecorationsCollection | null = null;

  /** 设置光标位置监听（在 MonacoEditor 的 editor-ready 回调中调用） */
  function setupCursorListener(editor: monaco.editor.IStandaloneCodeEditor) {
    editor.onDidChangeCursorPosition((e: monaco.editor.ICursorPositionChangedEvent) => {
      const model = editor.getModel();
      if (!model) {
        highlightedTreeNodeId.value = null;
        return;
      }
      const word = model.getWordAtPosition(e.position);
      if (!word) {
        highlightedTreeNodeId.value = null;
        return;
      }

      const comp = components.value.find(c => c.id === word.word);
      if (comp) {
        const line = model.getLineContent(e.position.lineNumber);
        if (isWordInString(line, word)) {
          highlightedTreeNodeId.value = comp.id;
          return;
        }
      }
      highlightedTreeNodeId.value = null;
    });
  }

  /** 组件列表节点鼠标进入：在代码中高亮所有引用该 ID 的位置（含引号） */
  function onTreeNodeHoverEnter(data: { id: string; label: string; type: string }) {
    const editor = getEditor();
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;

    const newDecorations: monaco.editor.IModelDeltaDecoration[] = [];
    const text = model.getValue();
    const patterns = [`"${data.id}"`, `'${data.id}'`];

    for (const pattern of patterns) {
      let startIndex = text.indexOf(pattern);
      while (startIndex !== -1) {
        const startPos = model.getPositionAt(startIndex);
        const endPos = model.getPositionAt(startIndex + pattern.length);
        newDecorations.push({
          range: new monaco.Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column),
          options: {
            inlineClassName: "component-id-highlight",
            hoverMessage: { value: `**${data.label}** (${data.type})` }
          }
        });
        startIndex = text.indexOf(pattern, startIndex + 1);
      }
    }

    if (highlightDecorationsCollection) {
      highlightDecorationsCollection.set(newDecorations);
    } else {
      highlightDecorationsCollection = editor.createDecorationsCollection(newDecorations);
    }
  }

  /** 组件列表节点鼠标离开：清除代码高亮 */
  function onTreeNodeHoverLeave() {
    const editor = getEditor();
    if (editor) {
      highlightDecorationsCollection?.clear();
    }
  }

  /** 在编辑器当前光标位置插入组件 ID，自动检测是否需要加引号（有选中内容则替换） */
  function insertIdAtCursor(id: string) {
    const editor = getEditor();
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;
    const selection = editor.getSelection();
    if (selection === null) return;

    // 获取选区范围，如果有选中内容则替换
    const hasSelection = !selection.isEmpty();
    const position = selection.getStartPosition();

    // 引号检测：检查选区前后的字符
    const offset = model.getOffsetAt(position);
    const fullText = model.getValue();
    const charBefore = offset > 0 ? fullText[offset - 1] : "";
    const endOffset = model.getOffsetAt(selection.getEndPosition());
    const charAfter = endOffset < fullText.length ? fullText[endOffset] : "";

    const inQuote = (charBefore === '"' || charBefore === "'") && (charAfter === '"' || charAfter === "'");
    const text = inQuote ? id : `"${id}"`;

    // 使用选区范围（有选中则替换，无选中则插入）
    const range = hasSelection
      ? selection
      : new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column);

    editor.executeEdits("insert-id", [
      {
        range,
        text,
        forceMoveMarkers: true
      }
    ]);
    editor.focus();
  }

  /** 清理高亮状态（对话框关闭时调用；destroy-on-close 会销毁编辑器，decoration 集合引用一并置空） */
  function resetHighlight() {
    highlightedTreeNodeId.value = null;
    highlightDecorationsCollection = null;
  }

  return {
    highlightedTreeNodeId,
    setupCursorListener,
    onTreeNodeHoverEnter,
    onTreeNodeHoverLeave,
    insertIdAtCursor,
    resetHighlight
  };
}
